// End-to-end self test: real server on a temp DB, flows 1-2 of SCOPE.md Alpha, plus privacy checks.
// npm test
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { taipeiDate } from './time.ts';

async function startServer(port: number, env: Record<string, string>) {
  const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'src/server.ts'], {
    env: { ...process.env, PORT: String(port), DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-')), 't.db'), PUBLIC_URL: `http://localhost:${port}`, ...env },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise<void>((ok) => child.stdout!.on('data', (d) => String(d).includes('listening') && ok()));
  return child;
}

const PORT = 3911;
const BASE = `http://localhost:${PORT}`;
const server = await startServer(PORT, { DEV_LOGIN: '1', MIN_CIRCLE_SIZE: '3' });
const seen: string[] = []; // every tool output, for the privacy sweep

async function login(name: string, invite = '', rekey = false) {
  const html = await (await fetch(`${BASE}/auth/dev?name=${encodeURIComponent(name)}&invite=${invite}&rekey=${rekey ? 1 : 0}`)).text();
  return { html, key: html.match(/hc_[\w-]+/)?.[0] };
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

  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, false);
  const b = await login('Bella', invite);
  assert.ok(b.key);
  assert.match(b.html, /已加入「週末吃飯團」/);
  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, false, '2 < MIN_CIRCLE_SIZE');
  const c = await login('Chris', invite);
  assert.equal((await callA('get_my_circles')).data.circles[0].matching_started, true, '3 people: matching starts');

  // Re-login keeps the existing key (does not break the connector already in Muse).
  const bAgain = await login('Bella', invite);
  assert.equal(bAgain.key, undefined);
  const callB = await mcp(b.key!);
  assert.equal((await callB('get_my_circles')).data.circles.length, 1);
  // Rekey on request: old key stops working.
  const bNew = await login('Bella', '', true);
  assert.ok(bNew.key && bNew.key !== b.key);
  assert.equal((await fetch(`${BASE}/mcp?key=${b.key}`, { method: 'POST' })).status, 401, 'old key revoked');

  assert.equal((await fetch(`${BASE}/join/nope`)).status, 404);
  for (const p of ['privacy', 'terms']) assert.match(await (await fetch(`${BASE}/${p}`)).text(), /最後更新/);
  assert.equal((await fetch(`${BASE}/auth/callback?state=x.y.0&code=z`)).status, 400, 'state without matching cookie is rejected');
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
  assert.equal((await callC('list_my_wishes')).data.wishes.length, 0, 'wishes are private to their owner');
  assert.ok((await callC('remove_wish', { wish_id: wish.data.wish.id })).error, "cannot remove someone else's wish");
  assert.equal((await callA('remove_wish', { wish_id: wish.data.wish.id })).error, null);
  assert.equal((await callA('list_my_wishes')).data.wishes.length, 0);

  // S4/S5 tools are wired (lifecycle itself is covered by engine.test.ts).
  assert.deepEqual((await callA('get_updates')).data.updates, []);
  assert.ok(Array.isArray((await callC('browse_options')).data.options));
  assert.ok((await callA('respond_to_proposal', { proposal_id: 'nope', answer: 'join' })).error);
  assert.ok((await callA('start_option', { option_id: 'bogus' })).error);
  assert.deepEqual((await callA('list_my_plans')).data.plans, []);
  assert.ok((await callA('withdraw_from_plan', { proposal_id: 'nope' })).error);

  // --- Privacy sweep over everything any tool returned ---
  const all = seen.join('\n');
  for (const name of ['Alan', 'Bella', 'Chris']) assert.ok(!all.includes(name), `no tool output contains a member name (${name})`);
  for (const word of ['member', 'count', 'seed', 'skip']) assert.ok(!all.toLowerCase().includes(word), `no output mentions "${word}"`);
  assert.ok(!/"n"\s*:/.test(all), 'raw member count never leaves');

  // Dev login is off unless DEV_LOGIN=1.
  const prod = await startServer(PORT + 1, {});
  assert.equal((await fetch(`http://localhost:${PORT + 1}/auth/dev?name=x`)).status, 404);
  prod.kill();

  console.log('ALL OK');
} finally {
  server.kill();
}
