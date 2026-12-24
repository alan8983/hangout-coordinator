// MCP authorization (spec 2025-06-18 / 2025-11-25): this server is its own OAuth 2.1 authorization server.
// The client (Muse) adds only the /mcp URL, gets a 401 pointing here, registers itself, sends the user to
// /oauth/authorize, then trades the code (PKCE S256) for an access token. The token is the user's API key,
// so /mcp auth is unchanged.
// Who the user is: with GOOGLE_CLIENT_ID set, a Google login (authorize page -> Google -> /oauth/google/callback); the first
// time it then asks for a nickname, or a link code when the user already has an account. Without it (Alpha), only a nickname,
// and a cookie (random token, only its hash stored) lets the same browser reuse its account when authorizing again.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';
import dns from 'node:dns';
import { config } from './config.ts';
import { db } from './db.ts';
import { addGoogle, createUser, issueToken, keysOf, redeemLinkCode, shortText, userOfGoogle } from './auth.ts';
import { agentAdded } from './engine.ts';
import { isPublic } from './wake.ts';
import { page } from './web.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, redirect_uris TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS oauth_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
  redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL);
-- A Google login under way. id = hash of the browser's login cookie, and the state sent to Google. sub is set once Google confirmed it.
CREATE TABLE IF NOT EXISTS oauth_logins (id TEXT PRIMARY KEY, params TEXT NOT NULL, sub TEXT, expires_at INTEGER NOT NULL);
-- Muse sometimes asks the user for a Client ID instead of registering itself, so it gets a fixed one, which the sentence it is
-- given contains. Not a secret: codes only ever go to Muse's own callback, and PKCE is required.
INSERT OR REPLACE INTO oauth_clients (client_id, redirect_uris, name) VALUES ('muse', '["https://agent.meta.ai/api/hatch/oauth/callback"]', 'Muse');
`);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'hc_browser', LOGIN_COOKIE = 'hc_login';
const googleOn = () => !!(config.googleClientId && config.googleClientSecret);
const INPUT = 'style="font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--box);color:var(--fg)"';

const cookie = (req: IncomingMessage, name: string) =>
  (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(name + '='))?.slice(name.length + 1);
/** Scoped to our OAuth path so other apps on the host never see it. */
function setCookie(res: ServerResponse, name: string, value: string, maxAge: number) {
  const base = new URL(config.publicUrl);
  const secure = base.protocol === 'https:' ? '; Secure' : '';
  res.setHeader('set-cookie', `${name}=${value}; Path=${base.pathname.replace(/[/]$/, '')}/oauth; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`);
}

type Known = { id: string; display_name: string; google_sub: string | null };
function browserUser(req: IncomingMessage): Known | undefined {
  const token = cookie(req, COOKIE);
  if (!token) return;
  return db.prepare('SELECT id, display_name, google_sub FROM users WHERE browser_hash = ?').get(sha(token)) as Known | undefined;
}

/** Remembers this browser's account. */
function rememberBrowser(res: ServerResponse, userId: string) {
  const token = randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET browser_hash = ? WHERE id = ?').run(sha(token), userId);
  setCookie(res, COOKIE, token, 31536000);
}

// --- Google login ---------------------------------------------------------------
// Scope openid only: Google tells us an opaque account number (sub), no name and no email.

type Login = { id: string; params: string; sub: string | null };
function loginOf(req: IncomingMessage): Login | undefined {
  const token = cookie(req, LOGIN_COOKIE);
  return token ? db.prepare('SELECT id, params, sub FROM oauth_logins WHERE id = ? AND expires_at > ?').get(sha(token), Date.now()) as Login | undefined : undefined;
}

function startGoogle(res: ServerResponse, params: URLSearchParams) {
  const token = randomBytes(24).toString('base64url');
  db.prepare('DELETE FROM oauth_logins WHERE expires_at <= ?').run(Date.now());
  db.prepare('INSERT INTO oauth_logins (id, params, expires_at) VALUES (?, ?, ?)').run(sha(token), params.toString(), Date.now() + 10 * 60e3);
  setCookie(res, LOGIN_COOKIE, token, 600);
  const to = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  to.search = new URLSearchParams({ client_id: config.googleClientId, redirect_uri: `${config.publicUrl}/oauth/google/callback`,
    response_type: 'code', scope: 'openid', state: sha(token), prompt: 'select_account' }).toString();
  res.writeHead(302, { location: to.toString() });
  res.end();
}

async function googleSub(code: string): Promise<string | null> {
  try {
    const r = await fetch(config.googleTokenUrl, { method: 'POST', signal: AbortSignal.timeout(10_000), body: new URLSearchParams({
      code, client_id: config.googleClientId, client_secret: config.googleClientSecret,
      redirect_uri: `${config.publicUrl}/oauth/google/callback`, grant_type: 'authorization_code' }) });
    if (!r.ok) { console.error(`google login: token exchange ${r.status}`); return null; }
    // Straight from Google over TLS, so the signature needs no check (Google's OpenID Connect docs). Who it is for does.
    const c = JSON.parse(Buffer.from(((await r.json()) as { id_token: string }).id_token.split('.')[1], 'base64url').toString());
    const ok = c.aud === config.googleClientId && ['https://accounts.google.com', 'accounts.google.com'].includes(c.iss) && c.exp * 1000 > Date.now();
    return ok && typeof c.sub === 'string' && c.sub ? c.sub : null;
  } catch (e) { console.error('google login failed:', (e as Error).name); return null; }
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

/** A checked authorization request, or null when it was already answered with an error. */
async function checkRequest(res: ServerResponse, p: URLSearchParams) {
  const clientId = p.get('client_id') ?? '';
  const redirectUri = p.get('redirect_uri') ?? '';
  const challenge = p.get('code_challenge') ?? '';
  const uris = await redirectUris(clientId);
  // Never redirect to an unregistered URI: show the error here instead.
  if (!uris || !uris.includes(redirectUri)) { page(res, 400, '授權失敗', '<h1>這個連接請求無效</h1><p>請回到你的 Agent 重新新增 connector。</p>'); return null; }
  const back = (params: Record<string, string>) => {
    const to = new URL(redirectUri);
    for (const [k, v] of Object.entries({ ...params, ...(p.get('state') ? { state: p.get('state')! } : {}) })) to.searchParams.set(k, v);
    res.writeHead(302, { location: to.toString() });
    res.end();
  };
  if (p.get('response_type') !== 'code' || !challenge || p.get('code_challenge_method') !== 'S256') {
    back({ error: 'invalid_request', error_description: 'response_type=code and PKCE S256 are required' });
    return null;
  }
  return {
    agent: `<strong>${esc(agentName(clientId, redirectUri))}</strong>(${esc(new URL(redirectUri).host)})`,
    /** Sends the user back to their Agent with a code for this account. */
    grant(userId: string) {
      const code = randomBytes(24).toString('base64url');
      db.prepare('INSERT INTO oauth_codes (code, client_id, user_id, redirect_uri, challenge, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(code, clientId, userId, redirectUri, challenge, Date.now() + 10 * 60e3);
      back({ code });
    },
  };
}

// Our own form fields; the rest of the request is carried along in hidden inputs.
const OURS = ['name', 'reuse', 'link_code'];
const theirs = (p: URLSearchParams) => new URLSearchParams([...p].filter(([k]) => !OURS.includes(k)));
/** Same request, whether or not the user chose 不是我 (new=1) in between. */
const sameRequest = (a: URLSearchParams, b: URLSearchParams) => {
  const [x, y] = [a, b].map((p) => { const t = theirs(p); t.delete('new'); return t.toString(); });
  return x === y;
};

/** The consent page. login: Google still has to say who this is. Otherwise: nickname, link code, or the account this browser used. */
function askPage(res: ServerResponse, p: URLSearchParams, agent: string, o: { login: boolean; known?: Known; bad?: 'name' | 'code' }) {
  const url = `${esc(config.publicUrl)}/oauth/authorize`;
  const form = (inner: string, action = url) => `<form method="post" action="${action}">${
    [...theirs(p)].map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('')}${inner}</form>`;
  const codeBox = (title: string) => `<details name="who" class="pick"${o.bad === 'code' ? ' open' : ''}><summary>${title}</summary>
${o.bad === 'code' ? '<p><strong>連接碼不對，或已經過期。請再拿一組新的。</strong></p>' : '<p>跟原本的 Agent 說「我要接另一個 Agent」，把它給你的連接碼填在這裡，兩個 Agent 就會共用同一個帳號。</p>'}
${form(`<p><input name="link_code" required maxlength="12" placeholder="ABCD-2345" aria-label="連接碼" autocomplete="off" autocapitalize="characters" ${INPUT}></p>
<p><button class="btn">用連接碼連接</button></p>`)}</details>`;
  const again = theirs(p);
  again.set('new', '1');
  const body = o.login
    ? `${form('<p><button class="btn">同意，用 Google 帳號繼續</button></p>', `${esc(config.publicUrl)}/oauth/google`)}
${codeBox('改用連接碼')}`
    : o.known
      ? `${form(`<p>你之前在這個瀏覽器用「${esc(o.known.display_name)}」連接過，這次沿用同一個身分。</p><input type="hidden" name="reuse" value="1">
<p><button class="btn">同意並連接</button></p>`)}
${codeBox('我已經用別的 Agent 連過')}
<p><a href="${url}?${esc(again.toString())}">不是我，用新的暱稱</a></p>`
      : `<h2>你接過 Pal-Bridge 嗎？</h2>
<div class="picks"><details name="who" class="pick"${o.bad === 'name' ? ' open' : ''}><summary>第一次使用</summary>
${o.bad === 'name' ? '<p><strong>暱稱要 1～20 個字、一行、不能有網址。</strong></p>' : ''}
${form(`<p><input name="name" required maxlength="20" placeholder="朋友怎麼叫你" aria-label="暱稱" autocomplete="nickname" ${INPUT}></p>
<p><button class="btn">同意並連接</button></p>`)}</details>
${codeBox('已經接過別的 Agent')}</div>`;
  page(res, 200, '連接 Pal-Bridge', `<style>.picks{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));align-items:start;margin-bottom:16px}
.pick{border:1.5px solid var(--line);border-radius:12px;background:var(--box);padding:0 14px}.pick[open]{border-color:var(--accent)}
.pick summary{cursor:pointer;font-weight:700;padding:14px 0}.pick input{width:100%}</style>
<h1>連接 Pal-Bridge</h1>
<p>你的 AI 助理想連接 Pal-Bridge，跟朋友的 AI 助理傳訊息、約時間。行事曆只會交出你哪些時段有事，不會交出內容。</p>
<p>正在要求授權:${agent}。不認得就別同意——同意後它就能用你的身分連上你的帳號。</p>
${body}
<p style="margin-top:16px"><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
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

  if (path === '/oauth/authorize' || (path === '/oauth/google' && req.method === 'POST' && googleOn())) {
    // A form posted from another site (CSRF) never creates an account or a code. Fail closed on a missing Origin too:
    // our own form always sends it (referrer-policy same-origin, see web.ts), so no Origin means not our form.
    const origin = req.headers.origin;
    if (req.method === 'POST' && origin !== new URL(config.publicUrl).origin) {
      page(res, 403, '授權失敗', '<h1>這個連接請求無效</h1>');
      return true;
    }
    const p = req.method === 'POST' ? new URLSearchParams(await body(req)) : url.searchParams;
    const ask = await checkRequest(res, p);
    if (!ask) return true;
    if (path === '/oauth/google') { startGoogle(res, theirs(p)); return true; }

    const post = req.method === 'POST';
    // Only a login for this very request counts, not one left over from connecting another Agent.
    const login = googleOn() ? loginOf(req) : undefined;
    const sub = login && sameRequest(new URLSearchParams(login.params), p) ? login.sub : null;
    const linkCode = post ? p.get('link_code') : null;
    // With Google on, the cookie only lets an account from before it add its Google login.
    const cookieUser = p.get('new') ? undefined : browserUser(req);
    const known = googleOn() && (!sub || cookieUser?.google_sub) ? undefined : cookieUser;
    const name = shortText(p.get('name') ?? '');

    let userId: string | undefined;
    if (linkCode) {
      userId = redeemLinkCode(linkCode, Date.now())?.id; // from an Agent already connected: this one joins the same account
      if (userId && sub) addGoogle(userId, sub);
    } else if (post && known && p.get('reuse')) {
      userId = known.id;
      if (sub) addGoogle(userId, sub);
    } else if (post && name && (sub || !googleOn())) {
      userId = (sub && userOfGoogle(sub)?.id) || createUser(name, sub).id;
    }
    if (!userId) {
      askPage(res, p, ask.agent, { login: googleOn() && !sub, known, bad: linkCode ? 'code' : post && !known && p.has('name') ? 'name' : undefined });
      return true;
    }
    if (sub) db.prepare('DELETE FROM oauth_logins WHERE id = ?').run(login!.id);
    // Not for a link code: the cookie would let this browser back in after the user disconnected that Agent.
    if (!linkCode && !googleOn()) rememberBrowser(res, userId);
    ask.grant(userId);
    return true;
  }

  if (path === '/oauth/google/callback' && req.method === 'GET' && googleOn()) {
    // state must be this browser's own login: otherwise someone could finish their login in another person's browser.
    const login = loginOf(req);
    if (!login || login.sub || url.searchParams.get('state') !== login.id) {
      page(res, 400, '登入失敗', '<h1>登入沒有完成</h1><p>請回到你的 Agent 再連接一次。</p>');
      return true;
    }
    const p = new URLSearchParams(login.params);
    const code = url.searchParams.get('code');
    const sub = code ? await googleSub(code) : null;
    if (!sub) {
      page(res, 400, '登入失敗', `<h1>登入沒有完成</h1><p><a class="btn" href="${esc(config.publicUrl)}/oauth/authorize?${esc(login.params)}">再試一次</a></p>`);
      return true;
    }
    const ask = await checkRequest(res, p);
    if (!ask) return true;
    const user = userOfGoogle(sub);
    if (user) {
      db.prepare('DELETE FROM oauth_logins WHERE id = ?').run(login.id);
      ask.grant(user.id); // consent was given on the page before Google
      return true;
    }
    db.prepare('UPDATE oauth_logins SET sub = ? WHERE id = ?').run(sub, login.id);
    const known = p.get('new') ? undefined : browserUser(req);
    askPage(res, p, ask.agent, { login: false, known: known?.google_sub ? undefined : known });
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
