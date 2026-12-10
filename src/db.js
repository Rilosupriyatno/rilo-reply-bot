import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

let db;

export function getDb(dbPath = config.dbPath) {
  if (db) return db;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS examples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,          -- whatsapp | threads_comment | threads_dm | manual | edited
      contact TEXT,                  -- nama lawan bicara (sudah disamarkan bila perlu)
      incoming TEXT NOT NULL,        -- pesan orang lain
      reply TEXT NOT NULL,           -- balasan Rilo
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS drafts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      platform TEXT NOT NULL,        -- threads_comment | threads_dm | whatsapp
      target_id TEXT,                -- id yang dibalas (mis. id balasan Threads)
      author TEXT,                   -- username / nama pengirim
      incoming TEXT NOT NULL,
      context TEXT,                  -- konteks tambahan (post asal, riwayat chat)
      draft TEXT NOT NULL,
      final_text TEXT,
      status TEXT NOT NULL DEFAULT 'pending', -- pending | sent | skipped | failed
      error TEXT,
      created_at TEXT DEFAULT (datetime('now')),
      decided_at TEXT
    );
    CREATE UNIQUE INDEX IF NOT EXISTS drafts_target ON drafts(platform, target_id) WHERE target_id IS NOT NULL;
  `);
  return db;
}

export function addExamples(rows) {
  const d = getDb();
  const stmt = d.prepare('INSERT INTO examples (source, contact, incoming, reply) VALUES (?, ?, ?, ?)');
  d.exec('BEGIN');
  try {
    for (const r of rows) stmt.run(r.source, r.contact ?? null, r.incoming, r.reply);
    d.exec('COMMIT');
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
  return rows.length;
}

export function allExamples() {
  return getDb().prepare('SELECT id, source, contact, incoming, reply FROM examples').all();
}

export function createDraft(d) {
  const res = getDb()
    .prepare(`INSERT OR IGNORE INTO drafts (platform, target_id, author, incoming, context, draft)
              VALUES (?, ?, ?, ?, ?, ?)`)
    .run(d.platform, d.targetId ?? null, d.author ?? null, d.incoming, d.context ?? null, d.draft);
  return res.changes ? Number(res.lastInsertRowid) : null;
}

export function draftExists(platform, targetId) {
  return !!getDb().prepare('SELECT 1 FROM drafts WHERE platform = ? AND target_id = ?').get(platform, targetId);
}

export function getDraft(id) {
  return getDb().prepare('SELECT * FROM drafts WHERE id = ?').get(id);
}

export function updateDraft(id, fields) {
  const keys = Object.keys(fields);
  const sets = keys.map((k) => `${k} = ?`).join(', ');
  getDb().prepare(`UPDATE drafts SET ${sets} WHERE id = ?`).run(...keys.map((k) => fields[k]), id);
}
