import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import { db } from './db.ts';

export type User = { id: string; display_name: string };

const hash = (key: string) => createHash('sha256').update(key).digest('hex');

// Only the hash is stored; the plain key is shown to the user once.
export function issueKey(userId: string): string {
  const key = 'hc_' + randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET api_key_hash = ? WHERE id = ?').run(hash(key), userId);
  return key;
}

export function createUser(displayName: string, googleSub: string | null = null, email: string | null = null): User {
  const user = { id: randomUUID(), display_name: displayName };
  db.prepare('INSERT INTO users (id, display_name, google_sub, email) VALUES (?, ?, ?, ?)')
    .run(user.id, user.display_name, googleSub, email);
  return user;
}

// ponytail: accepts all three until the spike shows which one Muse sends; drop the others then.
function extractKey(req: IncomingMessage, url: URL): string | null {
  const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  const header = req.headers['x-api-key'];
  return bearer ?? (typeof header === 'string' ? header : null) ?? url.searchParams.get('key');
}

export function authenticate(req: IncomingMessage, url: URL): User | null {
  const key = extractKey(req, url);
  if (!key) return null;
  return (db.prepare('SELECT id, display_name FROM users WHERE api_key_hash = ?').get(hash(key)) as User | undefined) ?? null;
}
