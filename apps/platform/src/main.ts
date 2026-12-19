import { revelRuntime } from '@iva-games/revel/runtime';
import { helionRuntime } from '@iva-games/helion/runtime';
import { atelierRooms } from '@iva-games/atelier/rooms';
import { BubbleRuntime } from '@iva-games/bubble-loot/runtime';
import { fairway } from '@iva-games/blind-fairway/runtime';
import { valet } from '@iva-games/valet/runtime';
import { CrownsRuntime } from '@iva-games/walking-crowns/runtime';
import { monsterView } from '@iva-games/monster-view/runtime';
import { VeinRuntime } from '@iva-games/gold-vein/runtime';
import { TidebreakRuntime } from '@iva-games/tidebreak/runtime';
import { partyGames } from '@iva-games/party/runtime';
import { createKnockRegistration } from '@iva-games/knock-first/runtime';
import { createTestBenchRegistration } from '@iva-games/test-bench/runtime';
import { createDistrictRegistration } from '@iva-games/district/runtime';
import { createShiftRegistration } from '@iva-games/shift/runtime';
import { createHotelRegistration } from '@iva-games/grand-hotel/runtime';
import { dirname, join } from 'node:path';
import type { GameRegistration } from '@iva-games/session-kit';
import { createPlatformLabRegistration } from '@iva-games/session-kit/lab';
import { createServerDiagnostics } from '@iva-games/session-kit/http';
import { createForpostRegistration, forpostUnavailable } from './realtime-adapter.js';
import { createTelegramTransport } from '@iva-games/telegram-transport';
import { bridgeOptionsFromEnvironment, createRealtimeRegistration } from '@iva-games/tyaga-realtime-server/adapter';
import { BOT_VERSION, CONTENT_VERSION, RULES_VERSION, normalizeTyagaSettings } from '@iva-games/tyaga/shared';
import { loadPlatformConfig } from './config.js';
import { createPlatformHttpServer } from './http.js';
import { PlatformService } from './service.js';
import { TelegramAuth } from './telegram/auth.js';
import { TelegramService } from './telegram/index.js';

process.umask(0o077);
const config = loadPlatformConfig();
const diagnostics = createServerDiagnostics('platform');
const atelier = atelierRooms(config.runtimeDatabasePath);
const salvage = new BubbleRuntime(config.runtimeDatabasePath);
const duel = fairway(config.runtimeDatabasePath);
const parking = valet(config.runtimeDatabasePath);
const crowns = new CrownsRuntime(config.runtimeDatabasePath);
const resort = monsterView(config.runtimeDatabasePath);
const party = partyGames(config.runtimeDatabasePath);
const lab = createPlatformLabRegistration({ databasePath: config.runtimeDatabasePath });
// New rooms follow this deployed release; stored rooms retain their own version.
const district = createDistrictRegistration({ databasePath: config.runtimeDatabasePath, territorialDefault: true });
const tyagaBridge = bridgeOptionsFromEnvironment(process.env, config.allowedOrigins);
const tyagaUnavailable: GameRegistration = { gameId: 'tyaga', collectionId: 'other', title: 'Тяга',
  minPlayers: 2, maxPlayers: 6, supportsBots: true, rulesVersion: RULES_VERSION, contentVersion: CONTENT_VERSION, status: 'unavailable' };
const tyaga = tyagaBridge ? createRealtimeRegistration({ ...tyagaBridge, gameId: 'tyaga', title: 'Тяга',
  rulesVersion: RULES_VERSION, contentVersion: CONTENT_VERSION, botVersion: BOT_VERSION,
  route: '/play/tyaga/', normalizeSettings: normalizeTyagaSettings }) : tyagaUnavailable;
const realtime = config.realtime ? createForpostRegistration(config.realtime) : undefined;
const revel = revelRuntime(config.runtimeDatabasePath);
const helion = helionRuntime(config.runtimeDatabasePath);
const knock = createKnockRegistration({ databasePath: config.runtimeDatabasePath });
const vein = new VeinRuntime(config.runtimeDatabasePath);
const tidebreak = new TidebreakRuntime(config.runtimeDatabasePath);
const shift = createShiftRegistration({ databasePath: config.runtimeDatabasePath, diagnostics });
const testBench = createTestBenchRegistration({ databasePath: config.runtimeDatabasePath, workerUrl: new URL('./test-bench-worker.js', import.meta.url), diagnostics });
const hotel = createHotelRegistration({ databasePath: config.runtimeDatabasePath === ':memory:' ? ':memory:' : join(dirname(config.runtimeDatabasePath), 'grand-hotel.sqlite'), diagnostics });
// Keep the Practice Table runtime for stored matches and isolated development.
const practiceTable = config.production ? { ...lab, status: 'unavailable' as const, listed: false } : { ...lab, listed: true };
const platform = new PlatformService({ databasePath: config.databasePath, publicOrigin: config.publicOrigin, mail: config.mail, games: [...atelier.games, revel.registration(), helion.registration(), practiceTable, duel.registration, parking.registration, ...party.games, district, vein.registration(), tidebreak.registration(), shift, testBench, hotel, knock, realtime?.registration ?? forpostUnavailable(), tyaga, crowns.registration(), resort.registration, salvage.registration()], diagnostics });
await Promise.all([platform.ready, testBench.ready]);
const telegramTransport = config.telegram ? createTelegramTransport({
  botToken: config.telegram.botToken, proxyUrl: config.telegram.proxyUrl,
  portalOrigin: config.publicOrigin, timeoutMs: 10_000,
}) : undefined;
const telegram = config.telegram && telegramTransport ? new TelegramService({
  db: platform.db, publicOrigin: config.publicOrigin, botId: config.telegram.botId,
  botUsername: config.telegram.botUsername, webhookSecret: config.telegram.webhookSecret,
  proofEncryptionKey: config.telegram.proofEncryptionKey, transport: telegramTransport, sendTimeoutMs: 10_000,
}) : undefined;
if (telegram) platform.setInvitationDelivery(invitationId => telegram.enqueueInvitation(invitationId));
const authTransport = config.telegramAuth?.botToken ? createTelegramTransport({ botToken: config.telegramAuth.botToken,
  proxyUrl: config.telegramAuth.proxyUrl, portalOrigin: config.publicOrigin }) : undefined;
const telegramAuth = config.telegramAuth ? new TelegramAuth(platform, config.telegramAuth, Date.now, authTransport) : undefined;
const server = createPlatformHttpServer(platform, {
  diagnostics,
  publicOrigin: config.publicOrigin, allowedOrigins: config.allowedOrigins,
  trustedProxyIps: config.trustedProxyIps,
  allowedHosts: config.allowedHosts, secureCookies: config.publicOrigin.startsWith('https:'), serveDirectory: config.serveDirectory,
  telegramAuth, telegramAuthWebhookSecret: config.telegramAuth?.webhookSecret,
  telegram, telegramWebhookSecret: config.telegram?.webhookSecret,
});
let telegramWork: Promise<void> | undefined;
let reconciliationFailed = false, telegramFailed = false;
const runWorkers = (): void => {
  void platform.reconcile().then(() => { reconciliationFailed = false; }, error => {
    if (!reconciliationFailed) diagnostics.report('RECONCILIATION_FAILED', error);
    reconciliationFailed = true;
  });
  if (realtime) void realtime.refreshAdmissions((sessionHash, playerId) => platform.isRealtimeAdmissionValid(sessionHash, playerId))
    .catch(() => { console.error('Realtime admission refresh unavailable; expired admission will reconnect.'); });
  if (telegram && !telegramWork) {
    telegramWork = telegram.drain({ limit: 1 }).then(() => { telegramFailed = false; }, error => {
      if (!telegramFailed) diagnostics.report('TELEGRAM_OUTBOX_FAILED', error);
      telegramFailed = true;
    }).finally(() => { telegramWork = undefined; });
  }
};
const timer = setInterval(runWorkers, 1000);
timer.unref();
server.listen(config.port, config.host, () => {
  console.info(`Iva Games platform listening on ${config.host}:${config.port}`);
  if (config.mailMode === 'file') console.info('Development file mailbox active. No email is sent.');
  console.info(telegram ? 'Telegram outbox enabled with an explicit proxy.' : 'Telegram integration is not configured.');
  if (authTransport) console.info('Telegram login-code delivery enabled with an explicit proxy.');
  runWorkers();
});
let stopping = false;
const stop = (): void => {
  if (stopping) return;
  stopping = true; clearInterval(timer);
  platform.stopReconciliation();
  // Compose allows 60s. A failed drain exits nonzero before Docker's SIGKILL,
  // so deployment can reject it instead of describing a forced exit as clean.
  const deadline = setTimeout(() => {
    diagnostics.report('SHUTDOWN_TIMEOUT', new Error());
    process.exit(1);
  }, 30_000);
  void (async () => {
    await server.shutdown();
    // Accepted HTTP handlers can start adapter work while they drain. Only now
    // is the runtime-work set stable; a response timeout is not cancellation.
    await Promise.all([platform.settle(), telegramWork]);
    await testBench.close();
    parking.close();
    crowns.close();
    resort.close();
    salvage.close();
    revel.close();
    helion.close();
    atelier.close();
    authTransport?.close(); telegramTransport?.close(); platform.close(); lab.close(); duel.close(); party.close(); district.close(); shift.close(); vein.close(); tidebreak.close(); hotel.close(); knock.close();
  })().then(() => {
    clearTimeout(deadline); process.exit(0);
  }, error => {
    clearTimeout(deadline);
    diagnostics.report('SHUTDOWN_FAILED', error);
    process.exit(1);
  });
};
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
