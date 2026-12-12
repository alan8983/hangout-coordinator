import Database from 'better-sqlite3-multiple-ciphers';
import { config } from './config.ts';

// ponytail: single-file SQLite, one process. Move to Postgres when running more than one instance.
// ponytail: no migrations; schema changes before real data = delete the DB file.
// Encrypted at rest (SQLCipher format): a leaked DB file or backup is useless without DB_KEY.
if (!/^[0-9a-f]{64}$/.test(config.dbKey)) throw new Error('DB_KEY must be 64 hex chars (openssl rand -hex 32)');
export const db = new Database(config.dbPath);
db.pragma("cipher='sqlcipher'");
db.pragma(`key="x'${config.dbKey}'"`); // raw 256-bit key; a wrong key fails on the first read below

// Privacy by schema: no calendar content anywhere. Free time is computed, never stored as such:
// weekly template (open cells) minus busy marks, only up to users.checked_through.
// busy / very_free hold coarse {date, slot} only and past days are deleted.
// memberships / proposal_members are internal and never serialized whole to any client.
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  display_name TEXT NOT NULL,
  email TEXT,
  api_key_hash TEXT UNIQUE,
  checked_through TEXT,
  last_polled_at TEXT,
  interests_set INTEGER NOT NULL DEFAULT 0,
  browser_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS circles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  invite_token TEXT NOT NULL UNIQUE,
  matching_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS memberships (
  circle_id TEXT NOT NULL REFERENCES circles(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (circle_id, user_id)
);
CREATE TABLE IF NOT EXISTS anchors (
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('home','work','other')),
  label TEXT NOT NULL,
  PRIMARY KEY (user_id, kind)
);
DROP TABLE IF EXISTS availability;
CREATE TABLE IF NOT EXISTS templates (
  user_id TEXT NOT NULL REFERENCES users(id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  slot TEXT NOT NULL,
  PRIMARY KEY (user_id, weekday, slot)
);
CREATE TABLE IF NOT EXISTS busy (
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  PRIMARY KEY (user_id, date, slot)
);
CREATE TABLE IF NOT EXISTS very_free (
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  PRIMARY KEY (user_id, date, slot)
);
CREATE TABLE IF NOT EXISTS interests (
  user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('like','no')),
  PRIMARY KEY (user_id, category)
);
CREATE TABLE IF NOT EXISTS tags (
  user_id TEXT NOT NULL REFERENCES users(id),
  tag TEXT NOT NULL,
  PRIMARY KEY (user_id, tag)
);
CREATE TABLE IF NOT EXISTS wishes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  circle_id TEXT REFERENCES circles(id),
  text TEXT NOT NULL,
  place TEXT,
  category TEXT NOT NULL DEFAULT '其他',
  tags TEXT NOT NULL DEFAULT '[]',
  min_people INTEGER NOT NULL,
  max_people INTEGER NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('active','passive')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  wish_id TEXT REFERENCES wishes(id),
  activity TEXT NOT NULL,
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  place TEXT,
  min_people INTEGER NOT NULL,
  max_people INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','cooling','confirmed','expired','cancelled')),
  deadline_at TEXT NOT NULL,
  cooling_until TEXT,
  round INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS proposal_members (
  proposal_id TEXT NOT NULL REFERENCES proposals(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  is_seed INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (state IN ('invited','accepted','withdrawn','cut')),
  hidden INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  pushed_at TEXT,
  reply_until TEXT,
  round INTEGER NOT NULL DEFAULT 0,
  responded_at TEXT,
  PRIMARY KEY (proposal_id, user_id)
);
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  proposal_id TEXT REFERENCES proposals(id),
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_user_time ON events (user_id, created_at);
CREATE INDEX IF NOT EXISTS pm_user ON proposal_members (user_id);
CREATE INDEX IF NOT EXISTS proposals_status ON proposals (status);
`);

// ponytail: add-column-if-missing instead of migrations; enough for the one Alpha DB.
for (const [table, col, def] of [
  ['users', 'checked_through', 'TEXT'], ['users', 'last_polled_at', 'TEXT'], ['users', 'interests_set', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'browser_hash', 'TEXT'],
  ['circles', 'matching_at', 'TEXT'], ['proposal_members', 'reply_until', 'TEXT'],
  ['proposals', 'round', 'INTEGER NOT NULL DEFAULT 0'], ['proposal_members', 'round', 'INTEGER NOT NULL DEFAULT 0'],
  ['wishes', 'category', "TEXT NOT NULL DEFAULT '其他'"], ['wishes', 'tags', "TEXT NOT NULL DEFAULT '[]'"],
]) {
  const cols = (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
db.exec(`UPDATE proposal_members SET reply_until = (SELECT deadline_at FROM proposals p WHERE p.id = proposal_id) WHERE reply_until IS NULL`);
