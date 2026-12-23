// MCP authorization (spec 2025-06-18 / 2025-11-25): this server is its own OAuth 2.1 authorization server.
// The client (Muse) adds only the /mcp URL, gets a 401 pointing here, registers itself, sends the user to
// /oauth/authorize, then trades the code (PKCE S256) for an access token. The token is the user's API key,
// so /mcp auth is unchanged.
// Alpha: the authorize page asks only for a nickname, no account login. Official launch: real login here.
// A cookie (random token, only its hash stored) lets the same browser reuse its account when authorizing again.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import dns from 'node:dns';
import { config } from './config.ts';
import { db } from './db.ts';
import { createUser, issueToken, keysOf, redeemLinkCode, shortText } from './auth.ts';
import { agentAdded } from './engine.ts';
import { isPublic } from './wake.ts';
import { page } from './web.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, redirect_uris TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS oauth_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
  redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL);
`);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'hc_browser';
const INPUT = 'style="font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--box);color:var(--fg)"';

function browserUser(req: IncomingMessage): { id: string; display_name: string } | undefined {
  const token = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
  if (!token) return;
  return db.prepare('SELECT id, display_name FROM users WHERE browser_hash = ?').get(sha(token)) as { id: string; display_name: string } | undefined;
}

/** Remembers this browser's account. Scoped to our OAuth path so other apps on the host never see it. */
function rememberBrowser(res: ServerResponse, userId: string) {
  const token = randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET browser_hash = ? WHERE id = ?').run(sha(token), userId);
  const base = new URL(config.publicUrl);
  const secure = base.protocol === 'https:' ? '; Secure' : '';
  res.setHeader('set-cookie', `${COOKIE}=${token}; Path=${base.pathname.replace(/[/]$/, '')}/oauth; Max-Age=31536000; HttpOnly; SameSite=Lax${secure}`);
}
export const resourceMetadataUrl = () => `${config.publicUrl}/.well-known/oauth-protected-resource`;

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
  res.end(JSON.stringify(body));
}

async function body(req: IncomingMessage): Promise<string> {
  let raw = '';
  for await (const c of req) { raw += c; if (raw.length > 20_000) throw Object.assign(new Error('body too large'), { status: 413 }); }
  return raw;
}
const formOrJson = (raw: string, type = '') =>
  type.includes('json') ? new URLSearchParams(Object.entries(JSON.parse(raw || '{}')).map(([k, v]) => [k, String(v)])) : new URLSearchParams(raw);

const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
/** A redirect URI we will send codes to: https, or http only back to the user's own machine (native apps). */
const goodRedirect = (u: unknown) => {
  if (typeof u !== 'string') return false;
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || (x.protocol === 'http:' && LOOPBACK.includes(x.hostname));
  } catch { return false; }
};

/** Registered redirect URIs for a client: dynamic registration, or a Client ID Metadata Document (client_id is a URL). */
async function redirectUris(clientId: string): Promise<string[] | null> {
  const row = db.prepare('SELECT redirect_uris FROM oauth_clients WHERE client_id = ?').get(clientId) as { redirect_uris: string } | undefined;
  if (row) return JSON.parse(row.redirect_uris);
  let host: string;
  // "localhost." with a trailing dot is still localhost.
  // https on the default port only, no credentials: a client_id with a port could reach an internal service on an odd port.
  try { const u = new URL(clientId); if (u.protocol !== 'https:' || u.port || u.username || u.password) return null; host = u.hostname.replace(/\.+$/, ''); } catch { return null; }
  // Never fetch our own machine or a private address. Reject IP literals and loopback names, then resolve the host and
  // refuse it if any address is non-public (internal names, cloud metadata at 169.254.169.254, etc.).
  // ponytail: fetch() re-resolves, so active DNS rebinding between this check and the fetch is still possible — pin the
  // resolved address with a custom lookup (see wake.ts) if that ever matters.
  if (LOOPBACK.includes(host) || host.endsWith('.localhost') || isIP(host.replace(/^\[|\]$/g, ''))) return null;
  try { const addrs = await dns.promises.lookup(host, { all: true }); if (!addrs.length || addrs.some((a) => !isPublic(a.address))) return null; } catch { return null; }
  try {
    const res = await fetch(clientId, { redirect: 'error', signal: AbortSignal.timeout(5000) });
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const c of res.body ?? []) {
      size += c.length;
      if (size > 20_000) return null;
      chunks.push(Buffer.from(c));
    }
    const doc = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { redirect_uris?: unknown };
    return Array.isArray(doc.redirect_uris) && doc.redirect_uris.every(goodRedirect) ? doc.redirect_uris as string[] : null;
  } catch { return null; }
}

/** What the user's own list of Agents calls this one: the app's name, else the host it logs in from. */
function agentName(clientId: string, redirectUri: string): string {
  const row = db.prepare('SELECT name FROM oauth_clients WHERE client_id = ?').get(clientId) as { name: string | null } | undefined;
  return shortText([...String(row?.name ?? '')].slice(0, 20).join('')) ?? new URL(redirectUri).hostname.slice(0, 60);
}

/** Returns true if it handled the request. */
export async function handleOAuth(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  if (!path.startsWith('/.well-known/') && !path.startsWith('/oauth/')) return false;

  if (path.startsWith('/.well-known/oauth-protected-resource')) {
    json(res, 200, { resource: `${config.publicUrl}/mcp`, authorization_servers: [config.publicUrl], bearer_methods_supported: ['header'] });
    return true;
  }
  if (path.startsWith('/.well-known/oauth-authorization-server') || path.startsWith('/.well-known/openid-configuration')) {
    json(res, 200, {
      issuer: config.publicUrl,
      authorization_endpoint: `${config.publicUrl}/oauth/authorize`,
      token_endpoint: `${config.publicUrl}/oauth/token`,
      registration_endpoint: `${config.publicUrl}/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      client_id_metadata_document_supported: true,
    });
    return true;
  }

  if (path === '/oauth/register' && req.method === 'POST') {
    const meta = JSON.parse((await body(req)) || '{}') as { redirect_uris?: unknown; client_name?: string };
    const uris = Array.isArray(meta.redirect_uris) ? meta.redirect_uris.filter((u): u is string => typeof u === 'string') : [];
    if (!uris.length || uris.length > 10 || !uris.every(goodRedirect)) { json(res, 400, { error: 'invalid_redirect_uri' }); return true; }
    const clientId = 'hcc_' + randomBytes(16).toString('base64url');
    db.prepare('INSERT INTO oauth_clients (client_id, redirect_uris, name) VALUES (?, ?, ?)').run(clientId, JSON.stringify(uris), meta.client_name ?? null);
    // Public client with PKCE: no secret.
    json(res, 201, { client_id: clientId, redirect_uris: uris, client_name: meta.client_name, token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code'], response_types: ['code'] });
    return true;
  }

  if (path === '/oauth/authorize') {
    // A form posted from another site (CSRF) never creates an account or a code. Fail closed on a missing Origin too:
    // our own form always sends it (referrer-policy same-origin, see web.ts), so no Origin means not our form.
    const origin = req.headers.origin;
    if (req.method === 'POST' && origin !== new URL(config.publicUrl).origin) {
      page(res, 403, '授權失敗', '<h1>這個連接請求無效</h1>');
      return true;
    }
    const p = req.method === 'POST' ? new URLSearchParams(await body(req)) : url.searchParams;
    const clientId = p.get('client_id') ?? '';
    const redirectUri = p.get('redirect_uri') ?? '';
    const challenge = p.get('code_challenge') ?? '';
    const uris = await redirectUris(clientId);
    // Never redirect to an unregistered URI: show the error here instead.
    if (!uris || !uris.includes(redirectUri)) { page(res, 400, '授權失敗', '<h1>這個連接請求無效</h1><p>請回到你的 Agent 重新新增 connector。</p>'); return true; }
    const back = (params: Record<string, string>) => {
      const to = new URL(redirectUri);
      for (const [k, v] of Object.entries({ ...params, ...(p.get('state') ? { state: p.get('state')! } : {}) })) to.searchParams.set(k, v);
      res.writeHead(302, { location: to.toString() });
      res.end();
    };
    if (p.get('response_type') !== 'code' || !challenge || p.get('code_challenge_method') !== 'S256') {
      back({ error: 'invalid_request', error_description: 'response_type=code and PKCE S256 are required' });
      return true;
    }

    const known = p.get('new') ? undefined : browserUser(req);
    const name = shortText(p.get('name') ?? '');
    // A code from an Agent already connected: this one joins the same account.
    const linkCode = req.method === 'POST' ? p.get('link_code') : null;
    const linked = linkCode ? redeemLinkCode(linkCode, Date.now()) : undefined;
    if (req.method !== 'POST' || (linkCode ? !linked : !name && !(known && p.get('reuse')))) {
      const ours = ['name', 'reuse', 'link_code'];
      const hidden = [...p].filter(([k]) => !ours.includes(k)).map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
      const again = new URLSearchParams([...p].filter(([k]) => !ours.includes(k)));
      again.set('new', '1');
      const who = known
        ? `<p>你之前在這個瀏覽器用「${esc(known.display_name)}」連接過，這次沿用同一個身分。</p><input type="hidden" name="reuse" value="1">`
        : `<p><input name="name" required maxlength="20" placeholder="朋友怎麼叫你" autocomplete="nickname" ${INPUT}></p>`;
      const bad = req.method === 'POST' && !known && !linkCode ? '<p><strong>暱稱要 1～20 個字、一行、不能有網址。</strong></p>' : '';
      page(res, 200, '連接 Pal-Bridge', `<h1>連接 Pal-Bridge</h1>
<p>你的 AI 助理想連接 Pal-Bridge，跟朋友的 AI 助理傳訊息、約時間。行事曆只會交出你哪些時段有事，不會交出內容。</p>
<p>正在要求授權:<strong>${esc(agentName(clientId, redirectUri))}</strong>(${esc(new URL(redirectUri).host)})。不認得就別同意——同意後它就能用你的身分連上你的帳號。</p>
<form method="post" action="${esc(config.publicUrl)}/oauth/authorize">${hidden}${bad}${who}
<p><button class="btn">同意並連接</button></p></form>
<details${linkCode ? ' open' : ''}><summary>我已經用別的 Agent 連過</summary>
<form method="post" action="${esc(config.publicUrl)}/oauth/authorize">${hidden}
${linkCode ? '<p><strong>連接碼不對，或已經過期。請再拿一組新的。</strong></p>' : '<p>跟原本的 Agent 說「我要接另一個 Agent」，把它給你的連接碼填在這裡，兩個 Agent 就會共用同一個帳號。</p>'}
<p><input name="link_code" required maxlength="12" placeholder="ABCD-2345" aria-label="連接碼" autocomplete="off" autocapitalize="characters" ${INPUT}></p>
<p><button class="btn">用連接碼連接</button></p></form></details>
${known ? `<p><a href="${esc(config.publicUrl)}/oauth/authorize?${esc(again.toString())}">不是我，用新的暱稱</a></p>` : ''}
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
      return true;
    }
    // ponytail: no login; a new browser is a new account. A real login replaces this before Open Beta.
    const user = linked ?? (known && p.get('reuse') ? known : createUser(name!));
    // Not for a link code: the cookie would let this browser back in after the user disconnected that Agent.
    if (!linked) rememberBrowser(res, user.id);
    const code = randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO oauth_codes (code, client_id, user_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(code, clientId, user.id, redirectUri, challenge, Date.now() + 10 * 60e3);
    back({ code });
    return true;
  }

  if (path === '/oauth/token' && req.method === 'POST') {
    const p = formOrJson(await body(req), req.headers['content-type']);
    if (p.get('grant_type') !== 'authorization_code') { json(res, 400, { error: 'unsupported_grant_type' }); return true; }
    const row = db.prepare('SELECT * FROM oauth_codes WHERE code = ?').get(p.get('code') ?? '') as
      { client_id: string; user_id: string; redirect_uri: string; challenge: string; expires_at: number } | undefined;
    db.prepare('DELETE FROM oauth_codes WHERE code = ? OR expires_at < ?').run(p.get('code') ?? '', Date.now()); // single use
    const verifier = p.get('code_verifier') ?? '';
    const ok = row && row.expires_at > Date.now() && row.client_id === p.get('client_id')
      && (!p.get('redirect_uri') || row.redirect_uri === p.get('redirect_uri'))
      && createHash('sha256').update(verifier).digest('base64url') === row.challenge;
    if (!ok) { json(res, 400, { error: 'invalid_grant' }); return true; }
    // No expiry, no refresh token: same lifetime as an API key. Revoke = rekey (drops every token of the account).
    // Every token is one more key each message is sealed for, so an unbounded pile is a way to stall the process.
    if (keysOf(row.user_id).length >= config.maxAgents) { json(res, 400, { error: 'invalid_grant', error_description: `too many Agents connected (max ${config.maxAgents}); disconnect one first` }); return true; }
    const another = keysOf(row.user_id).length > 0;
    json(res, 200, { access_token: issueToken(row.user_id, agentName(row.client_id, row.redirect_uri)), token_type: 'Bearer' });
    if (another) agentAdded(row.user_id, Date.now());
    return true;
  }

  return false;
}
