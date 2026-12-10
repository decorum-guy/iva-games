import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { digest, PlatformService } from '../service.js';
import type { AuthenticationResult } from '../service.js';
import { PlatformError } from '../types.js';
import type { SessionRecord } from '../types.js';
import { TelegramAccountBot } from './account-bot.js';
import type { BotReply } from './account-bot.js';
import type { TelegramMessage } from '@iva-games/telegram-transport';

const TTL = 10 * 60_000;
const MAX_FAILURES = 5;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const START = /^\/start(?:@([a-zA-Z0-9_]+))?(?: a1_([a-zA-Z0-9_-]{43}))?$/;
const RETURN_TOKEN = /^([a-f0-9-]{36})\.([A-Za-z0-9_-]{43})$/;

type Attempt = {
  id: string;
  session_hash: string;
  expires_at: number;
  telegram_user_id: string | null;
  first_update: number | null;
  failures: number;
  used_at: number | null;
  locale: string;
};
type ProfileInput = { handle?: unknown; displayName?: unknown };
type AuthProof = { code: string } | { link: string };

export type TelegramAuthConfig = { botId: string; botUsername: string; webhookSecret: string; codeKey: Uint8Array;
  botToken?: string; proxyUrl?: string };

function object(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function language(from: Record<string, unknown>): (ru: string, en: string) => string {
  return String(from.language_code ?? 'ru').startsWith('ru') ? ru => ru : (_ru, en) => en;
}
function privateSender(chat: Record<string, unknown> | undefined, from: Record<string, unknown> | undefined): from is Record<string, unknown> {
  return chat?.type === 'private' && !!from && from.is_bot === false &&
    Number.isSafeInteger(from.id) && Number(from.id) > 0 && chat.id === from.id;
}

export class TelegramAuth {
  private readonly bot: TelegramAccountBot;
  constructor(
    private readonly platform: PlatformService,
    private readonly config: TelegramAuthConfig,
    private readonly now: () => number = Date.now,
    private readonly transport?: { sendMessage(message: TelegramMessage): Promise<{ outcome: 'accepted'; messageId: string }> },
  ) { this.bot = new TelegramAccountBot(platform, config.botId, config.botUsername); }

  rememberDevice(playerId: string, previous: string | undefined): string | undefined {
    const db = this.platform.db;
    const account = db.prepare('SELECT telegram_user_id FROM telegram_login_accounts WHERE bot_id=? AND player_id=?')
      .get(this.config.botId, playerId) as { telegram_user_id: string } | undefined;
    if (!account) return undefined;
    if (previous && /^[A-Za-z0-9_-]{43}$/.test(previous) && db.prepare(
      'SELECT 1 FROM telegram_auth_devices WHERE token_hash=? AND bot_id=? AND telegram_user_id=? AND expires_at>?',
    ).get(digest(previous), this.config.botId, account.telegram_user_id, this.now())) return undefined;
    const token = randomBytes(32).toString('base64url');
    db.prepare('DELETE FROM telegram_auth_devices WHERE expires_at<=?').run(this.now());
    db.prepare('INSERT INTO telegram_auth_devices VALUES (?,?,?,?)').run(digest(token), this.config.botId, account.telegram_user_id, this.now() + 180 * 86400_000);
    return token;
  }

  async start(session: SessionRecord, locale: unknown, device?: string, otherAccount = false): Promise<{ attemptId: string; deepLink: string; delivery: 'sent' | 'open_bot' | 'failed' }> {
    if (session.playerId) throw new PlatformError('AUTH_ALREADY_SIGNED_IN', 'Вы уже вошли', 409);
    const now = this.now();
    const pending = !otherAccount ? this.platform.db.prepare(`SELECT telegram_user_id FROM telegram_auth_attempts
      WHERE session_hash=? AND bot_id=? AND expires_at>? AND used_at IS NULL LIMIT 1`)
      .get(session.sessionHash, this.config.botId, now) as { telegram_user_id: string | null } | undefined : undefined;
    const remembered = !otherAccount && !pending && device && /^[A-Za-z0-9_-]{43}$/.test(device)
      ? this.platform.db.prepare(`SELECT d.telegram_user_id FROM telegram_auth_devices d JOIN telegram_login_accounts a
          ON a.bot_id=d.bot_id AND a.telegram_user_id=d.telegram_user_id WHERE d.token_hash=? AND d.bot_id=? AND d.expires_at>?`)
        .get(digest(device), this.config.botId, now) as { telegram_user_id: string } | undefined : undefined;
    const telegramId = pending?.telegram_user_id ?? remembered?.telegram_user_id;
    if (telegramId && this.transport) this.platform.rateLimit(`telegram-auth-recipient:${this.config.botId}:${telegramId}`, 3, 60_000);
    const { attemptId, token } = this.platform.db.transaction(() => {
      this.platform.db.prepare('DELETE FROM telegram_auth_attempts WHERE expires_at<=? OR (session_hash=? AND used_at IS NULL)').run(now, session.sessionHash);
      return this.issue(session.sessionHash, locale, now, telegramId);
    }).immediate();
    const result = { attemptId, deepLink: `https://t.me/${this.config.botUsername}?start=a1_${token}` };
    if (!telegramId) return { ...result, delivery: 'open_bot' };
    if (!this.transport) return { ...result, delivery: 'failed' };
    const chat = this.platform.db.prepare('SELECT chat_id FROM telegram_auth_chats WHERE bot_id=? AND telegram_user_id=?')
      .get(this.config.botId, telegramId) as { chat_id: string } | undefined;
    // Earlier accounts already verified that the private chat ID equals the sender ID.
    const chatId = chat?.chat_id ?? telegramId;
    const attempt = this.platform.db.prepare('SELECT * FROM telegram_auth_attempts WHERE id=?').get(attemptId) as Attempt;
    const reply = this.codeReply(attempt, chatId);
    try {
      await this.transport.sendMessage({ chatId, text: reply.text,
        button: this.returnButton(attempt),
        copyCode: { value: this.code(attempt), offset: reply.entities![0].offset,
          buttonText: locale === 'en' ? 'Copy code' : 'Скопировать код' } });
      return { ...result, delivery: 'sent' };
    } catch { return { ...result, delivery: 'failed' }; }
  }

  private issue(sessionHash: string, locale: unknown, now: number, telegramId?: string, updateId?: number) {
    const attemptId = randomUUID();
    const token = randomBytes(32).toString('base64url');
    this.platform.db.prepare(`INSERT INTO telegram_auth_attempts
      (id,session_hash,bot_id,token_hash,expires_at,locale,telegram_user_id,first_update,reply_at)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(attemptId, sessionHash, this.config.botId, digest(token), now + TTL, locale === 'en' ? 'en' : 'ru',
      telegramId ?? null, updateId ?? null, updateId === undefined ? null : now);
    return { attemptId, token };
  }

  private code(attempt: Attempt): string {
    // Stable on webhook retries, with a distinct purpose and 40 bits of entropy.
    const bytes = createHmac('sha256', this.config.codeKey)
      .update(`telegram-auth-v1:${this.config.botId}:${attempt.id}:${attempt.telegram_user_id}`).digest();
    return [...bytes.subarray(0, 8)].map(byte => ALPHABET[byte & 31]).join('');
  }

  private returnProof(attempt: Attempt): string {
    return createHmac('sha256', this.config.codeKey)
      .update(`telegram-return-v1:${this.config.botId}:${attempt.id}:${attempt.telegram_user_id}`).digest('base64url');
  }

  private returnButton(attempt: Attempt): { text: string; url: string } {
    const url = new URL('/login', this.platform.publicOrigin);
    url.hash = `telegram=${attempt.id}.${this.returnProof(attempt)}`;
    return { text: attempt.locale === 'en' ? 'Sign in on the website' : 'Войти на сайт', url: url.href };
  }

  private codeReply(attempt: Attempt, chatId: string, fromBot = false): Extract<BotReply, { method: 'sendMessage' }> {
    const code = this.code(attempt);
    const en = attempt.locale === 'en';
    const prefix = en ? 'Iva Games code: ' : 'Код Iva Games: ';
    const instruction = fromBot
      ? en ? 'Use the button below to sign in. The profile and friends menu is at /menu.'
        : 'Нажмите «Войти на сайт». Профиль и друзья доступны через /menu.'
      : en ? 'Use the button below or enter the code in the browser where you started. Keep the link and code private.'
        : 'Нажмите «Войти на сайт» или введите код в браузере, где начали вход. Сохраните ссылку и код при себе.';
    return {
      method: 'sendMessage', chat_id: chatId,
      text: `${prefix}${code}\n${instruction}`,
      entities: [{ type: 'code', offset: prefix.length, length: code.length }],
      reply_markup: { inline_keyboard: [[this.returnButton(attempt)], [{ text: en ? 'Copy code' : 'Скопировать код', copy_text: { text: code } }]] },
    };
  }

  private startFromBot(telegramId: string, locale: string, updateId: number, now: number): Attempt | undefined {
    const db = this.platform.db;
    return db.transaction(() => {
      const previous = db.prepare(`SELECT * FROM telegram_auth_attempts
        WHERE bot_id=? AND telegram_user_id=? AND first_update=?`).get(this.config.botId, telegramId, updateId) as Attempt | undefined;
      if (previous) return previous.used_at === null && previous.expires_at > now ? previous : undefined;
      const pending = db.prepare(`SELECT * FROM telegram_auth_attempts
        WHERE bot_id=? AND telegram_user_id=? AND expires_at>? AND used_at IS NULL AND failures<? AND reply_at>?
        ORDER BY reply_at DESC LIMIT 1`).get(this.config.botId, telegramId, now, MAX_FAILURES, now - 10_000) as Attempt | undefined;
      if (pending) return pending;
      db.prepare('DELETE FROM telegram_auth_attempts WHERE expires_at<=?').run(now);
      // The anonymous session anchors the attempt. Only the private Telegram link leaves the server.
      const session = this.platform.createSession(null).session;
      const { attemptId } = this.issue(session.sessionHash, locale, now, telegramId, updateId);
      return db.prepare('SELECT * FROM telegram_auth_attempts WHERE id=?').get(attemptId) as Attempt;
    }).immediate();
  }

  webhook(input: unknown): BotReply {
    const update = object(input);
    if (!Number.isSafeInteger(update?.update_id) || Number(update?.update_id) < 0) return { ok: true };
    const callback = object(update?.callback_query);
    if (callback) {
      const from = object(callback.from);
      const callbackMessage = object(callback.message);
      const author = object(callbackMessage?.from);
      if (!privateSender(object(callbackMessage?.chat), from) || String(author?.id) !== this.config.botId ||
        typeof callback.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(callback.id) ||
        typeof callback.data !== 'string' || Buffer.byteLength(callback.data) > 64) return { ok: true };
      return this.bot.action(String(from.id), callback.id, callback.data, language(from));
    }
    const message = object(update?.message);
    const chat = object(message?.chat);
    const from = object(message?.from);
    const updateId = update?.update_id;
    if (!message || !privateSender(chat, from) ||
      message.forward_origin || message.forward_from || message.forward_date ||
      message.via_bot || message.sender_chat || message.business_connection_id || message.is_automatic_forward
    ) return { ok: true };
    if (typeof message.text !== 'string' || message.text.length > 220) return { ok: true };
    const text = message.text.trim();
    const match = START.exec(text);
    const telegramId = String(from.id);
    const chatId = String(chat?.id);
    this.platform.db.prepare('INSERT OR IGNORE INTO telegram_auth_chats VALUES (?,?,?)')
      .run(this.config.botId, telegramId, chatId);
    if (!match) return this.bot.command(telegramId, text, language(from));
    if (match[1] && match[1].toLowerCase() !== this.config.botUsername.toLowerCase()) return { ok: true };
    const now = this.now();
    if (!match[2]) {
      const attempt = this.startFromBot(telegramId, language(from)('ru', 'en'), updateId as number, now);
      return attempt ? this.codeReply(attempt, chatId, true) : { ok: true };
    }
    const attempt = this.platform.db.transaction(() => {
      const db = this.platform.db;
      const row = db.prepare(`SELECT a.* FROM telegram_auth_attempts a JOIN web_sessions s ON s.session_hash=a.session_hash
        WHERE a.bot_id=? AND a.token_hash=? AND a.expires_at>? AND a.used_at IS NULL AND a.failures<?
        AND s.player_id IS NULL AND s.expires_at>?`).get(this.config.botId, digest(match[2]), now, MAX_FAILURES, now) as Attempt | undefined;
      if (!row || (row.telegram_user_id && row.telegram_user_id !== telegramId)) return undefined;
      if (row.first_update === updateId) return row;
      const recentlySent = db.prepare(`SELECT 1 FROM telegram_auth_attempts
        WHERE bot_id=? AND telegram_user_id=? AND reply_at>?`).get(this.config.botId, telegramId, now - 10_000);
      if (recentlySent) return undefined;
      db.prepare('UPDATE telegram_auth_attempts SET telegram_user_id=?,first_update=?,reply_at=? WHERE id=?')
        .run(telegramId, updateId as number, now, row.id);
      return { ...row, telegram_user_id: telegramId };
    }).immediate();
    if (!attempt) return { ok: true };
    return this.codeReply(attempt, chatId);
  }

  finish(session: SessionRecord, input: Record<string, unknown>): AuthenticationResult | { profileRequired: true } {
    const code = typeof input.code === 'string' ? input.code.trim().toUpperCase() : '';
    return this.complete(session, input.attemptId, { code }, input);
  }

  finishReturn(session: SessionRecord, input: Record<string, unknown>): AuthenticationResult | { profileRequired: true } {
    const match = typeof input.token === 'string' ? RETURN_TOKEN.exec(input.token) : null;
    if (!match) throw new PlatformError('TELEGRAM_RETURN_EXPIRED', 'Запросите новую ссылку в Telegram');
    return this.complete(session, match[1], { link: match[2] }, input);
  }

  private complete(session: SessionRecord, attemptId: unknown, proof: AuthProof, { handle, displayName }: ProfileInput):
    AuthenticationResult | { profileRequired: true } {
    if (session.playerId) throw new PlatformError('AUTH_ALREADY_SIGNED_IN', 'Вы уже вошли', 409);
    const db = this.platform.db;
    const now = this.now();
    const result = db.transaction(() => {
      const row = typeof attemptId === 'string' && attemptId.length === 36 ? db.prepare(`SELECT a.*
        FROM telegram_auth_attempts a JOIN web_sessions s ON s.session_hash=a.session_hash
        WHERE a.id=? AND (?=1 OR a.session_hash=?) AND a.bot_id=? AND a.expires_at>? AND a.used_at IS NULL
        AND a.failures<? AND s.player_id IS NULL AND s.expires_at>?`)
        .get(attemptId, 'link' in proof ? 1 : 0, session.sessionHash, this.config.botId, now, MAX_FAILURES, now) as Attempt | undefined : undefined;
      if ('link' in proof && (!row?.telegram_user_id || !timingSafeEqual(Buffer.from(proof.link), Buffer.from(this.returnProof(row))))) {
        throw new PlatformError('TELEGRAM_RETURN_EXPIRED', 'Запросите новую ссылку в Telegram');
      }
      if (!row) throw new PlatformError('TELEGRAM_AUTH_EXPIRED', 'Запросите новый код');
      if (!row.telegram_user_id) throw new PlatformError('TELEGRAM_AUTH_PENDING', 'Откройте бота и нажмите «Старт»');
      if ('code' in proof && (!/^[A-Z2-7]{8}$/.test(proof.code) || !timingSafeEqual(Buffer.from(proof.code), Buffer.from(this.code(row))))) {
        db.prepare('UPDATE telegram_auth_attempts SET failures=failures+1 WHERE id=?').run(row.id);
        return null;
      }
      const identity = db.prepare('SELECT player_id FROM telegram_login_accounts WHERE bot_id=? AND telegram_user_id=?')
        .get(this.config.botId, row.telegram_user_id) as { player_id: string } | undefined;
      if (!identity && handle === undefined && displayName === undefined) return { profileRequired: true as const };
      const playerId = identity?.player_id ?? this.platform.createTelegramAccount({ handle, displayName });
      if (!identity) db.prepare('INSERT INTO telegram_login_accounts VALUES (?,?,?)').run(this.config.botId, row.telegram_user_id, playerId);
      db.prepare('UPDATE telegram_auth_attempts SET used_at=? WHERE id=?').run(now, row.id);
      this.platform.revokeSession(session.sessionHash);
      return { user: this.platform.account(playerId), ...this.platform.createSession(playerId) };
    }).immediate();
    if (!result) throw new PlatformError('TELEGRAM_AUTH_INVALID', 'Проверьте код');
    return result;
  }
}
