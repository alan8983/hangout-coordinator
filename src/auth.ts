import { randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { db } from './db.ts';
import { openerOf, pubOf, tokenHash as hash, type Opener, type Recipient } from './seal.ts';

/** opener: what opens the user's sealed messages. Comes from the token of the current request and is never stored. */
export type User = { id: string; display_name: string; opener?: Opener };

db.exec('CREATE TABLE IF NOT EXISTS tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');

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
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET api_key_hash = ? WHERE id = ?').run(hash(key), userId);
  db.prepare('DELETE FROM tokens WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM token_keys WHERE user_id = ?').run(userId);
  saveKey(userId, openerOf(key));
  return key;
}

/** One more OAuth access token: each connected Agent keeps its own, so connecting a second one doesn't cut off the first. */
export function issueToken(userId: string): string {
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO tokens (token_hash, user_id) VALUES (?, ?)').run(hash(key), userId);
  saveKey(userId, openerOf(key));
  return key;
}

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

export function createUser(displayName: string, googleSub: string | null = null, email: string | null = null): User {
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
  const user = db.prepare(`SELECT id, display_name FROM users WHERE api_key_hash = ?
    OR id = (SELECT user_id FROM tokens WHERE token_hash = ?)`).get(h, h) as User | undefined;
  if (!user) return null;
  const opener = openerOf(key);
  // Tokens issued before messages were sealed get their public key the first time they are used.
  if (!db.prepare('SELECT 1 FROM token_keys WHERE token_hash = ?').get(h)) saveKey(user.id, opener);
  return { ...user, opener };
}
