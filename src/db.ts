import Database from 'better-sqlite3-multiple-ciphers';
import { config } from './config.ts';

// ponytail: single-file SQLite, one process. Move to Postgres when running more than one instance.
// ponytail: no migrations; add-column loop below, plus one guarded v2 -> v3 rebuild of tables that must still be empty.
// Encrypted at rest (SQLCipher format): a leaked DB file or backup is useless without DB_KEY.
if (!/^[0-9a-f]{64}$/.test(config.dbKey)) throw new Error('DB_KEY must be 64 hex chars (openssl rand -hex 32)');
export const db = new Database(config.dbPath);
db.pragma("cipher='sqlcipher'");
db.pragma(`key="x'${config.dbKey}'"`); // raw 256-bit key; a wrong key fails on the first read below
db.pragma('secure_delete = ON'); // deleted rows (messages, past busy marks) are overwritten, not just unlinked

export const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);

// v3 (SCOPE v3.1): circles became personal (owner_id), proposals hang off a wish instead of a circle.
// Rebuild those tables only if they hold nothing; real v2 data stops the server instead of being dropped.
if (cols('circles').length && !cols('circles').includes('owner_id')) {
  const old = ['events', 'proposal_members', 'proposals', 'wishes', 'memberships', 'circles'];
  const rows = old.filter((t) => cols(t).length).reduce((n, t) => n + (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, 0);
  if (rows) throw new Error('v2 circles/wishes/proposals data present; the v3 schema needs those tables empty');
  for (const t of old) db.exec(`DROP TABLE IF EXISTS ${t}`);
}

// Privacy by schema: no calendar content anywhere. Free time is computed, never stored as such:
// weekly template (open cells) minus busy marks, only up to users.checked_through.
// busy holds coarse {date, slot} only and past days are deleted.
// friends / circles / memberships / proposal_members are internal and never serialized whole to any client.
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
  browser_hash TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Both directions are stored: (a, b) and (b, a).
CREATE TABLE IF NOT EXISTS friends (
  user_id TEXT NOT NULL REFERENCES users(id),
  friend_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (user_id, friend_id)
);
-- A circle is the owner's own grouping of their friends. Only the owner sees its name and members.
CREATE TABLE IF NOT EXISTS circles (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  invite_token TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- Friends the owner put in the circle (the owner is not a member of their own circle).
CREATE TABLE IF NOT EXISTS memberships (
  circle_id TEXT NOT NULL REFERENCES circles(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (circle_id, user_id)
);
CREATE TABLE IF NOT EXISTS default_circles (
  user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  circle_id TEXT NOT NULL REFERENCES circles(id),
  PRIMARY KEY (user_id, category, circle_id)
);
CREATE TABLE IF NOT EXISTS anchors (
  user_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('home','work','other')),
  label TEXT NOT NULL,
  PRIMARY KEY (user_id, kind)
);
DROP TABLE IF EXISTS availability;
DROP TABLE IF EXISTS very_free; -- "很閒" belongs to 時 -> 事, not Alpha
DROP TABLE IF EXISTS interests;
DROP TABLE IF EXISTS tags;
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
-- text is the short title friends see. pooled_at restarts the expiry clock (renew, or back from a cancelled plan).
CREATE TABLE IF NOT EXISTS wishes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  place TEXT,
  category TEXT NOT NULL DEFAULT '其他',
  tags TEXT NOT NULL DEFAULT '[]',
  min_people INTEGER NOT NULL,
  max_people INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open','done','expired','removed')),
  pooled_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS wish_circles (
  wish_id TEXT NOT NULL REFERENCES wishes(id),
  circle_id TEXT NOT NULL REFERENCES circles(id),
  PRIMARY KEY (wish_id, circle_id)
);
-- Friends the owner asked by name, on top of (or instead of) circles.
CREATE TABLE IF NOT EXISTS wish_people (
  wish_id TEXT NOT NULL REFERENCES wishes(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (wish_id, user_id)
);
-- Text one friend's Agent sent to another's, sealed (seal.ts); a row without keys predates that and is plain text. Deleted after MESSAGE_DAYS and when the two unfriend.
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  from_id TEXT NOT NULL REFERENCES users(id),
  to_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at TEXT NOT NULL
);
-- One row per invite link: single use (deleted when used), gone after INVITE_DAYS. agent/agent_code: the inviter's
-- Agent product and their invite code for it, shown on the invite page.
CREATE TABLE IF NOT EXISTS invites (
  token TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id),
  circle_id TEXT REFERENCES circles(id),
  agent TEXT,
  agent_code TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_to ON messages (to_id, created_at);
CREATE TABLE IF NOT EXISTS plus_ones (
  wish_id TEXT NOT NULL REFERENCES wishes(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (wish_id, user_id)
);
CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  wish_id TEXT NOT NULL REFERENCES wishes(id),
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
  state TEXT NOT NULL CHECK (state IN ('invited','accepted','withdrawn','cut')),
  hidden INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  pushed_at TEXT,
  reply_until TEXT NOT NULL,
  round INTEGER NOT NULL DEFAULT 0,
  responded_at TEXT,
  PRIMARY KEY (proposal_id, user_id)
);
-- "Add each other as friends?" after a plan: a pair becomes friends once both said yes. A missing yes is never shown.
CREATE TABLE IF NOT EXISTS friend_yes (
  proposal_id TEXT NOT NULL REFERENCES proposals(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  other_id TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (proposal_id, user_id, other_id)
);
-- other_id / circle_id: the friend and the owner's own circle in join notices.
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  proposal_id TEXT REFERENCES proposals(id),
  wish_id TEXT REFERENCES wishes(id),
  other_id TEXT REFERENCES users(id),
  circle_id TEXT REFERENCES circles(id),
  kind TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS events_user_time ON events (user_id, created_at);
CREATE INDEX IF NOT EXISTS pm_user ON proposal_members (user_id);
CREATE INDEX IF NOT EXISTS proposals_status ON proposals (status);
CREATE INDEX IF NOT EXISTS memberships_user ON memberships (user_id);
CREATE INDEX IF NOT EXISTS proposals_wish ON proposals (wish_id);
`);

// ponytail: add-column-if-missing instead of migrations; enough for the one Alpha DB.
for (const [table, col, def] of [
  ['users', 'checked_through', 'TEXT'], ['users', 'last_polled_at', 'TEXT'], ['users', 'browser_hash', 'TEXT'],
  // What user_id accepts from friend_id: always, ask or never. NULL = not chosen yet, treated as ask.
  ['friends', 'allow_link', 'TEXT'], ['friends', 'allow_media', 'TEXT'], ['friends', 'allow_file', 'TEXT'],
  ['users', 'google_late', 'INTEGER NOT NULL DEFAULT 0'], // google_sub was added to an account that already existed (auth.ts addGoogle)
  ['users', 'agent', 'TEXT'], ['users', 'agent_code', 'TEXT'], // the user's Agent product and their invite code for it, put on their invite pages
  // wake webhook (wake.ts). The token has to be stored readable to be sent; it is protected by the database encryption.
  ['users', 'wake_url', 'TEXT'], ['users', 'wake_token', 'TEXT'], ['users', 'wake_headers', 'TEXT'], ['users', 'wake_secret', 'TEXT'],
  ['users', 'wake_fails', 'INTEGER NOT NULL DEFAULT 0'], ['users', 'wake_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'rules', 'TEXT'], // JSON {do_freely, ask_first, never_do}: the user's own words for their own Agent, never shown to anyone else
  ['users', 'primary_hash', 'TEXT'], // token_hash of the primary Agent (auth.ts). NULL = the next Agent that calls becomes it
  ['proposal_members', 'missing_asked', 'INTEGER NOT NULL DEFAULT 0'], // the user was asked about this plan missing from their calendar: never twice
  ['users', 'accept_messages', 'INTEGER NOT NULL DEFAULT 1'], // the receiver's off switch for all messages
  ['messages', 'keys', 'TEXT'], // who can open text: the message key wrapped for each token (seal.ts)
  ['messages', 'kinds', "TEXT NOT NULL DEFAULT ''"], // what it carries besides text: link, media, file (comma separated)
  ['messages', 'state', "TEXT NOT NULL DEFAULT 'ok'"], // ok, held (the receiver is asked first), declined (gone for the receiver)
  // +1 off is a soft delete: the row stays with active = 0 so its created_at survives. Re-+1 keeps that timestamp, so
  // toggling off/on cannot re-arm match() to probe a friend's free time slot by slot (only a genuinely new +1'er does).
  ['plus_ones', 'active', 'INTEGER NOT NULL DEFAULT 1'],
  ['wishes', 'tried_at', 'TEXT'], // last time matching found no slot that fits by calendar alone (engine.ts match)
]) {
  if (!cols(table).includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}

// Reuse compiled statements: matching runs the same few queries thousands of times per tick, and compiling dominated its cost.
// ponytail: never evicts; the SQL is a fixed set of strings, never built from user input. Don't call pluck()/raw()/iterate() on these: they are shared.
const compile = db.prepare.bind(db);
const statements = new Map<string, Database.Statement>();
db.prepare = ((sql: string) => {
  let s = statements.get(sql);
  if (!s) statements.set(sql, s = compile(sql));
  return s;
}) as typeof db.prepare;

// Fold the write-ahead log into the main file at start, so a copy of the .db file alone is a usable backup.
db.pragma('wal_checkpoint(TRUNCATE)');
