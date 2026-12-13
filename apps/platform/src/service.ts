import { catalogueDefaults, isListedGame } from '@iva-games/game-registry';
import { parseStartWaiting } from '@iva-games/realtime-kit';
import { isRealtimeRuntime, SessionError } from '@iva-games/session-kit';
import type { RealtimeGameRuntime } from '@iva-games/session-kit';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import type { ServerDiagnostics } from '@iva-games/session-kit/http';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { chmodSync } from 'node:fs';
import { hash, verify } from '@node-rs/argon2';
import type Database from 'better-sqlite3';
import { openPlatformDatabase } from './database.js';
import { normalizeAvatarPhoto } from './avatar-photo.js';
import { AVATARS, PlatformError } from './types.js';
import type { Account, AvatarChoice, Controller, Difficulty, GameRegistration, Invitation, MailTransport, Participant, PublicPlayer, Room, SessionRecord, StartMatchCommand } from './types.js';

const DAY = 86_400_000;
const INVITE_TTL = 30 * 60_000;
const RESERVATION_TTL = 2 * 60_000;
const MAX_PREPARED_STATEMENTS = 256;
const GUEST_SESSION_TTL = 24 * 60 * 60_000;
const LEGACY_AVATARS = new Set(['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']);
// The library's Argon2id enum value is 2; its ambient const enum cannot be imported with verbatim modules.
const PASSWORD_OPTIONS = { algorithm: 2 as const, memoryCost: 19_456, timeCost: 2, parallelism: 1, outputLen: 32 };
type Row = Record<string, string | number | null>;

export const digest = (value: string): string => createHash('sha256').update(value).digest('hex');
const secret = (): string => randomBytes(32).toString('base64url');
function fail(code: string, message: string, status = 400): never { throw new PlatformError(code, message, status); }
export function textField(value: unknown, _name: string, min = 1, max = 128): string {
  if (typeof value !== 'string' || value.length < min || value.length > max || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return fail('INVALID_INPUT', 'Проверьте заполненные поля');
  }
  return value;
}
function emailField(value: unknown): string {
  const email = textField(value, 'email', 3, 254).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('INVALID_EMAIL', 'Проверьте адрес электронной почты');
  return email;
}
function passwordField(value: unknown): string {
  if (typeof value !== 'string' || [...value].length < 15 || [...value].length > 128 || value.length > 512) {
    return fail('INVALID_PASSWORD', 'Пароль должен содержать от 15 до 128 символов');
  }
  return value;
}
function displayNameField(value: unknown): string {
  const name = textField(value, 'displayName', 1, 40).trim();
  if (!name) fail('INVALID_INPUT', 'Укажите имя');
  return name;
}
function registrationProfile(input: Record<string, unknown>): { handle: string; displayName: string } {
  const handle = textField(input.handle, 'handle', 3, 24).toLowerCase();
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) fail('INVALID_HANDLE', 'Имя пользователя: 3–24 латинские буквы, цифры или _');
  const displayName = displayNameField(input.displayName);
  return { handle, displayName };
}
function intField(value: unknown, _name: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) return fail('INVALID_INPUT', 'Проверьте заполненные поля');
  return value;
}
const pair = (a: string, b: string): [string, string] => a < b ? [a, b] : [b, a];

export interface PlatformOptions {
  databasePath: string;
  publicOrigin: string;
  mail?: MailTransport;
  games?: GameRegistration[];
  now?: () => number;
  runtimeTimeoutMs?: number;
  diagnostics?: ServerDiagnostics;
}
export interface AuthenticationResult {
  user: Account;
  token: string;
  session: SessionRecord;
}

export class PlatformService {
  readonly db: Database.Database;
  readonly ready: Promise<void>;
  readonly games: Map<string, GameRegistration>;
  readonly publicOrigin: string;
  readonly diagnostics: ServerDiagnostics;
  private readonly now: () => number;
  private readonly runtimeTimeoutMs: number;
  private dummyHash = '';
  private passwordWork = 0;
  private ticking = false;
  private reconciliationStopping = false;
  private reconciliationFinished: Promise<void> | null = null;
  private readonly runtimeWork = new Set<Promise<unknown>>();
  private invitationDelivery: ((invitationId: string) => unknown) | null = null;
  private readonly rateBuckets = new Map<string, { hits: number; until: number }>();
  private readonly statements = new Map<string, Database.Statement>();
  private readonly runtimeFailures = new Set<string>();
  private lastAdmissionSync = 0;

  constructor(private readonly options: PlatformOptions) {
    this.publicOrigin = new URL(options.publicOrigin).origin;
    this.diagnostics = options.diagnostics ?? createServerDiagnostics('platform');
    this.now = options.now ?? Date.now;
    this.runtimeTimeoutMs = options.runtimeTimeoutMs ?? 3000;
    if (!Number.isFinite(this.runtimeTimeoutMs) || this.runtimeTimeoutMs < 1 || this.runtimeTimeoutMs > 30_000) throw new Error('Invalid runtime deadline');
    this.db = openPlatformDatabase(options.databasePath);
    // Legacy rooms get one full window. Never reset a persisted deadline on restart.
    this.run("DELETE FROM idempotency WHERE operation LIKE '/rooms/%/guest-link'");
    this.run("INSERT OR IGNORE INTO room_deadlines SELECT room_id,? FROM rooms WHERE state IN ('lobby','starting','playing','finished') AND room_id NOT IN (SELECT room_id FROM room_archives)", this.now() + 600_000);
    this.games = new Map((options.games ?? []).map(game => [game.gameId, game]));
    for (const game of catalogueDefaults()) {
      if (!this.games.has(game.gameId)) this.games.set(game.gameId, game);
    }
    this.ready = hash(randomBytes(32).toString('hex'), PASSWORD_OPTIONS).then(value => { this.dummyHash = value; });
  }
  get emailDeliveryEnabled(): boolean { return !!this.options.mail; }
  close(): void { this.statements.clear(); this.runtimeFailures.clear(); this.db.close(); }
  stopReconciliation(): void { this.reconciliationStopping = true; }
  setInvitationDelivery(handler: (invitationId: string) => unknown): void { this.invitationDelivery = handler; }
  /** Call after HTTP has drained and reconciliation has stopped accepting work.
   * A response deadline does not cancel the underlying runtime adapter. */
  async settle(): Promise<void> {
    await this.reconciliationFinished;
    while (this.runtimeWork.size) await Promise.allSettled([...this.runtimeWork]);
  }
  async backup(destination: string): Promise<void> { await this.db.backup(destination); chmodSync(destination, 0o600); }
  /** Cache compiled SQL, never query results or authorization decisions. */
  private statement(sql: string): Database.Statement {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      if (this.statements.size >= MAX_PREPARED_STATEMENTS) this.statements.delete(this.statements.keys().next().value!);
      this.statements.set(sql, statement);
    }
    return statement;
  }
  private row(sql: string, ...values: (string | number | null)[]): Row | undefined { return this.statement(sql).get(...values) as Row | undefined; }
  private rows(sql: string, ...values: (string | number | null)[]): Row[] { return this.statement(sql).all(...values) as Row[]; }
  private run(sql: string, ...values: (string | number | null)[]): void { this.statement(sql).run(...values); }
  private async runtimeCall<T>(operation: Promise<T>): Promise<T> {
    this.runtimeWork.add(operation);
    void operation.then(() => this.runtimeWork.delete(operation), () => this.runtimeWork.delete(operation));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([operation, new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => reject(new PlatformError('GAME_TIMEOUT', 'Не удалось продолжить игру. Попробуйте ещё раз', 503)), this.runtimeTimeoutMs);
      })]);
    } finally { if (timer) clearTimeout(timer); }
  }
  private runtimeFailureKey(event: string, row: Row): string {
    return `${event}:${String(row.room_id)}:${String(row.match_id ?? row.start_command_id)}`;
  }
  private reportRuntimeFailure(event: string, error: unknown, row: Row): void {
    // Expected domain rejections are not server faults. Repeated reconciliation
    // of the same broken room emits once until its next successful operation.
    if ((error instanceof PlatformError && error.status < 500) || (error instanceof SessionError && error.statusCode < 500)) return;
    const key = this.runtimeFailureKey(event, row);
    if (this.runtimeFailures.has(key)) return;
    if (this.runtimeFailures.size >= 1024) this.runtimeFailures.delete(this.runtimeFailures.values().next().value!);
    this.runtimeFailures.add(key);
    this.diagnostics.report(event, error, { gameId: String(row.game_id), roomId: String(row.room_id),
      ...(row.match_id ? { matchId: String(row.match_id) } : {}) });
  }
  private async runtimeBatch(rows: Row[], operation: (row: Row) => Promise<void>): Promise<void> {
    let next = 0;
    // Independent rooms progress even when one adapter has stopped answering.
    await Promise.all(Array.from({ length: Math.min(4, rows.length) }, async () => {
      while (next < rows.length && !this.reconciliationStopping) { const row = rows[next++]; await operation(row); }
    }));
  }

  rateLimit(key: string, max: number, windowMs = 60_000): void {
    const now = this.now();
    if (this.rateBuckets.size > 10_000) for (const [entry, bucket] of this.rateBuckets) if (bucket.until <= now) this.rateBuckets.delete(entry);
    let bucket = this.rateBuckets.get(key);
    if (!bucket || bucket.until <= now) { bucket = { hits: 0, until: now + windowMs }; this.rateBuckets.set(key, bucket); }
    if (++bucket.hits > max) fail('RATE_LIMITED', 'Подождите немного и попробуйте снова', 429);
  }
  private async passwordTask<T>(work: () => Promise<T>): Promise<T> {
    if (this.passwordWork >= 4) fail('AUTH_BUSY', 'Попробуйте ещё раз чуть позже', 429);
    this.passwordWork++;
    try { return await work(); } finally { this.passwordWork--; }
  }
  private playerRow(playerId: string): Row {
    return this.row('SELECT * FROM players WHERE player_id=?', playerId) ?? fail('NOT_FOUND', 'Пользователь не найден', 404);
  }
  publicPlayer(playerId: string): PublicPlayer {
    const row = this.playerRow(playerId);
    const extra = this.row('SELECT avatar,photo_version FROM player_avatar_extra WHERE player_id=?', playerId);
    const avatar = (extra?.avatar ?? this.row('SELECT avatar FROM player_avatar WHERE player_id=?', playerId)?.avatar) as AvatarChoice | undefined;
    return { playerId, handle: String(row.handle), displayName: String(row.display_name), ...(avatar ? { avatar } : {}),
      ...(extra?.avatar === 'photo' && extra.photo_version ? { avatarVersion: String(extra.photo_version) } : {}) };
  }
  avatarPhoto(playerId: string, viewerId?: string): Buffer | undefined {
    if (viewerId && viewerId !== playerId && this.blocked(viewerId, playerId)) return undefined;
    const guestRoom = this.guestRoom(viewerId);
    if (viewerId && guestRoom && (!this.hasSeat(viewerId, guestRoom) || !this.hasSeat(playerId, guestRoom))) return undefined;
    return (this.statement("SELECT photo FROM player_avatar_extra WHERE player_id=? AND avatar='photo'").get(playerId) as { photo: Buffer } | undefined)?.photo;
  }
  account(playerId: string): Account {
    const row = this.playerRow(playerId);
    const guestRoomId = this.guestRoom(playerId);
    const telegram = this.row('SELECT 1 FROM telegram_login_accounts WHERE player_id=?', playerId);
    return { ...this.publicPlayer(playerId), email: telegram || guestRoomId ? '' : String(row.email),
      emailVerified: !!row.email_verified, ...(telegram ? { telegramVerified: true as const } : {}),
      ...(guestRoomId ? { guestRoomId } : {}) };
  }
  guestRoom(playerId: string | null | undefined): string | undefined {
    if (!playerId) return undefined;
    const guest = this.row('SELECT room_id FROM room_guests WHERE player_id=?', playerId);
    return guest ? String(guest.room_id) : undefined;
  }
  requireVerified(playerId: string): Account {
    const user = this.account(playerId);
    if (!user.emailVerified && !user.telegramVerified) fail('EMAIL_NOT_VERIFIED', 'Сначала подтвердите почту', 403);
    return user;
  }
  private createToken(playerId: string, purpose: 'verification' | 'password_reset'): string {
    const token = secret();
    this.db.transaction(() => {
      this.run('UPDATE account_tokens SET used_at=? WHERE player_id=? AND purpose=? AND used_at IS NULL', this.now(), playerId, purpose);
      this.run('INSERT INTO account_tokens (token_hash,player_id,purpose,created_at,expires_at,used_at) VALUES (?,?,?,?,?,NULL)', digest(token), playerId, purpose, this.now(), this.now() + (purpose === 'verification' ? DAY : 30 * 60_000));
    }).immediate();
    return token;
  }
  private async sendAccountMail(playerId: string, kind: 'verification' | 'password_reset'): Promise<void> {
    const account = this.account(playerId);
    const mail = this.options.mail;
    if (!mail || !account.email) fail('MAIL_UNAVAILABLE', 'Почта пока недоступна', 503);
    const token = this.createToken(playerId, kind);
    const path = kind === 'verification' ? '/verify' : '/reset-password';
    const url = `${this.publicOrigin}${path}?token=${encodeURIComponent(token)}`;
    await mail.send({
      to: account.email, kind,
      subject: kind === 'verification' ? 'Подтвердить почту — Iva Games' : 'Сбросить пароль — Iva Games',
      text: `${kind === 'verification' ? 'Подтвердить почту' : 'Сбросить пароль'}:\n\n${url}\n\nСсылка действует ${kind === 'verification' ? '24 часа' : '30 минут'}.\nЕсли вы не запрашивали это письмо, ничего не делайте.`,
    });
  }
  async register(input: Record<string, unknown>, previousSessionHash?: string): Promise<AuthenticationResult> {
    if (!this.emailDeliveryEnabled) fail('MAIL_UNAVAILABLE', 'Почта пока недоступна', 503);
    const email = emailField(input.email);
    const { handle, displayName } = registrationProfile(input);
    const password = passwordField(input.password);
    if (this.row('SELECT player_id FROM players WHERE email=? OR handle=?', email, handle)) fail('SIGNUP_UNAVAILABLE', 'Этот адрес или имя пользователя уже заняты', 409);
    const passwordHash = await this.passwordTask(() => hash(password, PASSWORD_OPTIONS));
    const playerId = randomUUID();
    let issued: { token: string; session: SessionRecord };
    try { issued = this.db.transaction(() => {
      this.run('INSERT INTO players (player_id,handle,display_name,email,password_hash,email_verified,created_at) VALUES (?,?,?,?,?,?,?)', playerId, handle, displayName, email, passwordHash, 0, this.now());
      return this.issueAuthenticatedSession(playerId, passwordHash, previousSessionHash);
    }).immediate(); }
    catch (error) { if (String(error).includes('UNIQUE')) fail('SIGNUP_UNAVAILABLE', 'Этот адрес или имя пользователя уже заняты', 409); throw error; }
    try { await this.sendAccountMail(playerId, 'verification'); }
    catch { fail('MAIL_UNAVAILABLE', 'Аккаунт создан. Войдите и запросите письмо ещё раз', 503); }
    return { user: this.account(playerId), ...issued };
  }
  createTelegramAccount(input: Record<string, unknown>): string {
    const { handle, displayName } = registrationProfile(input);
    if (this.row('SELECT 1 FROM players WHERE handle=?', handle)) fail('HANDLE_TAKEN', 'Имя пользователя уже занято', 409);
    const playerId = randomUUID();
    // Internal value cannot match the email address format; no password is set.
    this.run('INSERT INTO players (player_id,handle,display_name,email,password_hash,email_verified,created_at) VALUES (?,?,?,?,?,?,?)', playerId, handle, displayName, `tg:${playerId}`, '', 0, this.now());
    return playerId;
  }
  async login(emailInput: unknown, passwordInput: unknown, previousSessionHash?: string): Promise<AuthenticationResult> {
    await this.ready;
    const email = typeof emailInput === 'string' ? emailInput.trim().toLowerCase().slice(0, 254) : '';
    const password = typeof passwordInput === 'string' && passwordInput.length <= 512 ? passwordInput : '';
    const row = this.row('SELECT * FROM players WHERE email=?', email);
    const valid = await this.passwordTask(() => verify(row?.password_hash ? String(row.password_hash) : this.dummyHash, password));
    if (!row?.password_hash || !valid) fail('INVALID_CREDENTIALS', 'Неверная почта или пароль', 401);
    const playerId = String(row.player_id);
    // Credential recheck and session issuance share one synchronous transaction. A reset during
    // asynchronous verification cannot mint a new session from the obsolete password afterward.
    const issued = this.issueAuthenticatedSession(playerId, String(row.password_hash), previousSessionHash);
    return { user: this.account(playerId), ...issued };
  }
  async reauthenticate(session: SessionRecord, password: unknown): Promise<void> {
    if (!session.playerId) fail('UNAUTHENTICATED', 'Войдите в аккаунт', 401);
    const row = this.playerRow(session.playerId);
    const value = typeof password === 'string' && password.length <= 512 ? password : '';
    if (!row.password_hash || !await this.passwordTask(() => verify(row.password_hash ? String(row.password_hash) : this.dummyHash, value))) fail('INVALID_CREDENTIALS', 'Неверная почта или пароль', 401);
    this.db.transaction(() => {
      this.checkActiveCredential(session, String(row.password_hash));
      this.run('UPDATE web_sessions SET reauthenticated_at=? WHERE session_hash=?', this.now(), session.sessionHash);
    }).immediate();
  }
  async revokeAllWithPassword(session: SessionRecord, password: unknown): Promise<void> {
    if (!session.playerId) fail('UNAUTHENTICATED', 'Войдите в аккаунт', 401);
    const row = this.playerRow(session.playerId);
    const value = typeof password === 'string' && password.length <= 512 ? password : '';
    if (!row.password_hash || !await this.passwordTask(() => verify(row.password_hash ? String(row.password_hash) : this.dummyHash, value))) fail('INVALID_CREDENTIALS', 'Неверная почта или пароль', 401);
    this.db.transaction(() => {
      this.checkActiveCredential(session, String(row.password_hash));
      this.revokeAllSessions(session.playerId!);
    }).immediate();
  }
  private activeSessionHash(sessionHash: string): Row | undefined {
    const row = this.row('SELECT * FROM web_sessions WHERE session_hash=?', sessionHash);
    if (!row || Number(row.expires_at) <= this.now() || Number(row.last_seen_at) + (row.player_id ? 7 * DAY : 60 * 60_000) <= this.now()) return undefined;
    return row;
  }
  private checkActiveCredential(session: SessionRecord, credentialHash: string): void {
    const active = this.activeSessionHash(session.sessionHash);
    if (!session.playerId || !active || active.player_id !== session.playerId || this.playerRow(session.playerId).password_hash !== credentialHash) fail('UNAUTHENTICATED', 'Войдите снова', 401);
  }
  private issueAuthenticatedSession(playerId: string, credentialHash: string, previousSessionHash?: string): { token: string; session: SessionRecord } {
    return this.db.transaction(() => {
      if (this.playerRow(playerId).password_hash !== credentialHash) fail('INVALID_CREDENTIALS', 'Неверная почта или пароль', 401);
      if (previousSessionHash && !this.activeSessionHash(previousSessionHash)) fail('UNAUTHENTICATED', 'Обновите страницу и попробуйте снова', 401);
      if (previousSessionHash) this.revokeSession(previousSessionHash);
      return this.createSession(playerId);
    }).immediate();
  }
  updateProfile(playerId: string, input: Record<string, unknown>): Account {
    if (input.avatarPhoto !== undefined && input.avatar !== 'photo') fail('INVALID_AVATAR_PHOTO', 'Выберите подходящее фото');
    const photo = input.avatarPhoto === undefined ? undefined : normalizeAvatarPhoto(input.avatarPhoto);
    return this.db.transaction(() => {
      this.run('UPDATE players SET display_name=? WHERE player_id=?', displayNameField(input.displayName), playerId);
      if (input.avatar === null) {
        this.run('DELETE FROM player_avatar WHERE player_id=?', playerId);
        this.run('DELETE FROM player_avatar_extra WHERE player_id=?', playerId);
      }
      else if (input.avatar !== undefined) {
        if (typeof input.avatar !== 'string' || (input.avatar !== 'photo' && !Object.hasOwn(AVATARS, input.avatar))) fail('INVALID_INPUT', 'Выберите аватар');
        if (input.avatar === 'photo') {
          if (photo) {
            this.run('DELETE FROM player_avatar WHERE player_id=?', playerId);
            this.statement("INSERT INTO player_avatar_extra(player_id,avatar,photo,photo_version) VALUES (?,'photo',?,?) ON CONFLICT(player_id) DO UPDATE SET avatar=excluded.avatar,photo=excluded.photo,photo_version=excluded.photo_version")
              .run(playerId, photo.bytes, photo.version);
          } else if (!this.avatarPhoto(playerId)) fail('INVALID_AVATAR_PHOTO', 'Выберите подходящее фото');
        } else if (LEGACY_AVATARS.has(input.avatar)) {
          this.run('DELETE FROM player_avatar_extra WHERE player_id=?', playerId);
          this.run('INSERT INTO player_avatar (player_id,avatar) VALUES (?,?) ON CONFLICT(player_id) DO UPDATE SET avatar=excluded.avatar', playerId, input.avatar);
        } else {
          this.run('DELETE FROM player_avatar WHERE player_id=?', playerId);
          this.run('INSERT INTO player_avatar_extra(player_id,avatar,photo,photo_version) VALUES (?,?,NULL,NULL) ON CONFLICT(player_id) DO UPDATE SET avatar=excluded.avatar,photo=NULL,photo_version=NULL', playerId, input.avatar);
        }
      }
      return this.account(playerId);
    }).immediate();
  }
  async resendVerification(playerId: string): Promise<void> {
    const account = this.account(playerId);
    if (account.emailVerified || account.telegramVerified) return;
    this.rateLimit(`verification:${playerId}`, 1, 60_000);
    try { await this.sendAccountMail(playerId, 'verification'); }
    catch { fail('MAIL_UNAVAILABLE', 'Не удалось отправить письмо. Попробуйте позже', 503); }
  }
  verifyEmail(tokenInput: unknown): void {
    const token = textField(tokenInput, 'token', 40, 64);
    this.db.transaction(() => {
      const tokenRow = this.row("SELECT * FROM account_tokens WHERE token_hash=? AND purpose='verification'", digest(token));
      if (!tokenRow || tokenRow.used_at !== null || Number(tokenRow.expires_at) <= this.now()) fail('TOKEN_INVALID', 'Ссылка недействительна или устарела');
      this.run('UPDATE account_tokens SET used_at=? WHERE token_hash=?', this.now(), digest(token));
      this.run('UPDATE players SET email_verified=1 WHERE player_id=?', String(tokenRow.player_id));
    }).immediate();
  }
  async forgotPassword(emailInput: unknown): Promise<void> {
    const email = emailField(emailInput);
    const row = this.row('SELECT player_id FROM players WHERE email=?', email);
    if (row) {
      const playerId = String(row.player_id);
      // Response remains identical for unknown, rate-limited and undeliverable addresses.
      try { this.rateLimit(`reset:${playerId}`, 1, 60_000); await this.sendAccountMail(playerId, 'password_reset'); } catch { /* no account existence disclosure */ }
    }
  }
  async resetPassword(tokenInput: unknown, passwordInput: unknown): Promise<void> {
    const token = textField(tokenInput, 'token', 40, 64);
    const password = passwordField(passwordInput);
    const tokenHash = digest(token);
    const valid = () => this.row("SELECT * FROM account_tokens WHERE token_hash=? AND purpose='password_reset' AND used_at IS NULL AND expires_at>?", tokenHash, this.now());
    if (!valid()) fail('TOKEN_INVALID', 'Ссылка недействительна или устарела');
    const passwordHash = await this.passwordTask(() => hash(password, PASSWORD_OPTIONS));
    this.db.transaction(() => {
      const row = valid();
      if (!row) fail('TOKEN_INVALID', 'Ссылка недействительна или устарела');
      const playerId = String(row.player_id);
      this.run('UPDATE players SET password_hash=? WHERE player_id=?', passwordHash, playerId);
      this.run("UPDATE account_tokens SET used_at=? WHERE player_id=? AND purpose='password_reset' AND used_at IS NULL", this.now(), playerId);
      this.run('DELETE FROM web_sessions WHERE player_id=?', playerId);
    }).immediate();
  }
  createSession(playerId: string | null): { token: string; session: SessionRecord } {
    const token = secret();
    const now = this.now();
    const session: SessionRecord = { sessionHash: digest(token), playerId, csrfToken: secret(), createdAt: now, lastSeenAt: now, expiresAt: now + (playerId ? 30 * DAY : 60 * 60_000), reauthenticatedAt: playerId ? now : 0 };
    this.run('INSERT INTO web_sessions (session_hash,player_id,csrf_token,created_at,last_seen_at,expires_at,reauthenticated_at) VALUES (?,?,?,?,?,?,?)', session.sessionHash, playerId, session.csrfToken, now, now, session.expiresAt, session.reauthenticatedAt);
    return { token, session };
  }
  getSession(token: string | undefined, touch = true): SessionRecord | null {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const sessionHash = digest(token);
    const row = this.row('SELECT * FROM web_sessions WHERE session_hash=?', sessionHash);
    if (!row || Number(row.expires_at) <= this.now() || Number(row.last_seen_at) + (row.player_id ? 7 * DAY : 60 * 60_000) <= this.now()) return null;
    if (touch) this.run('UPDATE web_sessions SET last_seen_at=? WHERE session_hash=?', this.now(), sessionHash);
    return { sessionHash, playerId: row.player_id ? String(row.player_id) : null, csrfToken: String(row.csrf_token), createdAt: Number(row.created_at), lastSeenAt: touch ? this.now() : Number(row.last_seen_at), expiresAt: Number(row.expires_at), reauthenticatedAt: Number(row.reauthenticated_at) };
  }
  checkCsrf(session: SessionRecord, token: unknown): void {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token) || !timingSafeEqual(Buffer.from(token), Buffer.from(session.csrfToken))) fail('CSRF_INVALID', 'Обновите страницу и повторите действие', 403);
  }
  revokeSession(sessionHash: string): void { this.run('DELETE FROM web_sessions WHERE session_hash=?', sessionHash); }
  isRealtimeAdmissionValid(sessionHash: string, playerId: string): boolean {
    return !!this.row('SELECT 1 AS found FROM web_sessions WHERE session_hash=? AND player_id=? AND expires_at>?', sessionHash, playerId, this.now());
  }
  revokeAllSessions(playerId: string): void { this.run('DELETE FROM web_sessions WHERE player_id=?', playerId); }
  catalogue(): Omit<GameRegistration, 'runtime' | 'normalizeSettings'>[] {
    return [...this.games.values()].filter(game => game.listed ?? isListedGame(game.gameId)).map(game => ({
      gameId: game.gameId, collectionId: game.collectionId, title: game.title,
      minPlayers: game.minPlayers, maxPlayers: game.maxPlayers, supportsBots: game.supportsBots,
      rulesVersion: game.rulesVersion, contentVersion: game.contentVersion,
      status: game.status === 'available' && !game.runtime ? 'unavailable' : game.status,
    }));
  }
  searchPlayers(actor: string, query: unknown): PublicPlayer[] {
    this.requireVerified(actor);
    const handle = textField(query, 'handle', 3, 24).toLowerCase();
    if (!/^[a-z0-9_]+$/.test(handle)) return [];
    this.rateLimit(`search:${actor}`, 30);
    // Literal prefix, escaping underscores rather than treating handles as SQL patterns.
    return this.rows("SELECT player_id FROM players WHERE handle LIKE ? ESCAPE '\\' AND player_id<>? AND (email_verified=1 OR EXISTS (SELECT 1 FROM telegram_login_accounts t WHERE t.player_id=players.player_id)) ORDER BY handle LIMIT 12", `${handle.replaceAll('_', '\\_')}%`, actor)
      .filter(row => !this.blocked(actor, String(row.player_id))).map(row => this.publicPlayer(String(row.player_id)));
  }
  private blocked(a: string, b: string): boolean {
    return !!this.row('SELECT 1 AS found FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)', a, b, b, a);
  }
  private friendsWith(a: string, b: string): boolean {
    const [low, high] = pair(a, b);
    return !this.blocked(a, b) && !!this.row("SELECT 1 AS found FROM friendships WHERE low_id=? AND high_id=? AND state='accepted'", low, high);
  }
  social(actor: string): { friends: PublicPlayer[]; incoming: { requestId: string; player: PublicPlayer }[]; outgoing: { requestId: string; player: PublicPlayer }[]; blocked: PublicPlayer[] } {
    this.requireVerified(actor);
    const result: ReturnType<PlatformService['social']> = { friends: [], incoming: [], outgoing: [], blocked: [] };
    for (const row of this.rows("SELECT * FROM friendships WHERE (low_id=? OR high_id=?) AND state IN ('pending','accepted') ORDER BY updated_at DESC", actor, actor)) {
      const other = String(row.low_id === actor ? row.high_id : row.low_id);
      if (this.blocked(actor, other)) continue;
      if (row.state === 'accepted') result.friends.push(this.publicPlayer(other));
      else result[row.requested_by === actor ? 'outgoing' : 'incoming'].push({ requestId: String(row.request_id), player: this.publicPlayer(other) });
    }
    result.blocked = this.rows('SELECT blocked_id FROM blocks WHERE blocker_id=?', actor).map(row => this.publicPlayer(String(row.blocked_id)));
    return result;
  }
  requestFriend(actor: string, targetInput: unknown): { requestId: string; state: string } {
    this.requireVerified(actor);
    const target = textField(targetInput, 'playerId', 1, 64);
    if (actor === target || this.blocked(actor, target)) fail('ACTION_UNAVAILABLE', 'Действие недоступно', 403);
    this.requireVerified(target);
    this.rateLimit(`friend:${actor}`, 20);
    const [low, high] = pair(actor, target);
    const existing = this.row('SELECT * FROM friendships WHERE low_id=? AND high_id=?', low, high);
    if (existing && (existing.state === 'pending' || existing.state === 'accepted')) return { requestId: String(existing.request_id), state: String(existing.state) };
    if (existing && (existing.state === 'declined' || existing.state === 'removed') && Number(existing.updated_at) + DAY > this.now()) fail('REQUEST_COOLDOWN', 'Повторную заявку можно отправить через сутки', 409);
    const requestId = randomUUID();
    this.run("INSERT INTO friendships (request_id,low_id,high_id,requested_by,state,updated_at) VALUES (?,?,?,?,'pending',?) ON CONFLICT(low_id,high_id) DO UPDATE SET request_id=excluded.request_id,requested_by=excluded.requested_by,state='pending',updated_at=excluded.updated_at", requestId, low, high, actor, this.now());
    return { requestId, state: 'pending' };
  }
  respondFriend(actor: string, requestId: string, action: 'accept' | 'decline' | 'cancel'): void {
    this.requireVerified(actor);
    const row = this.row('SELECT * FROM friendships WHERE request_id=?', requestId);
    if (!row || (row.low_id !== actor && row.high_id !== actor)) fail('NOT_FOUND', 'Заявка не найдена', 404);
    const target = String(row.low_id === actor ? row.high_id : row.low_id);
    if (this.blocked(actor, target)) fail('ACTION_UNAVAILABLE', 'Действие недоступно', 403);
    if ((action === 'cancel') !== (row.requested_by === actor)) fail('FORBIDDEN', 'Это действие недоступно', 403);
    const state = action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'cancelled';
    if (row.state === state) return;
    if (row.state !== 'pending') fail('REQUEST_CLOSED', 'Эта заявка уже закрыта', 409);
    this.run('UPDATE friendships SET state=?,updated_at=? WHERE request_id=?', state, this.now(), requestId);
  }
  private revokePairInvitations(a: string, b: string): void {
    const invites = this.rows("SELECT invitation_id,room_id,invitee_id FROM invitations WHERE state IN ('pending','accepted') AND ((inviter_id=? AND invitee_id=?) OR (inviter_id=? AND invitee_id=?))", a, b, b, a);
    for (const invite of invites) {
      if (this.row('SELECT 1 AS found FROM room_members WHERE room_id=? AND player_id=?', String(invite.room_id), String(invite.invitee_id))) continue;
      this.run("UPDATE invitations SET state='revoked',reason='relationship_changed' WHERE invitation_id=?", String(invite.invitation_id));
      this.run('DELETE FROM seat_reservations WHERE invitation_id=?', String(invite.invitation_id));
    }
  }
  removeFriend(actor: string, target: string): void {
    this.requireVerified(actor);
    const [low, high] = pair(actor, target);
    this.run("UPDATE friendships SET state='removed',updated_at=? WHERE low_id=? AND high_id=? AND state IN ('accepted','pending')", this.now(), low, high);
    this.revokePairInvitations(actor, target);
  }
  blockPlayer(actor: string, targetInput: unknown): void {
    this.requireVerified(actor);
    const target = textField(targetInput, 'playerId', 1, 64);
    this.playerRow(target);
    if (actor === target) fail('INVALID_INPUT', 'Нельзя заблокировать себя');
    this.run('INSERT OR IGNORE INTO blocks (blocker_id,blocked_id,created_at) VALUES (?,?,?)', actor, target, this.now());
    this.removeFriend(actor, target);
  }
  unblockPlayer(actor: string, target: string): void { this.run('DELETE FROM blocks WHERE blocker_id=? AND blocked_id=?', actor, target); }

  /** Keeps operation + its replay receipt inside the same SQLite transaction. */
  mutation<T>(actor: string, operation: string, key: string | undefined, payload: unknown, work: () => T): T {
    if (key !== undefined && !/^[A-Za-z0-9_.:-]{8,100}$/.test(key)) fail('INVALID_IDEMPOTENCY_KEY', 'Обновите страницу и попробуйте снова');
    // Commit expiration independently, even when the requested mutation fails.
    this.expireRooms();
    return this.db.transaction(() => {
      this.expire();
      const scope = /^\/rooms\/([\w-]+)\/(?!cancel$)/.exec(operation);
      if (scope && this.closedRoom(scope[1]) && this.hasSeat(actor, scope[1]))
        fail('ROOM_CLOSED', 'Комната закрыта', 409);
      const payloadHash = digest(JSON.stringify(payload));
      if (key) {
        const previous = this.row('SELECT * FROM idempotency WHERE actor=? AND operation=? AND key=? AND expires_at>?', actor, operation, key, this.now());
        if (previous) {
          if (previous.payload_hash !== payloadHash) fail('IDEMPOTENCY_CONFLICT', 'Обновите страницу и повторите действие', 409);
          return JSON.parse(String(previous.result_json)) as T;
        }
      }
      const result = work();
      if (key) this.run('INSERT OR REPLACE INTO idempotency (actor,operation,key,payload_hash,result_json,expires_at) VALUES (?,?,?,?,?,?)', actor, operation, key, payloadHash, JSON.stringify(result ?? null), this.now() + DAY);
      return result;
    }).immediate();
  }
  private expire(): void {
    const now = this.now();
    for (const row of this.rows('SELECT invitation_id FROM seat_reservations WHERE expires_at<=?', now)) {
      this.run("UPDATE invitations SET state='expired',reason='reservation_expired' WHERE invitation_id=? AND state='accepted'", String(row.invitation_id));
    }
    this.run('DELETE FROM seat_reservations WHERE expires_at<=?', now);
    this.run("UPDATE invitations SET state='expired',reason='invitation_expired' WHERE state='pending' AND expires_at<=?", now);
    this.run('DELETE FROM idempotency WHERE expires_at<=?', now);
    this.run('DELETE FROM web_sessions WHERE expires_at<=? OR (player_id IS NULL AND last_seen_at<=?)', now, now - 60 * 60_000);
  }
  private closedRoom(roomId: string): boolean {
    return !!this.row("SELECT 1 FROM rooms WHERE room_id=? AND (state='cancelled' OR EXISTS (SELECT 1 FROM room_archives a WHERE a.room_id=rooms.room_id))", roomId);
  }
  private renew(roomId: string): void {
    this.run('INSERT OR REPLACE INTO room_deadlines VALUES (?,?)', roomId, this.now() + 600_000);
  }

  // Each document has a random identifier. A delayed ping must not undo a later
  // pagehide. A different tab (or a restored page with a newer sequence) can stay.
  presence(actor: string, roomId: string, input: Record<string, unknown>): void {
    const connection = textField(input.connection, 'connection', 8, 80);
    const sequence = intField(input.sequence, 'sequence', 1, Number.MAX_SAFE_INTEGER);
    if (typeof input.departed !== 'boolean') fail('INVALID_INPUT', 'Проверьте запрос');
    this.expireRooms();
    this.db.transaction(() => {
      this.member(actor, roomId);
      const room = this.roomRow(roomId);
      if (room.state === 'cancelled' || room.archived) {
        if (input.departed) return;
        fail('ROOM_CLOSED', 'Комната закрыта', 409);
      }
      const previous = this.row('SELECT * FROM room_connections WHERE room_id=? AND player_id=? AND connection=?', roomId, actor, connection);
      if (previous && Number(previous.sequence) >= sequence) return;
      this.run('INSERT OR REPLACE INTO room_connections VALUES (?,?,?,?,?,?)', roomId, actor, connection, sequence, input.departed ? 1 : 0, this.now());
      if (!input.departed || (previous && !previous.departed && Number(previous.seen_at) > this.now() - 90_000)) this.renew(roomId);
    }).immediate();
  }

  private closeActive(roomId: string): void {
    this.run("INSERT OR IGNORE INTO room_archives SELECT room_id,? FROM rooms WHERE room_id=? AND state='finished'", this.now(), roomId);
    this.run("UPDATE rooms SET state=CASE WHEN state='finished' THEN state ELSE 'cancelled' END,revision=revision+1 WHERE room_id=?", roomId);
    this.run("DELETE FROM room_rematch_votes WHERE room_id=?", roomId);
    this.run('INSERT OR IGNORE INTO room_stops(room_id,start_id) SELECT room_id,start_command_id FROM start_commands WHERE room_id=? AND attempts>0', roomId);
    this.run("UPDATE start_commands SET completed_at=?, last_error='room_closed' WHERE room_id=? AND completed_at IS NULL", this.now(), roomId);
    this.run('DELETE FROM room_deadlines WHERE room_id=?', roomId);
    this.run('DELETE FROM room_connections WHERE room_id=?', roomId);
    this.revokeRoomInvites(roomId);
    this.run("UPDATE invitations SET state='revoked',reason='room_closed' WHERE room_id=? AND state='accepted'", roomId);
  }

  private expireRooms(): void {
    const now = this.now();
    if (!this.row('SELECT 1 FROM room_deadlines WHERE expires_at<=? LIMIT 1', now)) return;
    this.db.transaction(() => {
      for (const row of this.rows("SELECT room_id FROM room_deadlines WHERE expires_at<=?", now)) this.closeActive(String(row.room_id));
    }).immediate();
  }

  private roomRow(roomId: string): Row {
    this.expireRooms();
    return this.row('SELECT r.*, a.closed_at IS NOT NULL AS archived FROM rooms r LEFT JOIN room_archives a USING(room_id) WHERE room_id=?', roomId) ?? fail('NOT_FOUND', 'Комната не найдена', 404);
  }
  private member(actor: string, roomId: string): Row { return this.row('SELECT * FROM room_members WHERE room_id=? AND player_id=?', roomId, actor) ?? fail('FORBIDDEN', 'Нет доступа к комнате', 403); }
  private hasSeat(actor: string, roomId: string): boolean {
    return !!this.row('SELECT 1 FROM room_members WHERE room_id=? AND player_id=?', roomId, actor);
  }
  private host(actor: string, roomId: string): Row {
    const row = this.roomRow(roomId);
    if (row.host_player_id !== actor) fail('FORBIDDEN', 'Только хозяин комнаты может это сделать', 403);
    return row;
  }
  private lobby(row: Row): void { if (row.state !== 'lobby') fail('ROOM_NOT_OPEN', 'Изменить эту комнату уже нельзя', 409); }
  private revision(row: Row, expected: unknown): void { if (intField(expected, 'expectedRevision', 1, Number.MAX_SAFE_INTEGER) !== row.revision) fail('STALE_REVISION', 'Комната изменилась. Обновите страницу', 409); }
  private bump(roomId: string, resetReady = false): void {
    const room = this.roomRow(roomId);
    const reconcile = this.games.get(String(room.game_id))?.reconcileRoster;
    if (reconcile) this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify(reconcile(JSON.parse(String(room.settings_json)) as Record<string, unknown>, this.participants(roomId))), roomId);
    this.run('UPDATE rooms SET revision=revision+1 WHERE room_id=?', roomId);
    if (resetReady) this.run("UPDATE room_members SET ready=CASE WHEN player_id IS NULL THEN 1 ELSE 0 END WHERE room_id=?", roomId);
  }
  private participants(roomId: string): Participant[] {
    return this.rows(`SELECT m.*,p.handle,p.display_name AS account_name,a.avatar AS legacy_avatar,
      e.avatar AS extra_avatar,e.photo_version,g.player_id AS guest_id FROM room_members m
      LEFT JOIN players p ON p.player_id=m.player_id LEFT JOIN player_avatar a ON a.player_id=m.player_id
      LEFT JOIN player_avatar_extra e ON e.player_id=m.player_id LEFT JOIN room_guests g ON g.player_id=m.player_id
      WHERE m.room_id=? ORDER BY seat_index`, roomId).map(row => ({
      participantId: String(row.participant_id), playerId: row.player_id ? String(row.player_id) : null,
      handle: row.handle && !row.guest_id ? String(row.handle) : '', displayName: String(row.account_name ?? row.display_name),
      ...(row.guest_id ? { guest: true as const } : {}),
      ...(row.extra_avatar || row.legacy_avatar ? { avatar: (row.extra_avatar ?? row.legacy_avatar) as AvatarChoice } : {}),
      ...(row.extra_avatar === 'photo' && row.photo_version ? { avatarVersion: String(row.photo_version) } : {}),
      seatIndex: Number(row.seat_index), ready: !!row.ready, controller: JSON.parse(String(row.controller_json)) as Controller,
    }));
  }
  private occupancy(roomId: string): number {
    return Number(this.row('SELECT COUNT(*) AS count FROM room_members WHERE room_id=?', roomId)?.count ?? 0)
      + Number(this.row('SELECT COUNT(*) AS count FROM seat_reservations WHERE room_id=? AND expires_at>?', roomId, this.now())?.count ?? 0);
  }
  private vacantSeat(roomId: string, capacity: number): number {
    const used = new Set(this.rows('SELECT seat_index FROM room_members WHERE room_id=?', roomId).map(row => Number(row.seat_index)));
    for (let i = 0; i < capacity; i++) if (!used.has(i)) return i;
    return fail('ROOM_FULL', 'В комнате нет свободных мест', 409);
  }
  private roomView(roomId: string): Room {
    const row = this.roomRow(roomId);
    const start = ['forpost', 'tyaga'].includes(String(row.game_id)) && row.state === 'starting'
      ? this.row('SELECT last_error,next_attempt_at FROM start_commands WHERE room_id=? AND completed_at IS NULL', roomId) : undefined;
    let startWaiting: Room['startWaiting'];
    if (start) {
      let saved: unknown;
      try { saved = JSON.parse(String(start.last_error)); } catch { /* Older unconfirmed records are still readable. */ }
      startWaiting = { ...(parseStartWaiting(saved) ?? { reason: 'service' as const, retryAt: Number(start.next_attempt_at) }), retryAt: Number(start.next_attempt_at) };
    }
    const game = this.games.get(String(row.game_id));
    const countdown = row.state === 'starting' && this.row(
      'SELECT next_attempt_at FROM start_commands WHERE room_id=? AND completed_at IS NULL AND attempts=0', roomId);
    const capacityRejected = row.state === 'lobby' && this.row("SELECT 1 AS found FROM start_commands WHERE room_id=? AND completed_at IS NOT NULL AND last_error='game_busy'", roomId);
    return {
      roomId, gameId: String(row.game_id), title: String(row.title), hostPlayerId: String(row.host_player_id),
      state: row.state as Room['state'], capacity: Number(row.capacity), rulesVersion: String(row.rules_version), contentVersion: String(row.content_version),
      revision: Number(row.revision), settings: JSON.parse(String(row.settings_json)), members: this.participants(roomId),
      reservedSeats: Number(this.row('SELECT COUNT(*) AS count FROM seat_reservations WHERE room_id=? AND expires_at>?', roomId, this.now())?.count ?? 0),
      matchId: row.match_id ? String(row.match_id) : null, outcome: row.outcome_json ? JSON.parse(String(row.outcome_json)) : null, createdAt: Number(row.created_at),
      ...(row.archived ? {archived:true as const} : {}),
      ...(!row.archived && row.state === 'finished' && row.game_id !== 'tidebreak' && row.game_id !== 'blind-fairway' && (game?.supportsRoomRematch || game?.separateRoundStorage) ? {
        rematchSeats: this.rows('SELECT seat_index FROM room_rematch_votes WHERE room_id=? AND match_id=? ORDER BY seat_index', roomId, String(row.match_id)).map(vote => Number(vote.seat_index)),
      } : {}),
      ...(countdown && Number(countdown.next_attempt_at) > this.now() ? { countdownMs: Number(countdown.next_attempt_at) - this.now() } : {}),
      ...(startWaiting ? { startWaiting } : {}),
      ...(capacityRejected ? { startError: 'GAME_BUSY' as const } : {}),
    };
  }
  getRoom(actor: string, roomId: string): Room { this.member(actor, roomId); return this.roomView(roomId); }
  activeRooms(actor: string, gameId: string | null): Room[] {
    this.expireRooms();
    return this.rows(`SELECT r.room_id FROM rooms r JOIN room_members m USING(room_id)
      WHERE m.player_id=? AND (r.state IN ('lobby','starting','playing') OR (? IS NOT NULL AND r.state='finished' AND r.room_id NOT IN (SELECT room_id FROM room_archives)))
      AND (r.game_id=? OR (? IS NULL AND r.host_player_id=?)) ORDER BY r.created_at DESC`, actor, gameId, gameId, gameId, actor)
      .map(row => this.roomView(String(row.room_id)));
  }
  listRooms(actor: string): Room[] {
    this.expireRooms();
    // A history cap must never hide a room the player can still return to.
    const active = this.rows("SELECT r.room_id FROM rooms r JOIN room_members m ON m.room_id=r.room_id WHERE m.player_id=? AND r.state IN ('lobby','starting','playing') ORDER BY r.created_at DESC,r.room_id DESC", actor);
    const history = this.rows("SELECT r.room_id FROM rooms r JOIN room_members m ON m.room_id=r.room_id WHERE m.player_id=? AND r.state IN ('finished','cancelled') AND NOT EXISTS (SELECT 1 FROM room_list_hidden h WHERE h.player_id=m.player_id AND h.room_id=r.room_id) ORDER BY r.created_at DESC,r.room_id DESC LIMIT 50", actor);
    return [...active, ...history].map(row => this.roomView(String(row.room_id)));
  }
  hiddenRoomCount(actor: string): number {
    return Number(this.row("SELECT COUNT(*) AS count FROM room_list_hidden h JOIN rooms r ON r.room_id=h.room_id JOIN room_members m ON m.room_id=r.room_id AND m.player_id=h.player_id WHERE h.player_id=? AND r.state IN ('finished','cancelled')", actor)?.count ?? 0);
  }
  clearRoomHistory(actor: string): void {
    this.run("INSERT OR IGNORE INTO room_list_hidden (player_id,room_id) SELECT ?,r.room_id FROM rooms r JOIN room_members m ON m.room_id=r.room_id WHERE m.player_id=? AND r.state IN ('finished','cancelled')", actor, actor);
  }
  restoreRoomHistory(actor: string): void {
    this.run('DELETE FROM room_list_hidden WHERE player_id=?', actor);
  }
  private gameSettings(game: GameRegistration, input: unknown): Record<string, unknown> {
    if (game.normalizeSettings) return game.normalizeSettings(input);
    if (input !== undefined && (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).length)) {
      fail('INVALID_SETTINGS', 'Проверьте настройки игры');
    }
    return {};
  }
  private roomGameVersion(game: GameRegistration, row: Row) {
    const rulesVersion = String(row.rules_version), contentVersion = String(row.content_version);
    const version = game.resolveRoomVersion
      ? game.resolveRoomVersion(rulesVersion, contentVersion)
      : game.rulesVersion === rulesVersion && game.contentVersion === contentVersion
        ? { normalizeSettings: (input: unknown) => this.gameSettings(game, input), botVersion: '1' }
        : undefined;
    return version ?? fail('GAME_VERSION_UNAVAILABLE', 'Игра обновилась. Создайте новую комнату', 409);
  }
  createRoom(actor: string, input: Record<string, unknown>): Room {
    this.requireVerified(actor);
    const gameId = textField(input.gameId, 'gameId', 1, 64);
    const game = this.games.get(gameId);
    if (!game || game.status !== 'available' || !game.runtime) fail('GAME_UNAVAILABLE', 'Эта игра пока недоступна', 409);
    const capacity = intField(input.capacity, 'capacity', game.minPlayers, game.maxPlayers);
    this.expireRooms();
    this.checkRoomLimit(actor);
    const title = input.title === undefined ? `Комната ${this.publicPlayer(actor).displayName}` : textField(input.title, 'title', 1, 60).trim();
    if (!title) fail('INVALID_INPUT', 'Укажите название комнаты');
    if (gameId === 'forpost' && input.settings && typeof input.settings === 'object' && 'loadouts' in input.settings) fail('INVALID_SETTINGS', 'Настройте участников в комнате');
    const settings = this.gameSettings(game, input.settings);
    game.validateRoom?.(settings, capacity);
    const roomId = randomUUID();
    this.run("INSERT INTO rooms (room_id,game_id,title,host_player_id,state,capacity,rules_version,content_version,revision,settings_json,created_at,match_id,outcome_json) VALUES (?,?,?,?,'lobby',?,?,?,1,?,?,NULL,NULL)", roomId, gameId, title, actor, capacity, game.rulesVersion, game.contentVersion, JSON.stringify(settings), this.now());
    this.run('INSERT INTO room_members (participant_id,room_id,player_id,seat_index,ready,controller_json,display_name) VALUES (?,?,?,?,0,?,?)', randomUUID(), roomId, actor, 0, JSON.stringify({ kind: 'human', playerId: actor }), this.publicPlayer(actor).displayName);
    this.renew(roomId);
    return this.roomView(roomId);
  }
  /** Called inside mutation() so the final vote and frozen start command commit together. */
  tidebreakPilot(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.roomRow(roomId);
    const member = this.member(actor, roomId);
    if (row.archived) fail('ROOM_CLOSED', 'Комната закрыта', 409);
    if (row.game_id !== 'tidebreak') fail('ACTION_UNAVAILABLE', 'Недоступно в этой игре', 409);
    this.revision(row, input.expectedRevision);
    const room = this.roomView(roomId);
    const settings = room.settings;
    const host = room.hostPlayerId;
    const seat = String(member.participant_id);
    if (input.matchId !== undefined) {
      if (row.state !== 'finished' || row.match_id !== input.matchId || input.ready !== undefined)
        fail('MATCH_NOT_FINISHED', 'Проверьте результаты заезда', 409);
      const votes = new Set((settings.votes as string[] | undefined) ?? []);
      // Legacy matches chose hulls over the live connection. Only fill the
      // caller's missing choice, never overwrite a frozen or voted selection.
      const hulls = (settings.hulls ?? {}) as Record<string, number>;
      if (hulls[seat] === undefined && input.hull !== undefined) {
        hulls[seat] = intField(input.hull, 'hull', 0, 5);
        settings.hulls = hulls;
        this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify(settings), roomId);
      }
      votes.add(seat);
      if (!room.members.every(p => votes.has(p.participantId))) {
        this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify({ ...settings, votes: [...votes] }), roomId);
        return this.roomView(roomId);
      }
      const lobby = this.rematch(host, roomId, input);
      this.run('UPDATE room_members SET ready=1 WHERE room_id=?', roomId);
      return this.startRoom(host, roomId, { expectedRevision: lobby.revision });
    }
    this.lobby(row);
    const hull = intField(input.hull, 'hull', 0, 5);
    if (typeof input.ready !== 'boolean') fail('INVALID_INPUT', 'Укажите готовность');
    // Paint is cosmetic. Two friends can choose the same colour without a race for a slot.
    if (input.color !== undefined) {
      settings.colors = { ...(settings.colors as Record<string, number>), [seat]: intField(input.color, 'color', 0, 5) };
    }
    const hulls = { ...(settings.hulls as Record<string, number>), [seat]: hull };
    this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify({ ...settings, hulls }), roomId);
    const updated = this.setReady(actor, roomId, input);
    if (updated.members.length >= 2 && !updated.reservedSeats && updated.members.every(p => p.ready))
      return this.startRoom(host, roomId, input);
    return updated;
  }
  setReady(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.roomRow(roomId); this.lobby(row); this.member(actor, roomId); this.revision(row, input.expectedRevision);
    if (typeof input.ready !== 'boolean') fail('INVALID_INPUT', 'Отметьте, готовы ли вы играть');
    this.run('UPDATE room_members SET ready=? WHERE room_id=? AND player_id=?', input.ready ? 1 : 0, roomId, actor);
    // Ready flags refer to roster/settings revision; changing another ready flag never invalidates them.
    return this.roomView(roomId);
  }
  changeSettings(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.host(actor, roomId); this.lobby(row); this.revision(row, input.expectedRevision);
    const game = this.games.get(String(row.game_id))!;
    const capacity = input.capacity === undefined ? Number(row.capacity) : intField(input.capacity, 'capacity', game.minPlayers, game.maxPlayers);
    if (capacity < this.occupancy(roomId) || this.participants(roomId).some(p => p.seatIndex >= capacity)) fail('ROOM_FULL', 'Сначала освободите занятые места', 409);
    const title = input.title === undefined ? String(row.title) : textField(input.title, 'title', 1, 60).trim();
    if (!title) fail('INVALID_INPUT', 'Укажите название комнаты');
    const priorSettings = JSON.parse(String(row.settings_json)) as Record<string, unknown>;
    if (game.gameId === 'forpost' && input.settings && typeof input.settings === 'object' && 'loadouts' in input.settings) fail('INVALID_SETTINGS', 'Настройте участников в комнате');
    const editable = game.gameId === 'tidebreak' ? { track: priorSettings.track } : priorSettings;
    const settingsInput = input.settings === undefined ? editable : game.gameId === 'forpost' && input.settings && typeof input.settings === 'object'
      ? { ...priorSettings, ...input.settings } : input.settings;
    const settings = this.roomGameVersion(game, row).normalizeSettings(settingsInput, priorSettings);
    if (game.gameId === 'tidebreak' && priorSettings.colors) settings.colors = priorSettings.colors;
    if (game.gameId === 'tidebreak' && priorSettings.hulls) settings.hulls = priorSettings.hulls;
    game.validateRoom?.(settings, capacity);
    this.run('UPDATE rooms SET capacity=?,title=?,settings_json=? WHERE room_id=?', capacity, title, JSON.stringify(settings), roomId); this.bump(roomId, true);
    return this.roomView(roomId);
  }
  private checkRoomLimit(actor: string): void {
    const count = Number(this.row("SELECT COUNT(*) AS count FROM rooms WHERE host_player_id=? AND state IN ('lobby','starting','playing')", actor)?.count ?? 0);
    if (count >= 5) fail('ROOM_LIMIT', 'Сначала закройте одну из ваших активных комнат', 409);
  }
  transferHost(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.host(actor, roomId); this.lobby(row); this.revision(row, input.expectedRevision);
    const target = textField(input.playerId, 'playerId', 1, 64); this.member(target, roomId);
    if (this.guestRoom(target)) fail('GUEST_ROOM_ONLY', 'Хозяином может стать только игрок с аккаунтом', 403);
    if (target !== actor) this.checkRoomLimit(target);
    this.run('UPDATE rooms SET host_player_id=? WHERE room_id=?', target, roomId); this.bump(roomId, true);
    this.run('DELETE FROM room_guest_links WHERE room_id=?', roomId);
    // Invitations authored by the former host no longer grant new lobby access.
    for (const invite of this.rows("SELECT invitation_id FROM invitations WHERE room_id=? AND state IN ('pending','accepted')", roomId)) this.revokeInvitation(actor, String(invite.invitation_id), true);
    return this.roomView(roomId);
  }
  forpostSetup(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.roomRow(roomId); this.lobby(row); this.member(actor, roomId); this.revision(row, input.expectedRevision);
    if (row.game_id !== 'forpost') fail('INVALID_SETTINGS', 'Настройка недоступна');
    const members = this.participants(roomId);
    const target = input.participantId === undefined ? members.find(p => p.playerId === actor) : members.find(p => p.participantId === input.participantId);
    if (!target) fail('NOT_FOUND', 'Участник не найден', 404);
    if (target.controller.kind === 'human') {
      if (target.playerId !== actor) fail('FORBIDDEN', 'Можно менять только своего бойца', 403);
      if (target.ready) fail('PLAYER_READY', 'Сначала отмените готовность', 409);
      if (input.botLevel !== undefined) fail('INVALID_SETTINGS', 'Уровень выбирается только для бота');
    } else if (row.host_player_id !== actor) fail('FORBIDDEN', 'Ботов настраивает хозяин комнаты', 403);
    if (input.team !== undefined && !['A', 'B'].includes(String(input.team)) || input.weapon !== undefined && !['carbine', 'shotgun', 'rifle'].includes(String(input.weapon)) ||
      input.tool !== undefined && !['barrier', 'smoke', 'repair'].includes(String(input.tool)) || input.botLevel !== undefined && !['novice', 'normal', 'strong'].includes(String(input.botLevel))) fail('INVALID_SETTINGS', 'Выберите оснащение из списка');
    const settings = JSON.parse(String(row.settings_json)) as Record<string, unknown>;
    const old = (settings.loadouts ?? {}) as Record<string, Record<string, unknown>>;
    const loadouts = Object.fromEntries(Object.entries(old).filter(([id]) => members.some(p => p.participantId === id)));
    loadouts[target.participantId] = { team: target.seatIndex % 2 === 0 ? 'A' : 'B', weapon: 'carbine', tool: 'barrier',
      botLevel: target.controller.kind === 'bot' ? ({ easy: 'novice', normal: 'normal', hard: 'strong' } as const)[target.controller.difficulty] : 'normal',
      ...old[target.participantId], ...(input.team === undefined ? {} : { team: input.team }), ...(input.weapon === undefined ? {} : { weapon: input.weapon }),
      ...(input.tool === undefined ? {} : { tool: input.tool }), ...(input.botLevel === undefined ? {} : { botLevel: input.botLevel }) };
    const game = this.games.get('forpost')!;
    const normalized = this.roomGameVersion(game, row).normalizeSettings({ ...settings, loadouts });
    this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify(normalized), roomId);
    if (target.controller.kind === 'bot' && input.botLevel !== undefined) {
      const difficulty = ({ novice: 'easy', normal: 'normal', strong: 'hard' } as const)[input.botLevel as 'novice' | 'normal' | 'strong'];
      this.run('UPDATE room_members SET controller_json=? WHERE participant_id=? AND room_id=?', JSON.stringify({ ...target.controller, difficulty }), target.participantId, roomId);
    }
    this.bump(roomId, true); return this.roomView(roomId);
  }
  private revokeRoomInvites(roomId: string): void {
    this.run('DELETE FROM room_guest_links WHERE room_id=?', roomId);
    this.run("UPDATE invitations SET state='revoked',reason='room_closed' WHERE room_id=? AND state='pending'", roomId);
    this.run("UPDATE invitations SET state='revoked',reason='room_closed' WHERE room_id=? AND state='accepted' AND invitation_id IN (SELECT invitation_id FROM seat_reservations WHERE room_id=?)", roomId, roomId);
    this.run('DELETE FROM seat_reservations WHERE room_id=?', roomId);
  }
  cancelRoom(actor: string, roomId: string): Room {
    const row = this.host(actor, roomId);
    if (row.state === 'cancelled' || row.archived) return this.roomView(roomId);
    this.db.transaction(() => this.closeActive(roomId)).immediate();
    return this.roomView(roomId);
  }
  leaveRoom(actor: string, roomId: string): Room {
    const row = this.roomRow(roomId);
    const member = this.row('SELECT * FROM room_members WHERE room_id=? AND player_id=?', roomId, actor);
    if (!member) fail('NOT_FOUND', 'Вы не состоите в комнате', 404);
    // The permanent lobby departure remains available to non-hosts. Active
    // seats and the host are never deleted or implicitly cancelled on exit.
    if (row.state !== 'lobby' || row.host_player_id === actor) return this.roomView(roomId);
    this.run('DELETE FROM room_members WHERE participant_id=?', String(member.participant_id));
    this.run("UPDATE invitations SET state='revoked',reason='left_room' WHERE room_id=? AND invitee_id=? AND state IN ('pending','accepted')", roomId, actor);
    this.bump(roomId, true); return this.roomView(roomId);
  }
  kick(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.host(actor, roomId); this.lobby(row); this.revision(row, input.expectedRevision);
    const participantId = textField(input.participantId, 'participantId', 1, 64);
    const member = this.row('SELECT * FROM room_members WHERE room_id=? AND participant_id=?', roomId, participantId);
    if (!member) fail('NOT_FOUND', 'Участник не найден', 404);
    if (member.player_id === actor) fail('INVALID_INPUT', 'Передайте роль создателя или закройте комнату');
    this.run('DELETE FROM room_members WHERE participant_id=?', participantId);
    if (member.player_id) this.run("UPDATE invitations SET state='revoked',reason='removed_from_room' WHERE room_id=? AND invitee_id=? AND state IN ('pending','accepted')", roomId, String(member.player_id));
    this.bump(roomId, true); return this.roomView(roomId);
  }
  addBot(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.host(actor, roomId); this.lobby(row); this.revision(row, input.expectedRevision);
    const game = this.games.get(String(row.game_id));
    if (!game?.supportsBots) fail('BOTS_UNSUPPORTED', 'В этой игре пока нет ботов', 409);
    const difficulty = input.difficulty;
    if (typeof difficulty !== 'string' || !['easy', 'normal', 'hard'].includes(difficulty)) fail('INVALID_INPUT', 'Выберите сложность бота');
    if (this.occupancy(roomId) >= Number(row.capacity)) fail('ROOM_FULL', 'В комнате нет свободных мест', 409);
    const participantId = randomUUID();
    const controller: Controller = { kind: 'bot', botProfileId: `${game.gameId}:${difficulty}`, botVersion: this.roomGameVersion(game, row).botVersion, difficulty: difficulty as Difficulty };
    const seat = this.vacantSeat(roomId, Number(row.capacity));
    this.run('INSERT INTO room_members (participant_id,room_id,player_id,seat_index,ready,controller_json,display_name) VALUES (?,?,NULL,?,1,?,?)', participantId, roomId, seat, JSON.stringify(controller), `Бот ${seat + 1}`);
    this.bump(roomId, true); return this.roomView(roomId);
  }
  removeBot(actor: string, roomId: string, participantId: string, input: Record<string, unknown>): Room {
    const member = this.row('SELECT player_id FROM room_members WHERE room_id=? AND participant_id=?', roomId, participantId);
    if (!member || member.player_id !== null) fail('NOT_FOUND', 'Бот не найден', 404);
    return this.kick(actor, roomId, { ...input, participantId });
  }
  private canJoin(actor: string, roomId: string): void {
    this.requireVerified(actor);
    const row = this.roomRow(roomId); this.lobby(row);
    for (const member of this.participants(roomId)) if (member.playerId && this.blocked(actor, member.playerId)) fail('ACTION_UNAVAILABLE', 'Действие недоступно', 403);
  }
  invite(actor: string, roomId: string, targetInput: unknown): Invitation {
    this.requireVerified(actor); const row = this.host(actor, roomId); this.lobby(row);
    const target = textField(targetInput, 'playerId', 1, 64);
    if (!this.friendsWith(actor, target)) fail('FRIENDS_REQUIRED', 'Сначала добавьте игрока в друзья', 403);
    this.canJoin(target, roomId);
    if (this.row('SELECT 1 AS found FROM room_members WHERE room_id=? AND player_id=?', roomId, target)) fail('ALREADY_JOINED', 'Друг уже в комнате', 409);
    const existing = this.row("SELECT invitation_id FROM invitations WHERE room_id=? AND invitee_id=? AND state IN ('pending','accepted')", roomId, target);
    if (existing) return this.invitationView(String(existing.invitation_id));
    this.rateLimit(`invite:${actor}`, 30);
    const id = randomUUID();
    this.run("INSERT INTO invitations (invitation_id,room_id,inviter_id,invitee_id,state,created_at,expires_at,accepted_at,reason) VALUES (?,?,?,?,'pending',?,?,NULL,NULL)", id, roomId, actor, target, this.now(), this.now() + INVITE_TTL);
    this.run("INSERT INTO site_notifications (event_id,player_id,kind,invitation_id,created_at) VALUES (?,?,'game_invitation',?,?)", randomUUID(), target, id, this.now());
    // Optional adapter checks existing opt-in/binding in this same transaction. No send occurs here.
    this.invitationDelivery?.(id);
    return this.invitationView(id);
  }
  private invitationRow(id: string): Row { return this.row('SELECT * FROM invitations WHERE invitation_id=?', id) ?? fail('NOT_FOUND', 'Приглашение не найдено', 404); }
  private invitationView(id: string): Invitation {
    const row = this.invitationRow(id); const room = this.roomRow(String(row.room_id));
    const reservation = this.row('SELECT expires_at FROM seat_reservations WHERE invitation_id=?', id);
    let state = row.state as Invitation['status']; let reason = row.reason ? String(row.reason) : null;
    if (state === 'pending' && Number(row.expires_at) <= this.now()) { state = 'expired'; reason = 'invitation_expired'; }
    if (state === 'accepted' && reservation && Number(reservation.expires_at) <= this.now()) { state = 'expired'; reason = 'reservation_expired'; }
    return {
      invitationId: id, roomId: String(row.room_id), roomTitle: String(room.title), gameId: String(room.game_id),
      inviter: this.publicPlayer(String(row.inviter_id)), invitee: this.publicPlayer(String(row.invitee_id)),
      status: state, displayStatus: state === 'pending' && this.occupancy(String(row.room_id)) >= Number(room.capacity) ? 'full' : state,
      expiresAt: Number(row.expires_at), reservationExpiresAt: reservation ? Number(reservation.expires_at) : null,
      reason, url: `${this.publicOrigin}/invitations/${id}`,
    };
  }
  getInvitation(actor: string, id: string): Invitation {
    const row = this.invitationRow(id);
    if (row.inviter_id !== actor && row.invitee_id !== actor) fail('NOT_FOUND', 'Приглашение не найдено', 404);
    return this.invitationView(id);
  }
  listInvitations(actor: string): Invitation[] {
    this.expireRooms();
    // Joined, expired and closed invitations are history. Keep every pending offer or
    // unexpired reservation visible even when the account has a long invitation history.
    const now = this.now();
    return this.rows(`
      WITH visible AS (
        SELECT i.invitation_id,i.created_at,
          CASE WHEN r.state='lobby' AND (
            (i.state='pending' AND i.expires_at>?) OR
            (i.state='accepted' AND EXISTS (SELECT 1 FROM seat_reservations s WHERE s.invitation_id=i.invitation_id AND s.expires_at>?))
          ) THEN 1 ELSE 0 END AS actionable
        FROM invitations i JOIN rooms r ON r.room_id=i.room_id
        WHERE i.invitee_id=? OR i.inviter_id=?
      ), history AS (
        SELECT * FROM visible WHERE actionable=0 ORDER BY created_at DESC,invitation_id DESC LIMIT 100
      )
      SELECT invitation_id FROM (
        SELECT * FROM visible WHERE actionable=1 UNION ALL SELECT * FROM history
      ) ORDER BY actionable DESC,created_at DESC,invitation_id DESC
    `, now, now, actor, actor).map(row => this.invitationView(String(row.invitation_id)));
  }
  acceptInvitation(actor: string, id: string): Invitation {
    this.requireVerified(actor); const row = this.invitationRow(id);
    if (row.invitee_id !== actor) fail('NOT_FOUND', 'Приглашение не найдено', 404);
    if (row.state === 'accepted') return this.invitationView(id);
    if (row.state !== 'pending' || Number(row.expires_at) <= this.now()) fail('INVITATION_CLOSED', 'Приглашение больше не действует', 409);
    const roomId = String(row.room_id); const room = this.roomRow(roomId);
    this.canJoin(actor, roomId);
    if (room.host_player_id !== row.inviter_id || !this.friendsWith(actor, String(row.inviter_id))) fail('ACTION_UNAVAILABLE', 'Действие недоступно', 403);
    if (this.occupancy(roomId) >= Number(room.capacity)) fail('ROOM_FULL', 'В комнате нет свободных мест', 409);
    this.run('INSERT INTO seat_reservations (room_id,player_id,invitation_id,expires_at) VALUES (?,?,?,?)', roomId, actor, id, Math.min(this.now() + RESERVATION_TTL, Number(row.expires_at)));
    this.run("UPDATE invitations SET state='accepted',accepted_at=? WHERE invitation_id=?", this.now(), id);
    return this.invitationView(id);
  }
  declineInvitation(actor: string, id: string): Invitation {
    const row = this.invitationRow(id);
    if (row.invitee_id !== actor) fail('NOT_FOUND', 'Приглашение не найдено', 404);
    if (row.state === 'declined') return this.invitationView(id);
    if (row.state !== 'pending') fail('INVITATION_CLOSED', 'Приглашение уже обработано', 409);
    this.run("UPDATE invitations SET state='declined' WHERE invitation_id=?", id);
    return this.invitationView(id);
  }
  revokeInvitation(actor: string, id: string, internal = false): Invitation {
    const row = this.invitationRow(id);
    if (!internal && row.inviter_id !== actor) fail('NOT_FOUND', 'Приглашение не найдено', 404);
    if (this.row('SELECT 1 AS found FROM room_members WHERE room_id=? AND player_id=?', String(row.room_id), String(row.invitee_id))) return this.invitationView(id);
    if (row.state === 'pending' || row.state === 'accepted') {
      this.run("UPDATE invitations SET state='revoked',reason='revoked_by_host' WHERE invitation_id=?", id);
      this.run('DELETE FROM seat_reservations WHERE invitation_id=?', id);
    }
    return this.invitationView(id);
  }
  joinRoom(actor: string, roomId: string): Room {
    this.requireVerified(actor);
    if (this.hasSeat(actor, roomId)) {
      const room = this.roomView(roomId);
      if (room.state === 'cancelled' || room.archived) fail('ROOM_CLOSED', 'Комната закрыта', 409);
      return room;
    }
    this.canJoin(actor, roomId);
    const reservation = this.row('SELECT * FROM seat_reservations WHERE room_id=? AND player_id=? AND expires_at>?', roomId, actor, this.now());
    if (!reservation) fail('RESERVATION_REQUIRED', 'Сначала примите приглашение в эту комнату', 403);
    return this.seatPlayer(actor, roomId, this.publicPlayer(actor).displayName);
  }
  private seatPlayer(actor: string, roomId: string, displayName: string): Room {
    const room = this.roomRow(roomId);
    this.run('INSERT INTO room_members (participant_id,room_id,player_id,seat_index,ready,controller_json,display_name) VALUES (?,?,?,?,0,?,?)', randomUUID(), roomId, actor, this.vacantSeat(roomId, Number(room.capacity)), JSON.stringify({ kind: 'human', playerId: actor }), displayName);
    this.run('DELETE FROM seat_reservations WHERE room_id=? AND player_id=?', roomId, actor);
    this.bump(roomId, true); this.renew(roomId); return this.roomView(roomId);
  }
  createGuestLink(actor: string, roomId: string): { url: string } {
    this.requireVerified(actor);
    const room = this.host(actor, roomId);
    this.lobby(room);
    this.checkGuestGame(room);
    this.run('INSERT OR IGNORE INTO room_guest_links VALUES (?,?)', roomId, secret());
    return this.currentGuestLink(actor, roomId)!;
  }
  currentGuestLink(actor: string, roomId: string): { url: string } | undefined {
    this.requireVerified(actor);
    this.lobby(this.host(actor, roomId));
    const token = this.row('SELECT token FROM room_guest_links WHERE room_id=?', roomId)?.token;
    return token ? { url: new URL(`/join#${token}`, this.publicOrigin).href } : undefined;
  }
  revokeGuestLink(actor: string, roomId: string): void {
    this.host(actor, roomId);
    this.run('DELETE FROM room_guest_links WHERE room_id=?', roomId);
  }
  leaveGuestLobby(actor: string, roomId: string): void {
    this.db.transaction(() => {
      if (this.roomRow(roomId).state === 'lobby' && this.hasSeat(actor, roomId)) this.leaveRoom(actor, roomId);
    }).immediate();
  }
  private checkGuestGame(room: Row): void {
    const game = this.games.get(String(room.game_id));
    if (!game?.runtime || game.status !== 'available') fail('GAME_UNAVAILABLE', 'Эта игра пока недоступна', 409);
  }
  joinByGuestLink(session: SessionRecord, token: unknown, displayName: unknown): { roomId: string; expiresAt: number } {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token))
      fail('GUEST_LINK_INVALID', 'Ссылка больше не действует', 404);
    this.expireRooms();
    return this.db.transaction(() => {
      const link = this.row('SELECT room_id FROM room_guest_links WHERE token=?', token);
      if (!link) fail('GUEST_LINK_INVALID', 'Ссылка больше не действует', 404);
      const roomId = String(link.room_id);
      const room = this.roomRow(roomId);
      this.checkGuestGame(room);
      const actor = session.playerId;
      if (actor && this.hasSeat(actor, roomId)) return { roomId, expiresAt: session.expiresAt };
      this.lobby(room);
      if (actor) {
        if (this.guestRoom(actor)) fail('GUEST_ROOM_ONLY', 'Сначала выйдите из гостевой комнаты', 403);
        this.canJoin(actor, roomId);
      }
      this.expire();
      const reservation = actor && this.row('SELECT 1 FROM seat_reservations WHERE room_id=? AND player_id=?', roomId, actor);
      if (!reservation && this.occupancy(roomId) >= Number(room.capacity)) fail('ROOM_FULL', 'В комнате нет свободных мест', 409);
      if (actor) {
        this.seatPlayer(actor, roomId, this.publicPlayer(actor).displayName);
        this.run("UPDATE invitations SET state='accepted',accepted_at=? WHERE room_id=? AND invitee_id=? AND state='pending'",
          this.now(), roomId, actor);
        return { roomId, expiresAt: session.expiresAt };
      }
      const name = displayNameField(displayName);
      const playerId = randomUUID();
      const handle = `guest-${playerId}`;
      const now = this.now();
      const expiresAt = now + GUEST_SESSION_TTL;
      this.run('INSERT INTO players VALUES (?,?,?,?,?,0,?)', playerId, handle, name, `${handle}@guest.invalid`, '', now);
      this.run('INSERT INTO room_guests VALUES (?,?)', playerId, roomId);
      this.seatPlayer(playerId, roomId, name);
      // Keep the issued browser token so a lost response can be retried without creating a second seat.
      this.run('UPDATE web_sessions SET player_id=?,expires_at=? WHERE session_hash=?', playerId, expiresAt, session.sessionHash);
      return { roomId, expiresAt };
    }).immediate();
  }
  startRoom(actor: string, roomId: string, input: Record<string, unknown>): Room {
    const row = this.host(actor, roomId);
    if (row.state === 'starting' || row.state === 'playing') return this.roomView(roomId);
    this.lobby(row); this.revision(row, input.expectedRevision);
    const game = this.games.get(String(row.game_id));
    if (!game || game.status !== 'available' || !game.runtime) fail('GAME_UNAVAILABLE', 'Игра временно недоступна. Попробуйте позже', 503);
    this.roomGameVersion(game, row);
    const participants = this.participants(roomId);
    if (participants.length < game.minPlayers || participants.length > game.maxPlayers || !participants.some(p => p.playerId)) fail('PLAYER_COUNT', 'Недостаточно участников для начала', 409);
    // Only the authenticated host can confirm their own seat with Start.
    const hostSeat = participants.find(p => p.playerId === actor);
    if (input.confirmHost === true && hostSeat) hostSeat.ready = true;
    if (participants.some(p => !p.ready)) fail('PLAYERS_NOT_READY', 'Не все игроки готовы', 409);
    if (this.occupancy(roomId) !== participants.length) fail('RESERVATIONS_PENDING', 'Дождитесь приглашённых игроков', 409);
    game.validateRoom?.(JSON.parse(String(row.settings_json)) as Record<string, unknown>, Number(row.capacity), participants);
    const round = game.separateRoundStorage && this.row('SELECT round_key FROM room_rounds WHERE room_id=?', roomId);
    const command: StartMatchCommand = { startCommandId: randomUUID(), roomId,
      ...(round ? { roundKey: String(round.round_key) } : {}),
      ...(['forpost', 'tyaga'].includes(game.gameId) ? { hostPlayerId: actor } : {}),
      rulesVersion: String(row.rules_version), contentVersion: String(row.content_version), participants, settings: JSON.parse(String(row.settings_json)) };
    if (input.confirmHost === true) this.run('UPDATE room_members SET ready=1 WHERE room_id=? AND player_id=?', roomId, actor);
    // Only a definitive, terminal pre-create rejection permits a fresh command.
    // Unknown outcomes retain their original command and frozen roster.
    this.run("DELETE FROM start_commands WHERE room_id=? AND completed_at IS NOT NULL AND last_error='game_busy'", roomId);
    this.run("UPDATE rooms SET state='starting',revision=revision+1 WHERE room_id=?", roomId);
    this.run('INSERT INTO start_commands (start_command_id,room_id,payload_json,attempts,next_attempt_at,completed_at,last_error) VALUES (?,?,?,0,?,NULL,NULL)', command.startCommandId, roomId, JSON.stringify(command), this.now());
    this.revokeRoomInvites(roomId);
    return this.roomView(roomId);
  }
  // Cancellation commits before any network call. Keep retrying unavailable
  // workers after a restart without holding up other rooms or restoring access.
  async flushStops(): Promise<void> {
    await this.runtimeBatch(this.rows(`SELECT s.*,r.game_id,r.match_id FROM room_stops s
      JOIN rooms r USING(room_id) WHERE s.retry_at<=? ORDER BY s.retry_at LIMIT 32`, this.now()), async row => {
      const roomId = String(row.room_id);
      const game = this.games.get(String(row.game_id));
      this.run('UPDATE room_stops SET retry_at=? WHERE room_id=?', this.now()+5000, roomId);
      if (!game?.runtime) return;
      try {
        if (game.runtime.stopRoom)
          await this.runtimeCall(game.runtime.stopRoom(roomId, String(row.start_id), row.match_id ? String(row.match_id) : null));
        this.run('DELETE FROM room_stops WHERE room_id=? AND start_id=? AND retry_at>0', roomId, String(row.start_id));
      } catch (error) { this.reportRuntimeFailure('RUNTIME_STOP_FAILED', error, row); }
    });
  }

  async reconcile(): Promise<void> {
    if (this.ticking || this.reconciliationStopping || !this.db.open) return;
    this.ticking = true;
    let complete!: () => void;
    this.reconciliationFinished = new Promise<void>(resolve => { complete = resolve; });
    try {
      this.expireRooms();
      this.db.transaction(() => {
        this.expire();
        this.run('DELETE FROM room_connections WHERE seen_at<=?', this.now() - 600_000);
      }).immediate();
      await this.flushStops();
      await this.runtimeBatch(this.rows("SELECT s.*,r.game_id,r.host_player_id FROM start_commands s JOIN rooms r ON r.room_id=s.room_id WHERE completed_at IS NULL AND next_attempt_at<=? AND r.state='starting' ORDER BY s.rowid LIMIT 20", this.now()), async row => {
        const runtime = this.games.get(String(row.game_id))?.runtime;
        if (!runtime) return;
        if (this.roomRow(String(row.room_id)).state !== 'starting') return;
        // Record the attempt before invoking the runtime. A process failure or
        // timeout must leave durable evidence of a possibly accepted command.
        this.run("UPDATE start_commands SET attempts=attempts+1,last_error='runtime_unconfirmed' WHERE start_command_id=? AND completed_at IS NULL", String(row.start_command_id));
        try {
          const creation = runtime.createMatch(JSON.parse(String(row.payload_json)) as StartMatchCommand, { hostPlayerId: String(row.host_player_id) });
          // Also observe late success after the caller times out.
          void creation.then(({ matchId }) => {
            if (!this.db.open || this.roomRow(String(row.room_id)).state !== 'cancelled') return;
            this.run("UPDATE rooms SET match_id=? WHERE room_id=? AND match_id IS NULL", matchId, String(row.room_id));
            this.run('INSERT OR REPLACE INTO room_stops VALUES (?,?,0)', String(row.room_id), String(row.start_command_id));
          }).catch(() => {});
          const result = await this.runtimeCall(creation);
          if (!result.matchId) throw new Error('Missing match identity');
          this.db.transaction(() => {
            this.run('UPDATE start_commands SET completed_at=?,last_error=NULL WHERE start_command_id=? AND completed_at IS NULL', this.now(), String(row.start_command_id));
            this.run("UPDATE rooms SET state='playing',match_id=?,revision=revision+1 WHERE room_id=? AND state='starting'", result.matchId, String(row.room_id));
          }).immediate();
          this.runtimeFailures.delete(this.runtimeFailureKey('RUNTIME_START_FAILED', row));
        } catch (error) {
          // GAME_BUSY is reserved for admission rejected before any match is
          // created. A later rejection cannot resolve an earlier unknown call.
          if (error instanceof SessionError && error.code === 'GAME_BUSY' && error.statusCode === 503 && Number(row.attempts) === 0 && row.last_error === null) {
            this.db.transaction(() => {
              this.run("UPDATE start_commands SET completed_at=?,last_error='game_busy' WHERE start_command_id=? AND completed_at IS NULL", this.now(), String(row.start_command_id));
              this.run("UPDATE rooms SET state='lobby',revision=revision+1 WHERE room_id=? AND state='starting' AND match_id IS NULL", String(row.room_id));
            }).immediate();
            return;
          }
          this.reportRuntimeFailure('RUNTIME_START_FAILED', error, row);
          // An unknown result never reopens the frozen roster; retry the same command.
          const waiting = error && typeof error === 'object' && 'startWaiting' in error ? parseStartWaiting(error.startWaiting) : null;
          const retryAt = this.now() + Math.min(30_000, 1000 * (Number(row.attempts) + 1));
          this.run('UPDATE start_commands SET next_attempt_at=?,last_error=? WHERE start_command_id=? AND completed_at IS NULL', retryAt,
            waiting ? JSON.stringify({ ...waiting, retryAt }) : 'runtime_unconfirmed', String(row.start_command_id));
        }
      });
      await this.runtimeBatch(this.rows("SELECT room_id,game_id,match_id FROM rooms WHERE state='playing'"), async row => {
        const runtime = this.games.get(String(row.game_id))?.runtime;
        if (!runtime?.status) return;
        try {
          const status = await this.runtimeCall(runtime.status(String(row.match_id)));
          const id = String(row.room_id);
          const current = this.roomRow(id);
          if (current.state !== 'playing' || current.match_id !== row.match_id) return;
          if (status.humanConnected && !status.finished) this.renew(id);
          if (status.finished) this.db.transaction(() => {
            // A result does not restart the absence clock or release the roster.
            const outcomeJson = JSON.stringify(status.outcome ?? null);
            if (runtime.acknowledgeResult) {
              const resultId = status.outcome && typeof status.outcome === 'object' && 'resultId' in status.outcome ? status.outcome.resultId : null;
              if (typeof resultId !== 'string' || !resultId || resultId.length > 200) throw new Error('Invalid runtime result identity');
              const prior = this.row('SELECT result_id,outcome_json FROM runtime_result_receipts WHERE game_id=? AND match_id=?', String(row.game_id), String(row.match_id));
              if (prior && (prior.result_id !== resultId || prior.outcome_json !== outcomeJson)) throw new Error('Conflicting runtime result');
              this.run('INSERT OR IGNORE INTO runtime_result_receipts VALUES (?,?,?,?,?,NULL)', String(row.game_id), String(row.match_id), resultId, outcomeJson, this.now());
            }
            this.run("UPDATE rooms SET state='finished',outcome_json=?,revision=revision+1 WHERE room_id=? AND state='playing'", outcomeJson, String(row.room_id));
          }).immediate();
          this.runtimeFailures.delete(this.runtimeFailureKey('RUNTIME_STATUS_FAILED', row));
        } catch (error) {
          // Keep durable membership; report the fault without publishing game data.
          this.reportRuntimeFailure('RUNTIME_STATUS_FAILED', error, row);
        }
      });
      await this.runtimeBatch(this.rows('SELECT game_id,match_id,result_id FROM runtime_result_receipts WHERE acknowledged_at IS NULL LIMIT 20'), async row => {
        const runtime = this.games.get(String(row.game_id))?.runtime;
        if (!runtime?.acknowledgeResult) return;
        try {
          await this.runtimeCall(runtime.acknowledgeResult(String(row.match_id), String(row.result_id)));
          this.run('UPDATE runtime_result_receipts SET acknowledged_at=? WHERE game_id=? AND match_id=? AND result_id=?', this.now(), String(row.game_id), String(row.match_id), String(row.result_id));
        } catch { /* Retry a lost result acknowledgement without changing the accepted result. */ }
      });
      // Refresh signed admissions independently of game input; revoked or expired
      // website sessions disappear from this list within the 60-second window.
      if (this.now() - this.lastAdmissionSync >= 20_000) {
        const sessionIds = this.rows('SELECT session_hash FROM web_sessions WHERE player_id IS NOT NULL AND expires_at>? AND last_seen_at>?', this.now(), this.now() - 7 * DAY).map(row => String(row.session_hash));
        await Promise.allSettled([...this.games.values()].flatMap(game => game.runtime?.syncAdmissions ? [this.runtimeCall(game.runtime.syncAdmissions(sessionIds))] : []));
        this.lastAdmissionSync = this.now();
      }
    } finally { this.ticking = false; complete(); this.reconciliationFinished = null; }
  }
  private matchRuntime(actor: string, roomId: string): { runtime: NonNullable<GameRegistration['runtime']>; matchId: string } {
    this.member(actor, roomId); const room = this.roomRow(roomId);
    if (room.archived || !['playing', 'finished'].includes(String(room.state)) || !room.match_id) fail('MATCH_NOT_STARTED', 'Партия ещё не началась', 409);
    const runtime = this.games.get(String(room.game_id))?.runtime;
    if (!runtime) fail('GAME_UNAVAILABLE', 'Игра временно недоступна. Попробуйте позже', 503);
    return { runtime, matchId: String(room.match_id) };
  }
  private checkMatch(actor: string, roomId: string, matchId: string): void {
    if (this.matchRuntime(actor, roomId).matchId !== matchId) fail('LIVE_SCOPE_MISMATCH', 'Матч изменился', 409);
  }
  async matchView(actor: string, roomId: string): Promise<unknown> {
    const { runtime, matchId } = this.matchRuntime(actor, roomId);
    const view = await this.runtimeCall(runtime.viewForPlayer(matchId, actor));
    this.checkMatch(actor, roomId, matchId);
    return view;
  }
  async realtimeTicket(actor: string, roomId: string, session: { sessionHash: string; expiresAt: number; origin?: string }): Promise<unknown> {
    const { runtime, matchId } = this.matchRuntime(actor, roomId);
    if (!runtime.issueRealtimeTicket) fail('GAME_UNAVAILABLE', 'Подключение недоступно', 409);
    const ticket = await this.runtimeCall(runtime.issueRealtimeTicket(matchId, actor, session));
    this.checkMatch(actor, roomId, matchId);
    return ticket;
  }
  /** One ballot per occupied human seat. Never accept a stale vote for a later match. */
  voteRematch(actor: string, roomId: string, matchId: unknown): Room {
    return this.db.transaction(() => {
      this.member(actor, roomId);
      const room = this.roomView(roomId);
      if (room.archived || room.state !== 'finished' || !room.matchId || room.matchId !== matchId)
        fail('MATCH_NOT_FINISHED', 'Матч изменился. Обновите комнату', 409);
      if (!room.rematchSeats) fail('ACTION_UNAVAILABLE', 'Создайте новую комнату', 409);
      const humans = room.members.filter(m => m.controller.kind === 'human');
      const seat = humans.find(m => m.playerId === actor);
      if (!seat) fail('FORBIDDEN', 'Нет доступа к комнате', 403);
      this.run('INSERT OR IGNORE INTO room_rematch_votes VALUES (?,?,?)', roomId, room.matchId, seat.seatIndex);
      if (!humans.every(m => m === seat || room.rematchSeats!.includes(m.seatIndex))) return this.roomView(roomId);
      // The final confirmation reuses all version, roster and runtime checks in the host path.
      const lobby = this.reopen(room.hostPlayerId, roomId, room.revision, true);
      this.run('UPDATE room_members SET ready=1 WHERE room_id=?', roomId);
      this.startRoom(room.hostPlayerId, roomId, { expectedRevision: lobby.revision });
      this.run('UPDATE start_commands SET next_attempt_at=? WHERE room_id=? AND completed_at IS NULL', this.now() + 3000, roomId);
      return this.roomView(roomId);
    }).immediate();
  }

  /** Preserve the closed match in its runtime; reuse this room and its agreed roster. */
  rematch(actor: string, roomId: string, input: Record<string, unknown>): Room {
    return this.reopen(actor, roomId, input.expectedRevision, false);
  }
  private reopen(actor: string, roomId: string, revision: unknown, unanimous: boolean): Room {
    const row = this.host(actor, roomId);
    this.revision(row, revision);
    if (row.archived) fail('ROOM_CLOSED', 'Комната закрыта', 409);
    if (row.state !== 'finished') fail('MATCH_NOT_FINISHED', 'Дождитесь завершения матча', 409);
    this.checkRoomLimit(actor);
    const game = this.games.get(String(row.game_id));
    if (!game?.runtime || !(game.supportsRoomRematch || (unanimous && game.separateRoundStorage))) fail('ACTION_UNAVAILABLE', 'Создайте новую комнату', 409);
    this.roomGameVersion(game, row);
    if (row.game_id === 'tidebreak') {
      const settings = JSON.parse(String(row.settings_json));
      delete settings.votes;
      this.run('UPDATE rooms SET settings_json=? WHERE room_id=?', JSON.stringify(settings), roomId);
    }
    // Never rewrite historical matches. The runtime keeps the public roomId in
    // its state and uses this key solely for deduplication of new starts.
    if (game.separateRoundStorage) this.run('INSERT OR REPLACE INTO room_rounds VALUES (?,?)', roomId, randomUUID());
    this.run('DELETE FROM room_rematch_votes WHERE room_id=?', roomId);
    // A new match in the same room must not inherit the previous result's hidden-list marker.
    this.run('DELETE FROM room_list_hidden WHERE room_id=?', roomId);
    this.run('DELETE FROM start_commands WHERE room_id=? AND completed_at IS NOT NULL', roomId);
    this.renew(roomId);
    this.run("UPDATE rooms SET state='lobby',match_id=NULL,outcome_json=NULL,revision=revision+1 WHERE room_id=?", roomId);
    this.run('UPDATE room_members SET ready=CASE WHEN player_id IS NULL THEN 1 ELSE 0 END WHERE room_id=?', roomId);
    return this.roomView(roomId);
  }
  /** Fresh authorization from one indexed query. The gateway checks again after
   * asynchronous views/actions; compiled statements do not cache their results. */
  realtimeAccess(token: string | undefined, roomId: string, touch = false): {
    runtime: RealtimeGameRuntime; playerId: string; matchId: string;
    gameId: string; rulesVersion: string; contentVersion: string;
  } {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) fail('UNAUTHENTICATED', 'Войдите в аккаунт', 401);
    if (touch) this.expireRooms();
    const sessionHash = digest(token), now = this.now();
    const row = this.row(`
      SELECT s.player_id,s.expires_at,s.last_seen_at,m.participant_id,
        r.room_id,r.state,r.match_id,r.game_id,r.rules_version,r.content_version,a.closed_at,d.expires_at AS room_expiry
      FROM web_sessions s
      LEFT JOIN room_members m ON m.room_id=? AND m.player_id=s.player_id
      LEFT JOIN rooms r ON r.room_id=m.room_id
      LEFT JOIN room_archives a ON a.room_id=m.room_id
      LEFT JOIN room_deadlines d ON d.room_id=m.room_id
      WHERE s.session_hash=?
    `, roomId, sessionHash);
    if (!row?.player_id || Number(row.expires_at) <= now || Number(row.last_seen_at) + 7 * DAY <= now) fail('UNAUTHENTICATED', 'Войдите в аккаунт', 401);
    if (touch) this.run('UPDATE web_sessions SET last_seen_at=? WHERE session_hash=?', now, sessionHash);
    if (!row.participant_id) fail('FORBIDDEN', 'Нет доступа к комнате', 403);
    if (!row.room_id) fail('NOT_FOUND', 'Комната не найдена', 404);
    // Rematch ends the previous live scope even though its roster is retained.
    if (row.closed_at !== null || (row.room_expiry !== null && Number(row.room_expiry)<=now) || !['playing', 'finished'].includes(String(row.state)) || !row.match_id) fail('LIVE_SCOPE_MISMATCH', 'Откройте текущую партию', 409);
    const runtime = this.games.get(String(row.game_id))?.runtime;
    if (!runtime) fail('GAME_UNAVAILABLE', 'Игра временно недоступна. Попробуйте позже', 503);
    if (touch) this.renew(roomId);
    if (!isRealtimeRuntime(runtime)) fail('LIVE_UNAVAILABLE', 'Соединение игры пока недоступно', 409);
    return { runtime, playerId: String(row.player_id), matchId: String(row.match_id), gameId: String(row.game_id),
      rulesVersion: String(row.rules_version), contentVersion: String(row.content_version) };
  }
  async matchAction(actor: string, roomId: string, input: Record<string, unknown>): Promise<unknown> {
    const { runtime, matchId } = this.matchRuntime(actor, roomId);
    const actionId = textField(input.actionId, 'actionId', 8, 100);
    const expectedRevision = intField(input.expectedRevision, 'expectedRevision', 0, Number.MAX_SAFE_INTEGER);
    const result = await this.runtimeCall(runtime.applyAction(matchId, actor, { actionId, expectedRevision, payload: input.payload }));
    await this.reconcile();
    this.checkMatch(actor, roomId, matchId);
    return result;
  }
}
