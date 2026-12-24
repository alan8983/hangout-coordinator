import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { cols, db } from './db.ts';
import { openerOf, pubOf, tokenHash as hash, type Opener, type Recipient } from './seal.ts';

/**
 * opener: what opens the user's sealed messages. Comes from the token of the current request and is never stored.
 * primary: the calling Agent is the user's primary one (see "several Agents" below).
 */
export type User = { id: string; display_name: string; opener: Opener; primary: boolean };

db.exec('CREATE TABLE IF NOT EXISTS tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');

// One row per connected Agent. told: the role it was last told it has (roleNote in tools.ts). since: how far the user's
// updates had been fetched when it became primary.
if (!cols('tokens').includes('told')) {
  db.exec(`ALTER TABLE tokens ADD COLUMN name TEXT; ALTER TABLE tokens ADD COLUMN last_polled_at TEXT;
    ALTER TABLE tokens ADD COLUMN since TEXT; ALTER TABLE tokens ADD COLUMN told TEXT; UPDATE tokens SET told = 'primary'`);
}
// Operator keys (admin.ts) used to live in users.api_key_hash; they are rows here now, like any other Agent.
db.exec(`INSERT OR IGNORE INTO tokens (token_hash, user_id, name, told) SELECT api_key_hash, id, 'API key', 'primary' FROM users WHERE api_key_hash IS NOT NULL;
  UPDATE users SET api_key_hash = NULL WHERE api_key_hash IS NOT NULL`);
db.exec('CREATE TABLE IF NOT EXISTS link_codes (code_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL)');

// The public half of every token and account key: messages are sealed to these (seal.ts).
db.exec('CREATE TABLE IF NOT EXISTS token_keys (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), pub TEXT NOT NULL)');
db.exec('CREATE INDEX IF NOT EXISTS token_keys_user ON token_keys (user_id)');
function saveKey(userId: string, o: Opener) {
  db.prepare('INSERT OR IGNORE INTO token_keys (token_hash, user_id, pub) VALUES (?, ?, ?)').run(o.hash, userId, pubOf(o));
}
export const keysOf = (userId: string) => db.prepare('SELECT token_hash, pub FROM token_keys WHERE user_id = ?').all(userId) as Recipient[];

// Only the hash is stored; the plain key is shown to the user once.
/** The account's own key: a new one revokes the old key and every OAuth token (lost key / rekey). */
export function issueKey(userId: string): string {
  // One transaction: admin.ts (rekey) runs in a separate process against the same WAL DB while server.ts is live, so
  // without BEGIN IMMEDIATE an in-flight /oauth/token could insert a new token in the gap between the deletes below.
  db.exec('BEGIN IMMEDIATE');
  try {
    const key = rekeyInTx(userId);
    db.exec('COMMIT');
    return key;
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
function rekeyInTx(userId: string): string {
  db.prepare('DELETE FROM tokens WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM token_keys WHERE user_id = ?').run(userId);
  // Rekey = lost key / full reset: also kill anything that grants or widens access without the key —
  // a pending connect code (10 min, full account), unused invite links, an unredeemed OAuth code, the
  // remembered-browser cookie (one-click re-consent), the wake webhook (a stored callback the attacker set),
  // and the Agent's auto-action rules (a planted do_freely could keep leaking after the key is replaced).
  db.prepare('DELETE FROM link_codes WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM invites WHERE owner_id = ?').run(userId);
  if (cols('oauth_codes').length) db.prepare('DELETE FROM oauth_codes WHERE user_id = ?').run(userId);
  dropLateGoogle(userId);
  db.prepare('UPDATE users SET primary_hash = NULL, browser_hash = NULL, rules = NULL, wake_url = NULL, wake_token = NULL, wake_headers = NULL, wake_secret = NULL WHERE id = ?').run(userId);
  return issueToken(userId, 'API key');
}

/** One more OAuth access token: each connected Agent keeps its own, so connecting a second one doesn't cut off the first. */
export function issueToken(userId: string, name = 'Agent'): string {
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO tokens (token_hash, user_id, name) VALUES (?, ?, ?)').run(hash(key), userId, name);
  saveKey(userId, openerOf(key));
  return key;
}

// --- several Agents on one account ---------------------------------------------
// One person, one account, any number of Agents. Exactly one is primary: it notifies the user, runs the schedules and
// reports the calendar. The others do what the user asks them. Friends never learn how many there are, or which.

const agentId = (tokenHash: string) => tokenHash.slice(0, 16);
type AgentRow = { token_hash: string; name: string | null; created_at: string; last_polled_at: string | null };
const primaryHash = (userId: string) => (db.prepare('SELECT primary_hash FROM users WHERE id = ?').get(userId) as { primary_hash: string | null }).primary_hash;

/** The user's connected Agents, for the user only. */
export function agentsOf(user: User) {
  const primary = primaryHash(user.id);
  return (db.prepare('SELECT token_hash, name, created_at, last_polled_at FROM tokens WHERE user_id = ? ORDER BY created_at, rowid').all(user.id) as AgentRow[])
    .map((a) => ({
      agent_id: agentId(a.token_hash), name: a.name ?? 'Agent', primary: a.token_hash === primary, this_agent: a.token_hash === user.opener.hash,
      connected_at: `${a.created_at.replace(' ', 'T')}Z`, last_checked_in: a.last_polled_at,
    }));
}

function makePrimary(userId: string, tokenHash: string) {
  db.prepare('UPDATE tokens SET since = (SELECT last_polled_at FROM users WHERE id = ?) WHERE token_hash = ?').run(userId, tokenHash);
  db.prepare('UPDATE users SET primary_hash = ? WHERE id = ?').run(tokenHash, userId);
}
/** The wake webhook starts the primary Agent, so it goes when another one takes over. */
const dropWake = (userId: string) => db.prepare('UPDATE users SET wake_url = NULL, wake_token = NULL, wake_headers = NULL, wake_secret = NULL WHERE id = ?').run(userId);

/** Makes the calling Agent the primary one. */
export function takeOver(user: User) {
  if (primaryHash(user.id) === user.opener.hash) return;
  makePrimary(user.id, user.opener.hash);
  dropWake(user.id);
}

/** Its token stops working at once. Never the calling Agent itself, so an account always keeps one way in. */
export function disconnectAgent(user: User, id: string): string | null {
  const t = (db.prepare('SELECT token_hash FROM tokens WHERE user_id = ?').all(user.id) as AgentRow[]).find((a) => agentId(a.token_hash) === id);
  if (!t) return 'unknown agent_id; use list_my_agents';
  if (t.token_hash === user.opener.hash) return 'an Agent cannot disconnect itself; ask from another connected Agent, or remove the connector in this app';
  if (primaryHash(user.id) === t.token_hash) takeOver(user);
  db.prepare('DELETE FROM tokens WHERE token_hash = ?').run(t.token_hash);
  db.prepare('DELETE FROM token_keys WHERE token_hash = ?').run(t.token_hash);
  // Disconnecting a (possibly compromised) Agent must also kill everything it could have minted to get back in without
  // its token: a pending connect code (10 min, full account), an unredeemed OAuth code, and any unused invite links.
  db.prepare('DELETE FROM link_codes WHERE user_id = ?').run(user.id);
  db.prepare('DELETE FROM invites WHERE owner_id = ?').run(user.id);
  if (cols('oauth_codes').length) db.prepare('DELETE FROM oauth_codes WHERE user_id = ?').run(user.id);
  // Also drop the remembered-browser cookie: a device that once consented in a browser could otherwise one-click a new
  // token right back after this Agent is disconnected.
  db.prepare('UPDATE users SET browser_hash = NULL WHERE id = ?').run(user.id);
  dropLateGoogle(user.id);
  return null;
}

export const LINK_CODE_MINUTES = 10;
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTVWXYZ23456789'; // no look-alikes
const codeHash = (s: string) => hash(s.toUpperCase().replace(/[^A-Z0-9]/g, ''));

/** A code that connects one more Agent to this account: works once. A new one replaces the last. */
export function newLinkCode(userId: string, now: number): string {
  const code = Array.from({ length: 8 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('');
  db.prepare('DELETE FROM link_codes WHERE user_id = ? OR expires_at <= ?').run(userId, now);
  db.prepare('INSERT INTO link_codes (code_hash, user_id, expires_at) VALUES (?, ?, ?)').run(codeHash(code), userId, now + LINK_CODE_MINUTES * 60e3);
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}
/** Uses up a link code. */
export const redeemLinkCode = (code: string, now: number) =>
  db.prepare('DELETE FROM link_codes WHERE code_hash = ? AND expires_at > ? RETURNING user_id AS id').get(codeHash(code), now) as { id: string } | undefined;

/**
 * Any text one user writes that another user's Agent will read (nickname, circle name, wish title, place, anchor):
 * at most 20 chars, one line, no links. Short and link-free leaves little room for prompt injection.
 * Returns the cleaned text, or null if it is not allowed.
 */
// Any ASCII name.tld counts, so "Node.js" is refused too: a false alarm costs a rewording, a miss lets a link through.
// ponytail: written-out links ("evil dot com") and bare non-ASCII domains still pass; no pattern catches every spelling.
const LINK = /:\/\/|www\.|[a-z0-9-]\.[a-z]{2,}|[.。](com|net|org|io|ai|app|dev|me|ly|co|tw|cc|xyz|shop|link|info)\b|\d{1,3}(\.\d{1,3}){3}/i;
/** NFKC first: full-width letters, dots and slashes are read as the plain ones, by browsers and models alike. */
export const hasLink = (s: string) => LINK.test(s.normalize('NFKC'));
/**
 * Removes characters a person cannot see but a model still reads: zero-width and bidi controls, Unicode tags,
 * private use, unassigned, lone surrogates, and the variation-selector supplement. These are the usual carriers for
 * instructions hidden inside harmless-looking text. (Joined emoji fall apart into their parts; that is the price.)
 */
export const visible = (s: string) => s.replace(/[\p{Cf}\p{Co}\p{Cn}\p{Cs}\u{E0100}-\u{E01EF}]/gu, '');
export function shortText(s: string): string | null {
  const t = s.trim();
  if (visible(t) !== t) return null;
  if (!t || [...t].length > 20 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(t)) return null;
  if (hasLink(t)) return null;
  return t;
}

export const userOfGoogle = (sub: string) => db.prepare('SELECT id FROM users WHERE google_sub = ?').get(sub) as { id: string } | undefined;
/** Adds a Google login to an account made without one. Never replaces a login, and one login never opens two accounts. */
export const addGoogle = (userId: string, sub: string) =>
  db.prepare('UPDATE users SET google_sub = ?, google_late = 1 WHERE id = ? AND google_sub IS NULL AND NOT EXISTS (SELECT 1 FROM users WHERE google_sub = ?)').run(sub, userId, sub);
/**
 * Whoever held a link code or the browser cookie could have added their own Google login, so it goes whenever an Agent is
 * cut off: otherwise they would log straight back in. A login the account was created with is the owner's and stays.
 */
const dropLateGoogle = (userId: string) => db.prepare('UPDATE users SET google_sub = NULL, google_late = 0 WHERE id = ? AND google_late = 1').run(userId);

export function createUser(displayName: string, googleSub: string | null = null, email: string | null = null): { id: string; display_name: string } {
  if (shortText(displayName) === null) throw new Error('nickname: 1-20 chars, one line, no links');
  const user = { id: randomUUID(), display_name: displayName.trim() };
  db.prepare('INSERT INTO users (id, display_name, google_sub, email) VALUES (?, ?, ?, ?)')
    .run(user.id, user.display_name, googleSub, email);
  return user;
}

/** Bearer only: an OAuth token, or a key from the operator CLI (admin.ts). Never in the URL, where logs would keep it. */
export function authenticate(req: IncomingMessage): User | null {
  const key = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!key) return null;
  const h = hash(key);
  const user = db.prepare('SELECT u.id, u.display_name, u.primary_hash FROM tokens t JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?').get(h) as
    { id: string; display_name: string; primary_hash: string | null } | undefined;
  if (!user) return null;
  const opener = openerOf(key);
  if (!user.primary_hash) makePrimary(user.id, h); // the first Agent to call is the primary one
  // Tokens issued before messages were sealed get their public key the first time they are used.
  if (!db.prepare('SELECT 1 FROM token_keys WHERE token_hash = ?').get(h)) saveKey(user.id, opener);
  return { id: user.id, display_name: user.display_name, opener, primary: (user.primary_hash ?? h) === h };
}
