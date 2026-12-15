import Database from 'better-sqlite3-multiple-ciphers';
import { config } from './config.ts';

// ponytail: single-file SQLite, one process. Move to Postgres when running more than one instance.
// ponytail: no migrations; add-column loop below, plus guarded rebuilds of tables that must still be empty.
// Encrypted at rest (SQLCipher format): a leaked DB file or backup is useless without DB_KEY.
if (!/^[0-9a-f]{64}$/.test(config.dbKey)) throw new Error('DB_KEY must be 64 hex chars (openssl rand -hex 32)');
export const db = new Database(config.dbPath);
db.pragma("cipher='sqlcipher'");
db.pragma(`key="x'${config.dbKey}'"`); // raw 256-bit key; a wrong key fails on the first read below

const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);

// v3 (SCOPE v3.1): circles became personal (owner_id), proposals hang off a wish instead of a circle.
// Rebuild those tables only if they hold nothing; real v2 data stops the server instead of being dropped.
if (cols('circles').length && !cols('circles').includes('owner_id')) {
  const old = ['events', 'proposal_members', 'proposals', 'wishes', 'memberships', 'circles'];
  const rows = old.filter((t) => cols(t).length).reduce((n, t) => n + (db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, 0);
  if (rows) throw new Error('v2 circles/wishes/proposals data present; the v3 schema needs those tables empty');
  for (const t of old) db.exec(`DROP TABLE IF EXISTS ${t}`);
}

// v3.2 (時 -> 事): proposals.wish_id became nullable for mealtime fallback proposals.
// Safely rebuild proposals in-place without dropping events/friend_yes/proposal_members so existing Alpha DBs upgrade cleanly.
const wishIdInfo = (db.prepare('PRAGMA table_info(proposals)').all() as { name: string; notnull: number }[]).find((c) => c.name === 'wish_id');
if (wishIdInfo && wishIdInfo.notnull === 1) {
  db.pragma('foreign_keys = OFF');
  try {
    db.exec(`
      BEGIN;
      CREATE TABLE proposals_v32 (
        id TEXT PRIMARY KEY,
        wish_id TEXT REFERENCES wishes(id),
        source TEXT NOT NULL DEFAULT 'wish_pool' CHECK (source IN ('wish_pool','time_seed')),
        category TEXT NOT NULL DEFAULT '其他',
        seed_circle_id TEXT REFERENCES circles(id),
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
      INSERT INTO proposals_v32 (id, wish_id, source, category, seed_circle_id, activity, date, slot, place, min_people, max_people, status, deadline_at, cooling_until, round, created_at)
        SELECT id, wish_id, 'wish_pool', COALESCE((SELECT category FROM wishes WHERE wishes.id = proposals.wish_id), '其他'), NULL,
               activity, date, slot, place, min_people, max_people, status, deadline_at, cooling_until, round, created_at
        FROM proposals;
      DROP TABLE proposals;
      ALTER TABLE proposals_v32 RENAME TO proposals;
      COMMIT;
    `);
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.pragma('foreign_keys = ON');
  }
}

// Privacy by schema: no calendar content anywhere. Free time is computed, never stored as such:
// weekly template (open cells) minus busy marks, only up to users.checked_through.
// busy and very_free hold coarse {date, slot} only and past days are deleted.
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
  interests_set_at TEXT,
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
-- Specific future slots where the user wants to find company (時 -> 事). Past days are deleted.
CREATE TABLE IF NOT EXISTS very_free (
  user_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL,
  slot TEXT NOT NULL,
  circle_ids TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, date, slot)
);
-- Unmentioned categories default to "ok". Only owner-confirmed preferences live here.
CREATE TABLE IF NOT EXISTS interests (
  user_id TEXT NOT NULL REFERENCES users(id),
  category TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('like','no')),
  PRIMARY KEY (user_id, category)
);
CREATE TABLE IF NOT EXISTS user_tags (
  user_id TEXT NOT NULL REFERENCES users(id),
  tag TEXT NOT NULL,
  PRIMARY KEY (user_id, tag)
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
CREATE TABLE IF NOT EXISTS plus_ones (
  wish_id TEXT NOT NULL REFERENCES wishes(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (wish_id, user_id)
);
CREATE TABLE IF NOT EXISTS proposals (
  id TEXT PRIMARY KEY,
  wish_id TEXT REFERENCES wishes(id),
  source TEXT NOT NULL DEFAULT 'wish_pool' CHECK (source IN ('wish_pool','time_seed')),
  category TEXT NOT NULL DEFAULT '其他',
  seed_circle_id TEXT REFERENCES circles(id),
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
  is_seed INTEGER NOT NULL DEFAULT 0,
  counts_quota INTEGER NOT NULL DEFAULT 0,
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
CREATE INDEX IF NOT EXISTS pm_user_pushed ON proposal_members (user_id, pushed_at);
CREATE INDEX IF NOT EXISTS proposals_status ON proposals (status);
CREATE INDEX IF NOT EXISTS memberships_user ON memberships (user_id);
`);

// ponytail: add-column-if-missing instead of migrations; enough for the one Alpha DB.
for (const [table, col, def] of [
  ['users', 'checked_through', 'TEXT'], ['users', 'last_polled_at', 'TEXT'],
  ['users', 'browser_hash', 'TEXT'], ['users', 'interests_set_at', 'TEXT'],
  ['proposals', 'source', "TEXT NOT NULL DEFAULT 'wish_pool'"],
  ['proposals', 'category', "TEXT NOT NULL DEFAULT '其他'"],
  ['proposals', 'seed_circle_id', 'TEXT REFERENCES circles(id)'],
  ['proposal_members', 'is_seed', 'INTEGER NOT NULL DEFAULT 0'],
  ['proposal_members', 'counts_quota', 'INTEGER NOT NULL DEFAULT 0'],
]) {
  if (!cols(table).includes(col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`);
}
