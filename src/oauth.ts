// MCP authorization (spec 2025-06-18 / 2025-11-25): this server is its own OAuth 2.1 authorization server.
// The client (Muse) adds only the /mcp URL, gets a 401 pointing here, registers itself, sends the user to
// /oauth/authorize, then trades the code (PKCE S256) for an access token. The token is the user's API key,
// so /mcp auth is unchanged.
// Alpha: the authorize page asks only for a nickname, no account login. Official launch: real login here.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { config } from './config.ts';
import { db } from './db.ts';
import { createUser, issueKey } from './auth.ts';
import { page } from './web.ts';

db.exec(`
CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, redirect_uris TEXT NOT NULL, name TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS oauth_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id),
  redirect_uri TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL);
`);

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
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

/** Registered redirect URIs for a client: dynamic registration, or a Client ID Metadata Document (client_id is a URL). */
async function redirectUris(clientId: string): Promise<string[] | null> {
  const row = db.prepare('SELECT redirect_uris FROM oauth_clients WHERE client_id = ?').get(clientId) as { redirect_uris: string } | undefined;
  if (row) return JSON.parse(row.redirect_uris);
  if (!clientId.startsWith('https://')) return null;
  try {
    const doc = (await (await fetch(clientId, { signal: AbortSignal.timeout(5000) })).json()) as { redirect_uris?: string[] };
    return Array.isArray(doc.redirect_uris) ? doc.redirect_uris : null;
  } catch { return null; }
}

/** Returns true if it handled the request. */
export async function handleOAuth(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const path = url.pathname;
  if (!path.startsWith('/.well-known/') && !path.startsWith('/oauth/')) return false;
  // ponytail: spike logging, to see exactly what Muse does. Remove once the flow is known.
  console.log('oauth', req.method, path, [...url.searchParams.keys()].join(','), req.headers['user-agent'] ?? '');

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
    if (!uris.length) { json(res, 400, { error: 'invalid_redirect_uri' }); return true; }
    const clientId = 'hcc_' + randomBytes(16).toString('base64url');
    db.prepare('INSERT INTO oauth_clients (client_id, redirect_uris, name) VALUES (?, ?, ?)').run(clientId, JSON.stringify(uris), meta.client_name ?? null);
    // Public client with PKCE: no secret.
    json(res, 201, { client_id: clientId, redirect_uris: uris, client_name: meta.client_name, token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code'], response_types: ['code'] });
    return true;
  }

  if (path === '/oauth/authorize') {
    const p = req.method === 'POST' ? new URLSearchParams(await body(req)) : url.searchParams;
    const clientId = p.get('client_id') ?? '';
    const redirectUri = p.get('redirect_uri') ?? '';
    const challenge = p.get('code_challenge') ?? '';
    const uris = await redirectUris(clientId);
    // Never redirect to an unregistered URI: show the error here instead.
    if (!uris || !uris.includes(redirectUri)) { page(res, 400, '授權失敗', '<h1>這個連接請求無效</h1><p>請回到 Muse 重新新增 connector。</p>'); return true; }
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

    const name = (p.get('name') ?? '').trim().slice(0, 20);
    if (req.method !== 'POST' || !name) {
      const hidden = [...p].filter(([k]) => k !== 'name').map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`).join('');
      page(res, 200, '連接聚會協調站', `<h1>連接聚會協調站</h1>
<p>你的 Muse 想連接聚會協調站，替你配對跟朋友的聚會時間。協調站只會收到你的粗時段空檔，不會看到行事曆內容。</p>
<form method="post" action="${esc(config.publicUrl)}/oauth/authorize">${hidden}
<p><input name="name" required maxlength="20" placeholder="朋友怎麼叫你" autocomplete="nickname"
 style="font:inherit;padding:10px;border:1px solid var(--line);border-radius:8px;background:var(--box);color:var(--fg)"></p>
<p><button class="btn">同意並連接</button></p></form>
<p><a href="${esc(config.publicUrl)}/privacy">隱私權政策</a> · <a href="${esc(config.publicUrl)}/terms">服務條款</a></p>`);
      return true;
    }
    // ponytail: no login, so every authorization is a new account. A real login (Meta) replaces this before launch.
    const user = createUser(name);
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
    // No expiry, no refresh token: same lifetime as an API key. Revoke = rekey.
    json(res, 200, { access_token: issueKey(row.user_id), token_type: 'Bearer' });
    return true;
  }

  return false;
}
