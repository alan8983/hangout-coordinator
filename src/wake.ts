// Wake webhook. Agents normally poll get_updates on a schedule; a user may register a URL (e.g. the webhook trigger of a
// routine) that we POST to when something new arrives, so their Agent runs right away. The body carries no user content:
// it only says "call get_updates". Because the URL comes from a user, every request is treated as hostile (SSRF):
// https on port 443 only, host names only, the resolved address must be public and is the one we connect to,
// redirects are not followed, 5 s timeout, and the hook is switched off after 5 failures in a row.
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import dns from 'node:dns';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { db } from './db.ts';

const blocked = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) blocked.addSubnet(net, bits, 'ipv4');
for (const [net, bits] of [
  ['::', 96], ['::ffff:0:0:0', 96], ['100::', 64], ['2001::', 32], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8], ['2001:db8::', 32],
  ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2002::', 16], // IPv4 carried inside IPv6: could point back at a private address (BlockList itself checks ::ffff:a.b.c.d against the IPv4 rules)
] as const) blocked.addSubnet(net, bits, 'ipv6');

export const isPublic = (address: string) => isIP(address) !== 0 && !blocked.check(address, isIP(address) === 6 ? 'ipv6' : 'ipv4');

/** Why a wake URL is not acceptable, or null. The address check happens at connect time (lookup below). */
export function urlError(raw: string): string | null {
  let u: URL;
  try { u = new URL(raw); } catch { return 'not a URL'; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return 'must be https on the default port, without credentials in it';
  if (isIP(u.hostname.replace(/^\[|\]$/g, '')) || !u.hostname.includes('.')) return 'must be a public host name, not an IP address';
  return null;
}

const resolve = (host: string) => new Promise<dns.LookupAddress[]>((ok, no) => dns.lookup(host, { all: true }, (e, list) => {
  if (e) no(e);
  else if (!list.length || list.some((a) => !isPublic(a.address))) no(new Error('host does not resolve to a public address'));
  else ok(list);
}));

/** Does the host resolve to public addresses right now? Used when the URL is saved, to tell the user early. */
export const resolvesPublic = (raw: string) => resolve(new URL(raw).hostname).then(() => true, () => false);

// The socket connects to exactly the addresses checked here, so a host that changes its DNS answer between check and
// connect gains nothing.
const lookup = ((host: string, opts: dns.LookupOptions, cb: (...a: unknown[]) => void) => {
  resolve(host).then((list) => (opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family)), (e) => cb(e));
}) as unknown as typeof dns.lookup;

function post(url: string, headers: Record<string, string>, body: string): Promise<number> {
  return new Promise((ok, no) => {
    // timeout:5000 is only an idle timeout — a server dripping one byte every few seconds would never trip it and could
    // hold the socket open indefinitely. AbortSignal.timeout is a hard overall deadline; we take the status code and
    // drop the body (res.destroy) rather than draining whatever the host sends.
    const req = https.request(url, { method: 'POST', headers, lookup, timeout: 5000, agent: false, signal: AbortSignal.timeout(5000) },
      (res) => { ok(res.statusCode ?? 0); res.destroy(); });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', no);
    req.end(body);
  });
}

export const out = { send: post }; // replaced in tests
export const newSecret = () => `whsec_${randomBytes(24).toString('base64')}`;

const BODY = JSON.stringify({ type: 'updates', text: 'New updates are waiting. Call get_updates.' });

/** Nudges the user's Agent, if they registered a wake webhook. Never throws and never waits. */
export function wake(userId: string, now: number) {
  const u = db.prepare('SELECT wake_url, wake_token, wake_headers, wake_secret, wake_fails, wake_at FROM users WHERE id = ?').get(userId) as
    { wake_url: string | null; wake_token: string | null; wake_headers: string | null; wake_secret: string; wake_fails: number; wake_at: number } | undefined;
  // ponytail: at most one wake a minute per user; something arriving inside that minute waits for the Agent's next poll.
  if (!u?.wake_url || u.wake_fails >= 5 || now - u.wake_at < 60_000) return;
  db.prepare('UPDATE users SET wake_at = ? WHERE id = ?').run(now, userId);
  // Signed as in Standard Webhooks, so a receiver that checks can tell the call is ours.
  const id = randomUUID(), ts = String(Math.floor(now / 1000));
  const sig = createHmac('sha256', Buffer.from(u.wake_secret.slice(6), 'base64')).update(`${id}.${ts}.${BODY}`).digest('base64');
  const headers = {
    ...JSON.parse(u.wake_headers ?? '{}'), 'content-type': 'application/json', ...(u.wake_token && { authorization: `Bearer ${u.wake_token}` }),
    'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}`,
  };
  out.send(u.wake_url, headers, BODY).then((status) => status >= 200 && status < 300, () => false).then((ok) => {
    db.prepare(`UPDATE users SET wake_fails = ${ok ? '0' : 'wake_fails + 1'} WHERE id = ?`).run(userId);
  }).catch((e) => console.error('wake', e));
}
