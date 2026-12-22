import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { db } from './db.ts';

export type User = { id: string; display_name: string };

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

db.exec('CREATE TABLE IF NOT EXISTS tokens (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)');

// Only the hash is stored; the plain key is shown to the user once.
/** The account's own key: a new one revokes the old key and every OAuth token (lost key / rekey). */
export function issueKey(userId: string): string {
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET api_key_hash = ? WHERE id = ?').run(hash(key), userId);
  db.prepare('DELETE FROM tokens WHERE user_id = ?').run(userId);
  return key;
}

/** One more OAuth access token: each connected Agent keeps its own, so connecting a second one doesn't cut off the first. */
export function issueToken(userId: string): string {
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('INSERT INTO tokens (token_hash, user_id) VALUES (?, ?)').run(hash(key), userId);
  return key;
}

/**
 * Any text one user writes that another user's Agent will read (nickname, circle name, wish title, place, anchor):
 * at most 20 chars, one line, no links. Short and link-free leaves little room for prompt injection.
 * Returns the cleaned text, or null if it is not allowed.
 */
export const LINK = /:\/\/|www\.|\.(com|net|org|io|ai|app|dev|me|ly|co|tw|cc|xyz)\b/i;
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
  if (LINK.test(t)) return null;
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
  return (db.prepare(`SELECT id, display_name FROM users WHERE api_key_hash = ?
    OR id = (SELECT user_id FROM tokens WHERE token_hash = ?)`).get(h, h) as User | undefined) ?? null;
}
