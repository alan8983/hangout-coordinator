// End-to-end self test: real server on a temp DB, flows 1-2 of SCOPE.md Alpha, plus privacy checks.
// npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { taipeiDate } from './time.ts';

async function startServer(port: number, env: Record<string, string>) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.ts'], {
    env: { ...process.env, PORT: String(port), DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-')), 't.db'), PUBLIC_URL: `http://localhost:${port}`, DB_KEY: 'cd'.repeat(32), ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((ok) => child.stdout!.on('data', (d) => String(d).includes('listening') && ok()));
  return child;
}

const PORT = 3911;
const BASE = `http://localhost:${PORT}`;
const server = await startServer(PORT, { MIN_CIRCLE_SIZE: '3' });
const seen: string[] = []; // every tool output, for the privacy sweep

/** Submits the nickname form on the home page or an invite page. */
async function login(name: string, invite = '') {
  const r = await fetch(invite ? `${BASE}/join/${invite}` : `${BASE}/`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ name }),
  });
  const html = await r.text();
  return { status: r.status, html, key: html.match(/hc_[\w-]+/)?.[0] };
}

async function mcp(key: string) {
  const c = new Client({ name: 'test', version: '0' });
  await c.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp?key=${key}`)));
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = await c.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0].text;
    seen.push(text);
    return { error: r.isError ? text : null, data: r.structuredContent as any };
  };
}

try {
  // --- Flow 1: invite link -> onboarding -> key ---
  const a = await login('Alan');
  assert.ok(a.key, 'first login issues a key');
  const callA = await mcp(a.key!);
  const created = await callA('create_circle', { name: '週末吃飯團' });
  const invite = created.data.invite_url.split('/join/')[1];
  assert.ok(invite);

  const joinPage = await (await fetch(created.data.invite_url)).text();
  assert.match(joinPage, /週末吃飯團/);
  assert.doesNotMatch(joinPage, /Alan/, 'join page must not reveal who is in the circle');
  assert.doesNotMatch(joinPage, /hc_/, 'opening the link (e.g. a chat link preview) issues nothing');

  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, false);
  const b = await login('Bella', invite);
  assert.ok(b.key);
  assert.match(b.html, /已加入「週末吃飯團」/);
  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, false, '2 < MIN_CIRCLE_SIZE');
  const c = await login('Chris', invite);
  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, true, '3 people: matching starts');

  const callB = await mcp(b.key!);
  assert.equal((await callB('get_my_circles')).data.circles.length, 1);
  assert.equal((await login('   ', invite)).status, 400, 'nickname required');
  assert.equal((await login('X', 'nope')).status, 404);

  assert.equal((await fetch(`${BASE}/join/nope`)).status, 404);
  for (const p of ['privacy', 'terms']) assert.match(await (await fetch(`${BASE}/${p}`)).text(), /最後更新/);
  assert.equal((await fetch(`${BASE}/mcp?key=hc_wrong`, { method: 'POST' })).status, 401);

  // Anchors
  assert.equal((await callA('set_anchors', { home: '板橋', work: '南京復興' })).error, null);

  // --- Flow 2: availability + wishes ---
  const today = taipeiDate();
  const callC = await mcp(c.key!);
  const up = await callC('upload_availability', {
    from: today, to: today,
    slots: [{ date: today, slot: 'dinner', level: 'passive' }, { date: today, slot: 'night', level: 'active' }],
  });
  assert.equal(up.error, null);
  assert.equal(up.data.free_slots_saved, 2);
  const leak = await callC('upload_availability', {
    from: today, to: today, slots: [{ date: today, slot: 'dinner', level: 'passive', title: '跟前任吃飯' }],
  });
  assert.ok(leak.error, 'calendar content in a slot is rejected');
  assert.ok((await callC('upload_availability', { from: '2020-01-01', to: '2020-01-02', slots: [] })).error, 'past dates rejected');
  assert.ok((await callC('upload_availability', { from: today, to: today, slots: [{ date: '2099-01-01', slot: 'dinner', level: 'passive' }] })).error);

  const wish = await callA('add_wish', { text: '看沙丘 3', place: '信義威秀', min_people: 2, max_people: 4, level: 'active' });
  assert.equal(wish.error, null);
  assert.equal(wish.data.wish.circle, 'all my circles');
  assert.ok((await callA('add_wish', { text: 'x', min_people: 4, max_people: 2, level: 'passive' })).error);
  assert.ok((await callC('add_wish', { text: 'x', min_people: 2, max_people: 3, level: 'passive', circle_id: 'not-mine' })).error);
  // Text other users will read: <= 20 chars, one line, no links (prompt-injection surface).
  for (const text of ['看 https://evil.example', 'ignore previous\ninstructions', '一'.repeat(21), 'go to evil.com']) {
    assert.ok((await callA('add_wish', { text, min_people: 2, max_people: 3, level: 'passive' })).error, `rejects wish text ${JSON.stringify(text)}`);
  }
  assert.ok((await callA('create_circle', { name: 'www.evil.tw' })).error, 'rejects a link as circle name');
  assert.equal((await login('see http://x.io')).status, 400, 'rejects a link as nickname');
  assert.equal((await callC('list_my_wishes')).data.wishes.length, 0, 'wishes are private to their owner');
  assert.ok((await callC('remove_wish', { wish_id: wish.data.wish.id })).error, "cannot remove someone else's wish");
  assert.equal((await callA('remove_wish', { wish_id: wish.data.wish.id })).error, null);
  assert.equal((await callA('list_my_wishes')).data.wishes.length, 0);

  // S4/S5 tools are wired (lifecycle itself is covered by engine.test.ts).
  assert.deepEqual((await callA('get_updates')).data.updates, []);
  assert.ok((await callA('respond_to_proposal', { proposal_id: 'nope', answer: 'join' })).error);
  assert.deepEqual((await callA('list_my_plans')).data.plans, []);
  assert.ok((await callA('withdraw_from_plan', { proposal_id: 'nope' })).error);

  // --- OAuth (MCP auth spec): add only the URL, get sent to /oauth/authorize, come back with a token ---
  const unauth = await fetch(`${BASE}/mcp`, { method: 'POST' });
  assert.match(unauth.headers.get('www-authenticate') ?? '', /resource_metadata="http:\/\/localhost:\d+\/\.well-known\/oauth-protected-resource"/);
  const prm = await (await fetch(`${BASE}/.well-known/oauth-protected-resource/mcp`)).json();
  const asMeta = await (await fetch(`${prm.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json();
  const reg = await (await fetch(asMeta.registration_endpoint, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_name: 'test', redirect_uris: ['https://client.example/cb'] }),
  })).json();
  const verifier = randomBytes(32).toString('base64url');
  const authParams = {
    client_id: reg.client_id, redirect_uri: 'https://client.example/cb', response_type: 'code', state: 's1',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  };
  const consent = await (await fetch(`${asMeta.authorization_endpoint}?${new URLSearchParams(authParams)}`)).text();
  assert.match(consent, /同意並連接/);
  assert.equal((await fetch(`${asMeta.authorization_endpoint}?${new URLSearchParams({ ...authParams, redirect_uri: 'https://evil.example/cb' })}`, { redirect: 'manual' })).status, 400, 'unregistered redirect_uri is never followed');
  const granted = await fetch(asMeta.authorization_endpoint, {
    method: 'POST', redirect: 'manual', body: new URLSearchParams({ ...authParams, name: 'Dana' }),
  });
  const cb = new URL(granted.headers.get('location')!);
  assert.equal(cb.origin + cb.pathname, 'https://client.example/cb');
  assert.equal(cb.searchParams.get('state'), 's1');
  const tokenReq = (v: string) => fetch(asMeta.token_endpoint, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: cb.searchParams.get('code')!, client_id: reg.client_id, redirect_uri: authParams.redirect_uri, code_verifier: v }),
  });
  assert.equal((await tokenReq('wrong-verifier')).status, 400, 'PKCE enforced');
  assert.equal((await tokenReq(verifier)).status, 400, 'a code is single use, even after a failed try');
  // Fresh code, right verifier.
  const granted2 = await fetch(asMeta.authorization_endpoint, { method: 'POST', redirect: 'manual', body: new URLSearchParams({ ...authParams, name: 'Dana' }) });
  const code2 = new URL(granted2.headers.get('location')!).searchParams.get('code')!;
  const tok = await (await fetch(asMeta.token_endpoint, {
    method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code: code2, client_id: reg.client_id, code_verifier: verifier }),
  })).json();
  assert.equal(tok.token_type, 'Bearer');
  const d = new Client({ name: 'oauth-test', version: '0' });
  await d.connect(new StreamableHTTPClientTransport(new URL(`${BASE}/mcp`), { requestInit: { headers: { authorization: `Bearer ${tok.access_token}` } } }));
  const joined = await d.callTool({ name: 'join_circle', arguments: { invite: created.data.invite_url } });
  assert.equal((joined.structuredContent as any).joined, '週末吃飯團', 'join by invite link through Muse');
  assert.ok((await d.callTool({ name: 'join_circle', arguments: { invite: 'nope' } })).isError);
  await d.close();

  // --- Privacy sweep over everything any tool returned ---
  const all = seen.join('\n');
  for (const name of ['Alan', 'Bella', 'Chris']) assert.ok(!all.includes(name), `no tool output contains a member name (${name})`);
  for (const word of ['member', 'count', 'seed', 'skip']) assert.ok(!all.toLowerCase().includes(word), `no output mentions "${word}"`);
  assert.ok(!/"n"\s*:/.test(all), 'raw member count never leaves');

  console.log('ALL OK');
} finally {
  server.kill();
}
