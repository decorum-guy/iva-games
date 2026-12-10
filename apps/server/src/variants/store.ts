import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { StoredReceipt, VariantId, VariantRoom } from './types';
import { VariantError } from './types';

const APPLICATION_ID = 0x56415231;
export class VariantStore {
  private readonly db: Database.Database;
  constructor(path: string, readonly game: VariantId) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new Database(path);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.pragma('busy_timeout = 5000');
    const app = this.db.pragma('application_id', { simple: true }) as number;
    const version = this.db.pragma('user_version', { simple: true }) as number;
    const occupied = this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get();
    if ((app === 0 && occupied) || (app !== 0 && app !== APPLICATION_ID) || (version !== 0 && version !== 1)) {
      this.db.close(); throw new VariantError('protocolMismatch', 503);
    }
    this.db.exec(`CREATE TABLE IF NOT EXISTS metadata(game TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS rooms(id TEXT PRIMARY KEY, white_hash TEXT NOT NULL UNIQUE,
        black_hash TEXT UNIQUE, status TEXT NOT NULL, expires_at INTEGER NOT NULL, data TEXT NOT NULL);
      CREATE INDEX IF NOT EXISTS rooms_expiry ON rooms(expires_at);
      CREATE TABLE IF NOT EXISTS receipts(room_id TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
        command_id TEXT NOT NULL, token_hash TEXT NOT NULL, payload TEXT NOT NULL, revision INTEGER NOT NULL,
        PRIMARY KEY(room_id,command_id));
      PRAGMA application_id=${APPLICATION_ID}; PRAGMA user_version=1;`);
    const metadata = this.db.prepare('SELECT game FROM metadata').get() as { game: string } | undefined;
    if (metadata && metadata.game !== game) { this.db.close(); throw new VariantError('protocolMismatch', 503); }
    if (!metadata) this.db.prepare('INSERT INTO metadata VALUES (?)').run(game);
  }
  transaction<T>(fn: () => T): T { return this.db.transaction(fn).immediate(); }
  health() { this.db.prepare('SELECT 1').get(); }
  close() { this.db.close(); }
  load(id: string): VariantRoom | null {
    const row = this.db.prepare('SELECT data FROM rooms WHERE id=?').get(id) as { data: string } | undefined;
    if (!row) return null;
    const room = JSON.parse(row.data) as VariantRoom;
    if (room.version !== 1 || room.game !== this.game) throw new VariantError('protocolMismatch', 409);
    return room;
  }
  byToken(hash: string): VariantRoom | null {
    const row = this.db.prepare('SELECT id FROM rooms WHERE white_hash=? OR black_hash=?').get(hash, hash) as { id: string } | undefined;
    return row ? this.load(row.id) : null;
  }
  activeCount(now: number): number {
    return (this.db.prepare("SELECT count(*) n FROM rooms WHERE status!='finished' AND expires_at>?").get(now) as { n: number }).n;
  }
  save(room: VariantRoom) {
    this.db.prepare(`INSERT INTO rooms VALUES (?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
      black_hash=excluded.black_hash,status=excluded.status,expires_at=excluded.expires_at,data=excluded.data`)
      .run(room.id, room.players.white.tokenHash, room.players.black?.tokenHash ?? null, room.status, room.expiresAt, JSON.stringify(room));
  }
  receipt(room: string, command: string): StoredReceipt | null {
    const row = this.db.prepare('SELECT token_hash,payload,revision FROM receipts WHERE room_id=? AND command_id=?').get(room, command) as
      { token_hash: string; payload: string; revision: number } | undefined;
    return row ? { tokenHash: row.token_hash, payload: row.payload, revision: row.revision } : null;
  }
  saveReceipt(room: string, command: string, receipt: StoredReceipt) {
    this.db.prepare('INSERT INTO receipts VALUES (?,?,?,?,?)').run(room, command, receipt.tokenHash, receipt.payload, receipt.revision);
  }
  prune(now: number) { this.db.prepare('DELETE FROM rooms WHERE expires_at<?').run(now); }
}
