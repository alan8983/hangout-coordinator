// Engine test with a controllable clock: flows 3-4 of SCOPE.md Alpha + privacy rules.
// Runs in-process on a temp DB with Alpha timings.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-engine-')), 't.db'),
  MIN_CIRCLE_SIZE: '3', LEAD_MIN_HOURS: '2', LEAD_MAX_DAYS: '7', REPLY_WINDOW_HOURS: '2',
  REPLY_BEFORE_EVENT_HOURS: '1', COOLDOWN_MINUTES: '10', WEEKLY_PUSH_CAP: '2',
});
const { db } = await import('./db.ts');
const { createUser } = await import('./auth.ts');
const E = await import('./engine.ts');

const MIN = 60e3;
const T0 = Date.parse('2026-12-14T10:00:00+08:00'); // Monday 10:00 Taipei
const NAMES = ['Alan', 'Bella', 'Chris', 'Dora', 'Evan', 'Fay', 'Gus'];
const u = Object.fromEntries(NAMES.map((n) => [n, createUser(n).id]));
const outputs: string[] = []; // everything shown to users, for the privacy sweep

function circle(...members: string[]) {
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO circles (id, name, invite_token) VALUES (?, 'c', ?)").run(id, id);
  for (const m of members) db.prepare('INSERT INTO memberships (circle_id, user_id) VALUES (?, ?)').run(id, u[m]);
  return id;
}
const free = (who: string, date: string, slot: string, level = 'passive') =>
  db.prepare('INSERT INTO availability (user_id, date, slot, level) VALUES (?, ?, ?, ?)').run(u[who], date, slot, level);
function wish(who: string, text: string, min: number, max: number, level: string, place: string | null = null) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO wishes (id, user_id, text, place, min_people, max_people, level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, u[who], text, place, min, max, level, new Date().toISOString());
  return id;
}
function updates(who: string, now: number) {
  const r = E.updatesFor(u[who], now);
  outputs.push(JSON.stringify(r));
  return r;
}
const forProposal = (who: string, now: number, pid: string) => updates(who, now).filter((x) => x.proposal.proposal_id === pid);
const proposalsAt = (date: string, slot: string) =>
  db.prepare('SELECT id, status FROM proposals WHERE date = ? AND slot = ?').all(date, slot) as { id: string; status: string }[];
const join_ = (who: string, pid: string, now: number) => assert.equal(E.respond(u[who], pid, 'join', now), null);

circle('Alan', 'Bella', 'Chris', 'Dora');

// --- Flow 3+4: seed wish -> proposal -> accept -> cooling -> confirmed, over max ---
for (const p of ['Alan', 'Bella', 'Chris', 'Dora']) free(p, '2026-12-15', 'dinner');
const dune = wish('Alan', '看沙丘 3', 3, 3, 'active', '信義威秀');
E.tick(T0);
const [p1] = proposalsAt('2026-12-15', 'dinner');
assert.ok(p1, 'seed wish creates a proposal');

const views = Object.fromEntries(['Alan', 'Bella', 'Chris', 'Dora'].map((n) => [n, forProposal(n, T0, p1.id)]));
for (const n of ['Bella', 'Chris', 'Dora']) {
  assert.equal(views[n].length, 1);
  assert.deepEqual(
    { ...views[n][0], update_id: 'x' }, { ...views.Alan[0], update_id: 'x' },
    'the seed gets exactly the same thing as everyone else',
  );
}
assert.equal(views.Alan[0].proposal.status, 'awaiting_reply');
assert.equal(views.Alan[0].proposal.place, '信義威秀');

join_('Bella', p1.id, T0 + 1 * MIN);
join_('Chris', p1.id, T0 + 1 * MIN);
assert.equal(E.respond(u.Dora, p1.id, 'skip', T0 + 2 * MIN), null);
assert.equal(forProposal('Dora', T0 + 2 * MIN, p1.id)[0].proposal.status, 'skipped');
assert.equal(forProposal('Bella', T0 + 2 * MIN, p1.id)[0].proposal.status, 'going');
join_('Alan', p1.id, T0 + 3 * MIN); // reaches min 3 -> cooling
assert.equal(proposalsAt('2026-12-15', 'dinner')[0].status, 'cooling');
join_('Dora', p1.id, T0 + 5 * MIN); // changes mind during cooling: still counts
E.tick(T0 + 8 * MIN);
assert.equal(proposalsAt('2026-12-15', 'dinner')[0].status, 'cooling', 'cooling lasts COOLDOWN_MINUTES');
E.tick(T0 + 14 * MIN);
assert.equal(proposalsAt('2026-12-15', 'dinner')[0].status, 'confirmed');

const bConfirmed = forProposal('Bella', T0 + 14 * MIN, p1.id).find((x) => x.kind === 'confirmed')!;
assert.deepEqual(bConfirmed.proposal.going_with, ['Alan', 'Chris'], 'names revealed after confirmation, to people going');
assert.match(bConfirmed.message, /成團了！.*Alan、Chris.*私人事件，不要加來賓/);
const dAll = forProposal('Dora', T0 + 14 * MIN, p1.id);
assert.equal(dAll.at(-1)!.kind, 'no_match', 'over max: last to accept is cut');
assert.equal(dAll.at(-1)!.message, '「看沙丘 3」這次時間沒對上。');
assert.ok(!JSON.stringify(dAll).match(/Alan|Bella|Chris/), 'the person cut never learns who went');
assert.equal((db.prepare('SELECT active FROM wishes WHERE id = ?').get(dune) as { active: number }).active, 0, 'fulfilled wish retires');
assert.ok(E.respond(u.Bella, p1.id, 'skip', T0 + 15 * MIN), 'closed proposals reject replies');

// --- Lead time: nothing starting sooner than LEAD_MIN_HOURS ---
for (const p of ['Alan', 'Bella', 'Chris']) free(p, '2026-12-14', 'lunch'); // 12:00, now 10:30
wish('Bella', '吃拉麵', 2, 4, 'active');
E.tick(T0 + 30 * MIN);
assert.equal(proposalsAt('2026-12-14', 'lunch').length, 0, 'too soon');

// --- Expiry: nobody replies -> "這次時間沒對上" for everyone ---
for (const p of ['Alan', 'Bella', 'Chris']) free(p, '2026-12-16', 'night');
const tE = T0 + 60 * MIN;
E.tick(tE);
const [p2] = proposalsAt('2026-12-16', 'night');
assert.ok(p2, 'ramen proposal at the next shared free slot');
E.tick(tE + 121 * MIN);
assert.equal(proposalsAt('2026-12-16', 'night')[0].status, 'expired');
for (const n of ['Alan', 'Bella', 'Chris']) {
  assert.equal(forProposal(n, tE + 121 * MIN, p2.id).at(-1)!.message, '「吃拉麵」這次時間沒對上。');
}

// --- Weekly push cap: Chris was pushed twice as non-seed -> skipped now; the seed is exempt ---
const tC = tE + 130 * MIN;
for (const p of ['Alan', 'Chris', 'Dora']) free(p, '2026-12-17', 'dinner');
db.prepare("DELETE FROM availability WHERE user_id = ? AND date = '2026-12-16'").run(u.Alan); // Alan re-uploaded: busy now
wish('Alan', '吃火鍋', 2, 4, 'active');
E.tick(tC);
const [p3] = proposalsAt('2026-12-17', 'dinner');
assert.ok(p3);
assert.equal(forProposal('Chris', tC, p3.id).length, 0, 'cap reached: not pushed');
assert.equal(forProposal('Dora', tC, p3.id).length, 1);

// --- One pending proposal per person per slot ---
wish('Dora', '唱歌', 2, 4, 'active');
E.tick(tC + MIN);
assert.equal(proposalsAt('2026-12-17', 'dinner').length, 1, 'Dora is already holding that slot');

// --- Passive only: never pushed, shown on request, then started by the asker ---
circle('Evan', 'Fay', 'Gus');
free('Evan', '2026-12-19', 'afternoon');
free('Fay', '2026-12-19', 'afternoon');
wish('Evan', '看展', 2, 4, 'passive');
E.tick(tC + 2 * MIN);
assert.equal(proposalsAt('2026-12-19', 'afternoon').length, 0, 'passive-only match waits');
const options = E.browse(u.Fay, tC + 2 * MIN);
outputs.push(JSON.stringify(options));
const opt = options.find((o) => o.activity === '看展')!;
assert.ok(opt, 'browse finds it');
const started = E.startOption(u.Fay, opt.option_id, tC + 3 * MIN);
assert.ok(started.proposal_id);
assert.equal(forProposal('Evan', tC + 3 * MIN, started.proposal_id!).length, 1);
assert.deepEqual(
  { ...forProposal('Fay', tC + 3 * MIN, started.proposal_id!)[0], update_id: 'x' },
  { ...forProposal('Evan', tC + 3 * MIN, started.proposal_id!)[0], update_id: 'x' },
  'whoever started it is not visible',
);
assert.equal(updates('Gus', tC + 3 * MIN).length, 0, 'Gus is not free then');
assert.ok(E.startOption(u.Gus, opt.option_id, tC + 3 * MIN).error, 'cannot start an option for a slot you are not free');
assert.ok(E.startOption(u.Alan, opt.option_id, tC + 3 * MIN).error, 'cannot use another circle\'s option');

// --- Privacy sweep over everything any user was shown ---
const all = outputs.join('\n');
for (const w of ['seed', 'score', 'count', 'member', 'skip"', 'hidden', 'user_id']) assert.ok(!all.includes(w), `nothing shows "${w}"`);
const preConfirm = outputs.filter((o) => !o.includes('"status":"confirmed"')).join('\n');
for (const n of NAMES) assert.ok(!preConfirm.includes(n), `no names before confirmation (${n})`);

console.log('ENGINE OK');
