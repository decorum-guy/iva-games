import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import Database from 'better-sqlite3';
import { readArtifact } from './artifacts.js';
import { readClientContent } from './client-content.js';

const [path, flag] = process.argv.slice(2);
if (!path || flag && flag !== '--allow-empty-store') throw new Error('Invalid Tyaga store check');
if (!existsSync(path)) {
  if (flag !== '--allow-empty-store' || existsSync(dirname(path))) throw new Error('Tyaga store is missing');
  console.log(JSON.stringify({ ok: true, matches: 0 }));
} else {
  const scratch = mkdtempSync(join(tmpdir(), 'iva-tyaga-check-'));
  const snapshot = join(scratch, 'realtime.sqlite');
  try {
    copyFileSync(path, snapshot);
    if (existsSync(path + '-wal')) copyFileSync(path + '-wal', snapshot + '-wal');
    const db = new Database(snapshot, { readonly: true, fileMustExist: true });
    try {
      if (db.pragma('quick_check', { simple: true }) !== 'ok') throw new Error('Tyaga store is invalid');
      const rows = db.prepare('SELECT DISTINCT manifest FROM rt_matches').all() as { manifest: string }[];
      const artifacts = new Set<string>();
      const clients = new Set<string>();
      for (const row of rows) {
        const manifest = JSON.parse(row.manifest);
        const artifact = typeof manifest.runtimeArtifactId === 'string' && manifest.runtimeArtifactId.match(/:([a-f0-9]{64})$/)?.[1];
        if (!artifact || manifest.gameId !== 'tyaga') throw new Error('Invalid Tyaga world manifest');
        if (!artifacts.has(artifact)) readArtifact(join(dirname(path), 'runtime-artifacts'), artifact);
        artifacts.add(artifact);
        if (!manifest.clientContentHash && !manifest.clientRoute) continue;
        if (!clients.has(manifest.clientContentHash)) {
          const content = readClientContent(join(dirname(path), 'client-artifacts'), manifest.clientContentHash);
          if (content.route !== manifest.clientRoute || content.manifest.gameId !== 'tyaga' ||
              content.manifest.rulesVersion !== manifest.rulesVersion || content.manifest.contentVersion !== manifest.contentVersion) {
            throw new Error('Tyaga client archive does not match the saved world');
          }
        }
        clients.add(manifest.clientContentHash);
      }
      console.log(JSON.stringify({ ok: true, versions: rows.length, artifacts: artifacts.size, clients: clients.size }));
    } finally { db.close(); }
  } finally { rmSync(scratch, { recursive: true, force: true }); }
}
