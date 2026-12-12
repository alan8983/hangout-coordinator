// Engine test with a controllable clock: flows 3-4 of SCOPE.md Alpha + privacy rules.
// Runs in-process on a temp DB with Alpha timings.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-engine-')), 't.db'), DB_KEY: 'ab'.repeat(32),
  MIN_CIRCLE_SIZE: '3', LEAD_MIN_HOURS: '2', LEAD_MAX_DAYS: '7', REPLY_WINDOW_HOURS: '2',
  REPLY_BEFORE_EVENT_HOURS: '1', COOLDOWN_MINUTES: '10', WEEKLY_PUSH_CAP: '2', MATCH_DELAY_MAX_MINUTES: '0',
});
const { db } = await import('./db.ts');
const { createUser } = await import('./auth.ts');
const E = await import('./engine.ts');

const MIN = 60e3;
const T0 = Date.parse('2026-12-14T10:00:00+08:00'); // Monday 10:00 Taipei
const NAMES = ['Alan', 'Bella', 'Chris', 'Dora', 'Evan', 'Fay', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kai', 'Leo', 'Mia', 'Nina', 'Owen', 'Pia',
  'Quin', 'Rex', 'Sol', 'Tom', 'Una', 'Vera', 'Wen', 'Xavi', 'Yuki', 'Zoe', 'Ada', 'Bram', 'Cleo', 'Dex', 'Eli'];
const u = Object.fromEntries(NAMES.map((n) => [n, createUser(n).id]));
const outputs: string[] = []; // everything shown to users, for the privacy sweep

function circle(...members: string[]) {
  const id = crypto.randomUUID();
  db.prepare("INSERT INTO circles (id, name, invite_token) VALUES (?, 'c', ?)").run(id, id);
  for (const m of members) db.prepare('INSERT INTO memberships (circle_id, user_id) VALUES (?, ?)').run(id, u[m]);
  return id;
}
// free(who, date, slot) makes exactly that day free: the weekday+slot goes into the weekly template and every other
// day with the same weekday+slot is marked busy, as if the Agent had read the calendar through 12/28.
const freed = new Map<string, Set<string>>();
function sync(who: string) {
  const id = u[who], keys = freed.get(who) ?? new Set<string>();
  const cells = [...keys].map((k) => k.split('|'));
  db.prepare('DELETE FROM templates WHERE user_id = ?').run(id);
  db.prepare('DELETE FROM busy WHERE user_id = ?').run(id);
  for (const [date, slot] of cells) db.prepare('INSERT OR IGNORE INTO templates (user_id, weekday, slot) VALUES (?, ?, ?)').run(id, new Date(date).getUTCDay(), slot);
  for (let d = Date.parse('2026-12-13'); d <= Date.parse('2026-12-28'); d += 86400e3) {
    const date = new Date(d).toISOString().slice(0, 10);
    for (const [fd, slot] of cells) {
      if (new Date(fd).getUTCDay() === new Date(date).getUTCDay() && !keys.has(`${date}|${slot}`)) {
        db.prepare('INSERT OR IGNORE INTO busy (user_id, date, slot) VALUES (?, ?, ?)').run(id, date, slot);
      }
    }
  }
  db.prepare("UPDATE users SET checked_through = '2026-12-28', last_polled_at = '2099-01-01T00:00:00.000Z' WHERE id = ?").run(id);
}
function free(who: string, date: string, slot: string, level = 'passive') {
  freed.set(who, (freed.get(who) ?? new Set()).add(`${date}|${slot}`));
  if (level === 'active') db.prepare('INSERT OR IGNORE INTO very_free (user_id, date, slot) VALUES (?, ?, ?)').run(u[who], date, slot);
  sync(who);
}
/** The calendar now has something there. */
function unfree(who: string, date: string, slot: string) {
  freed.get(who)?.delete(`${date}|${slot}`);
  sync(who);
}
function wish(who: string, text: string, min: number, max: number, level: string, place: string | null = null) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO wishes (id, user_id, text, place, min_people, max_people, level, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, u[who], text, place, min, max, level, new Date(T0).toISOString());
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
const dEarly = forProposal('Dora', T0 + 14 * MIN, p1.id);
assert.equal(dEarly.at(-1)!.kind, 'proposal', 'over max: the person cut hears nothing yet...');
assert.equal(dEarly.at(-1)!.proposal.status, 'going', '...and still looks like everyone else waiting, until the original deadline');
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
const dAll = forProposal('Dora', tE + 121 * MIN, p1.id); // p1's original deadline (12:00) has passed
assert.equal(dAll.at(-1)!.kind, 'no_match', 'over max: told at the original deadline');
assert.equal(dAll.at(-1)!.message, '「看沙丘 3」這次時間沒對上。');
assert.ok(!JSON.stringify(dAll).match(/Alan|Bella|Chris/), 'the person cut never learns who went');

// --- Weekly push cap: Chris was pushed twice as non-seed -> skipped now; the seed is exempt ---
const tC = tE + 130 * MIN;
for (const p of ['Alan', 'Chris', 'Dora']) free(p, '2026-12-17', 'dinner');
unfree('Alan', '2026-12-16', 'night'); // Alan's calendar has something there now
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

// --- Passive only: never proposed (no seed, no plan; nothing to probe) ---
circle('Evan', 'Fay', 'Gus');
free('Evan', '2026-12-19', 'afternoon');
free('Fay', '2026-12-19', 'afternoon');
free('Gus', '2026-12-19', 'morning');
wish('Evan', '看展', 2, 4, 'passive');
E.tick(tC + 2 * MIN);
assert.equal(proposalsAt('2026-12-19', 'afternoon').length, 0, 'passive-only match is left empty');
assert.equal(updates('Fay', tC + 2 * MIN).length, 0);
db.prepare("INSERT OR IGNORE INTO busy (user_id, date, slot) VALUES (?, '2026-12-13', 'dinner')").run(u.Evan); // past days
db.prepare("INSERT OR IGNORE INTO very_free (user_id, date, slot) VALUES (?, '2026-12-13', 'dinner')").run(u.Evan);
E.tick(tC + 2 * MIN);
for (const t of ['busy', 'very_free']) {
  assert.equal((db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE date < '2026-12-14'`).get() as { n: number }).n, 0, `past ${t} marks are deleted`);
}
for (const f of [process.env.DB_PATH!, process.env.DB_PATH + '-wal']) {
  if (existsSync(f)) assert.ok(!readFileSync(f).includes('Evan'), `${f} is encrypted at rest`);
}

// --- Flow 5: drop out -> refill -> re-propose -> cancel ---
circle('Hana', 'Ivan', 'Jade', 'Kai', 'Leo');
const tS = T0 + 24 * 60 * MIN; // 12/15 10:00
const last = (who: string, now: number, pid: string) => forProposal(who, now, pid).at(-1)!;
const confirm = (pid: string, people: string[], t: number) => {
  for (const p of people) join_(p, pid, t);
  E.tick(t + 11 * MIN);
  assert.equal(last(people[0], t + 11 * MIN, pid).kind, 'confirmed');
};

// A. Refill from people on the same proposal who didn't make it in.
for (const p of ['Hana', 'Ivan', 'Jade', 'Kai', 'Leo']) free(p, '2026-12-20', 'dinner');
wish('Hana', '打保齡球', 3, 3, 'active');
E.tick(tS);
const [pA] = proposalsAt('2026-12-20', 'dinner');
assert.equal(E.respond(u.Leo, pA.id, 'skip', tS + MIN), null);
confirm(pA.id, ['Ivan', 'Jade', 'Hana'], tS + MIN); // Kai doesn't reply in time
assert.equal(last('Kai', tS + 12 * MIN, pA.id).proposal.status, 'awaiting_reply', 'no early "沒對上" for people not going');
assert.equal(E.respond(u.Kai, pA.id, 'join', tS + 13 * MIN), null, 'a late join is taken silently...');
assert.equal(last('Kai', tS + 13 * MIN, pA.id).proposal.status, 'going');
assert.deepEqual(last('Hana', tS + 13 * MIN, pA.id).proposal.going_with, ['Ivan', 'Jade'], '...and does not join the plan');
assert.ok(E.withdraw(u.Kai, pA.id, tS + 13 * MIN), 'only people going can drop out');
assert.ok(E.respond(u.Hana, pA.id, 'skip', tS + 13 * MIN), 'confirmed people drop out via withdraw, not skip');

const jadeSeen = new Set(forProposal('Jade', tS + 19 * MIN, pA.id).map((x) => x.update_id));
assert.equal(E.withdraw(u.Jade, pA.id, tS + 20 * MIN), null);
const tA = tS + 20 * MIN;
assert.equal(last('Hana', tA, pA.id).message, '「打保齡球」人數有變動，現在是你和 Ivan。', 'no word on who left or why');
assert.ok(forProposal('Jade', tA, pA.id).every((x) => jadeSeen.has(x.update_id)), 'nothing new for the person who left');
const kaiNew = last('Kai', tA, pA.id);
assert.equal(kaiNew.kind, 'proposal', 'refill looks like an ordinary proposal');
assert.equal(kaiNew.proposal.status, 'awaiting_reply', 'asked again: only an explicit join brings them in');
assert.equal(forProposal('Leo', tA, pA.id).length, 1, 'someone who skipped is not asked again');
assert.deepEqual(Object.keys(kaiNew.proposal).sort(), ['activity', 'date', 'proposal_id', 'reply_by', 'slot', 'status', 'when']);
assert.equal(E.plansFor(u.Hana, tA).length, 1, 'still on the plan while refilling');
join_('Kai', pA.id, tA + MIN);
assert.deepEqual(last('Hana', tA + 2 * MIN, pA.id).proposal.going_with, ['Ivan'], 'a newcomer stays unnamed until the plan is confirmed again');
E.tick(tA + 12 * MIN);
assert.deepEqual(last('Hana', tA + 12 * MIN, pA.id).proposal.going_with, ['Ivan', 'Kai']);
assert.deepEqual(last('Kai', tA + 12 * MIN, pA.id).proposal.going_with, ['Hana', 'Ivan']);
assert.ok(!JSON.stringify(updates('Jade', tA + 12 * MIN)).includes('Kai'), 'the person who left never learns who replaced them');

// B. Nobody to refill -> re-propose something that fits the people left, same time.
for (const p of ['Hana', 'Ivan', 'Jade']) free(p, '2026-12-21', 'dinner');
wish('Ivan', '密室逃脫', 3, 4, 'active');
wish('Hana', '吃燒肉', 2, 4, 'passive');
const tB = tS + 60 * MIN;
E.tick(tB);
const [pB] = proposalsAt('2026-12-21', 'dinner');
confirm(pB.id, ['Hana', 'Ivan', 'Jade'], tB + MIN);
assert.equal(E.withdraw(u.Jade, pB.id, tB + 20 * MIN), null);
assert.equal(last('Hana', tB + 20 * MIN, pB.id).message, '「密室逃脫」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。');
const pB2 = proposalsAt('2026-12-21', 'dinner').find((p) => p.status === 'open')!;
assert.ok(pB2, 're-proposed');
for (const n of ['Hana', 'Ivan']) assert.match(last(n, tB + 20 * MIN, pB2.id).message, /一起吃晚餐/, '2 left: a meal, never one of their wishes');
assert.equal(forProposal('Jade', tB + 20 * MIN, pB2.id).length, 0);

// C. Too close to the event and too few left -> cancel.
confirm(pB2.id, ['Hana', 'Ivan'], tB + 21 * MIN);
const tLate = Date.parse('2026-12-21T17:30:00+08:00');
assert.equal(E.withdraw(u.Ivan, pB2.id, tLate), null);
const hanaC = forProposal('Hana', tLate, pB2.id);
assert.deepEqual(hanaC.map((x) => x.kind), ['cancelled'], 'superseded confirmation/change notes are hidden (the proposal itself is past the lookback)');
assert.equal(hanaC.at(-1)!.message, '「一起吃晚餐」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。');
assert.equal(proposalsAt('2026-12-21', 'dinner').filter((p) => p.status === 'open').length, 0, 'one person left: nothing to re-propose');

// --- Matching waits for 3 weekly templates; very free + meal; category filter; offline Agents ---
const tN = Date.parse('2026-12-22T10:00:00+08:00'); // Tuesday
const cM = circle('Mia', 'Nina', 'Owen', 'Pia');
free('Mia', '2026-12-23', 'dinner', 'active');
free('Nina', '2026-12-23', 'dinner');
E.tick(tN);
assert.equal(E.circleReady(cM, tN), false, 'only 2 people have a weekly template');
assert.equal(proposalsAt('2026-12-23', 'dinner').length, 0);
free('Owen', '2026-12-23', 'dinner');
free('Pia', '2026-12-23', 'dinner');
db.prepare('UPDATE users SET last_polled_at = ? WHERE id = ?').run(new Date(tN - 4 * 60 * MIN).toISOString(), u.Pia);
db.prepare("INSERT INTO interests (user_id, category, level) VALUES (?, '吃飯', 'no')").run(u.Owen);
E.tick(tN + MIN);
const [pM] = proposalsAt('2026-12-23', 'dinner');
assert.ok(pM, 'very free at dinner with no wish around: a meal');
assert.match(last('Nina', tN + MIN, pM.id).message, /一起吃晚餐/);
assert.equal(forProposal('Owen', tN + MIN, pM.id).length, 0, '"別找我" category is filtered out');
assert.equal(forProposal('Pia', tN + MIN, pM.id).length, 0, 'an Agent that stopped pulling is left out');

free('Mia', '2026-12-23', 'afternoon', 'active');
free('Nina', '2026-12-23', 'afternoon');
E.tick(tN + 2 * MIN);
assert.equal(proposalsAt('2026-12-23', 'afternoon').length, 0, 'no wish and not a meal time: left empty');

free('Mia', '2026-12-26', 'lunch', 'active');
free('Nina', '2026-12-26', 'lunch');
db.prepare("UPDATE users SET checked_through = '2026-12-24' WHERE id = ?").run(u.Nina);
E.tick(tN + 3 * MIN);
assert.equal(proposalsAt('2026-12-26', 'lunch').length, 0, 'days after the checked-through date are never matched');

// Seed cap: Mia has triggered 1; add 2 more, then a new very-free slot does nothing.
for (let i = 0; i < 2; i++) {
  const id = crypto.randomUUID();
  db.prepare(`INSERT INTO proposals (id, circle_id, activity, date, slot, min_people, max_people, status, deadline_at)
    VALUES (?, ?, 'x', '2026-12-22', 'late_night', 2, 2, 'expired', ?)`).run(id, cM, new Date(tN).toISOString());
  db.prepare("INSERT INTO proposal_members (proposal_id, user_id, is_seed, state, pushed_at) VALUES (?, ?, 1, 'invited', ?)")
    .run(id, u.Mia, new Date(tN).toISOString());
}
free('Mia', '2026-12-24', 'lunch', 'active');
free('Nina', '2026-12-24', 'lunch');
E.tick(tN + 4 * MIN);
assert.equal(proposalsAt('2026-12-24', 'lunch').length, 0, `at most ${3} seed proposals per person per week`);

// Active wishes turn passive after WISH_ACTIVE_DAYS.
const hike = wish('Owen', '爬山', 2, 4, 'active');
db.prepare('UPDATE wishes SET created_at = ? WHERE id = ?').run(new Date(tN - 15 * 24 * 60 * MIN).toISOString(), hike);
E.tick(tN + 5 * MIN);
assert.equal((db.prepare('SELECT level FROM wishes WHERE id = ?').get(hike) as { level: string }).level, 'passive');

// --- Neon review: seed seat, place before confirmation, slot lock, cooling at the deadline, per-person deadlines ---
const tQ = Date.parse('2026-12-24T10:00:00+08:00'); // Thursday; fresh proposals here close at 12:00
const sql = (q: string, ...a: unknown[]) => db.prepare(q).run(...a);
// S1: the seed keeps its seat against full-score candidates; the place is not shown to the person cut.
circle('Quin', 'Rex', 'Sol', 'Tom', 'Una');
free('Quin', '2026-12-26', 'dinner');
for (const p of ['Rex', 'Sol']) {
  free(p, '2026-12-26', 'dinner', 'active');
  sql("INSERT INTO interests (user_id, category, level) VALUES (?, '運動', 'like')", u[p]);
  sql("INSERT INTO tags (user_id, tag) VALUES (?, '匹克球')", u[p]);
  sql("INSERT INTO anchors (user_id, kind, label) VALUES (?, 'home', '板橋')", u[p]);
}
sql("INSERT INTO anchors (user_id, kind, label) VALUES (?, 'home', '內湖')", u.Quin);
const pickle = wish('Quin', '打匹克球', 2, 2, 'active');
sql(`UPDATE wishes SET category = '運動', tags = '["匹克球"]' WHERE id = ?`, pickle);
// S2: a plan that starts cooling 5 minutes before the deadline.
circle('Vera', 'Wen', 'Xavi');
for (const p of ['Vera', 'Wen', 'Xavi']) free(p, '2026-12-27', 'lunch');
wish('Vera', '吃早午餐', 2, 2, 'active');
// S3: a refill asks again only who is free; the others keep their own deadline.
circle('Yuki', 'Zoe', 'Ada', 'Bram');
for (const p of ['Yuki', 'Zoe', 'Ada', 'Bram']) free(p, '2026-12-27', 'dinner');
wish('Yuki', '打撞球', 2, 2, 'active');
// S4: a confirmed plan falls through with nobody to ask again.
circle('Cleo', 'Dex', 'Eli');
for (const p of ['Cleo', 'Dex', 'Eli']) free(p, '2026-12-28', 'lunch');
const tennis = wish('Cleo', '打網球', 2, 2, 'active');

E.tick(tQ);
const [pS] = proposalsAt('2026-12-26', 'dinner');
const [pV] = proposalsAt('2026-12-27', 'lunch');
const [pR] = proposalsAt('2026-12-27', 'dinner');
const [pC] = proposalsAt('2026-12-28', 'lunch');
assert.ok(pS && pV && pR && pC);
join_('Dex', pC.id, tQ + MIN);
join_('Cleo', pC.id, tQ + 2 * MIN);
join_('Rex', pS.id, tQ + MIN);
join_('Sol', pS.id, tQ + MIN);
join_('Quin', pS.id, tQ + 2 * MIN);
join_('Yuki', pR.id, tQ + MIN);
join_('Zoe', pR.id, tQ + MIN);
E.tick(tQ + 12 * MIN);
assert.equal(last('Quin', tQ + 12 * MIN, pS.id).kind, 'confirmed', 'the seed is never the one cut, even against full-score candidates');
const [cut, mate] = last('Rex', tQ + 12 * MIN, pS.id).kind === 'confirmed' ? ['Sol', 'Rex'] : ['Rex', 'Sol'];
assert.ok(last(mate, tQ + 12 * MIN, pS.id).proposal.place, 'people going see the place');
const cutView = last(cut, tQ + 12 * MIN, pS.id).proposal;
assert.equal(cutView.status, 'going');
assert.equal(cutView.place, undefined, 'a place picked from the anchors of the people going never reaches the person cut');

free('Tom', '2026-12-26', 'dinner', 'active'); // Tom is free there, but the only other free person is held until 12:00
wish('Tom', '看電影', 2, 4, 'active');
E.tick(tQ + 13 * MIN);
assert.equal(proposalsAt('2026-12-26', 'dinner').length, 1, 'the person cut stays held until their deadline');

db.prepare('UPDATE users SET last_polled_at = ? WHERE id = ?').run(new Date(tQ - 4 * 60 * MIN).toISOString(), u.Ada);
assert.equal(E.withdraw(u.Zoe, pR.id, tQ + 20 * MIN), null);
assert.equal(last('Bram', tQ + 20 * MIN, pR.id).proposal.reply_by, '12/24 12:20', 'asked again with a new deadline');
assert.equal(last('Ada', tQ + 20 * MIN, pR.id).proposal.reply_by, '12/24 12:00', 'not asked again: the deadline does not move');
// Same deadline in both rounds (a refill deadline can be capped by the event start): only the round tells them apart.
const pRdeadline = (db.prepare('SELECT deadline_at FROM proposals WHERE id = ?').get(pR.id) as { deadline_at: string }).deadline_at;
sql('UPDATE proposal_members SET reply_until = ? WHERE proposal_id = ? AND user_id = ?', pRdeadline, pR.id, u.Ada);
join_('Ada', pR.id, tQ + 25 * MIN);
assert.equal(proposalsAt('2026-12-27', 'dinner')[0].status, 'open', 'a join outside the current round is taken silently');
sql('UPDATE proposal_members SET reply_until = ? WHERE proposal_id = ? AND user_id = ?', new Date(tQ + 120 * MIN).toISOString(), pR.id, u.Ada);
// The plan falls through (nobody left to ask): the people not told yet still hear only at their own deadline.
unfree('Eli', '2026-12-28', 'lunch');
assert.equal(E.withdraw(u.Dex, pC.id, tQ + 30 * MIN), null);
assert.equal(last('Cleo', tQ + 31 * MIN, pC.id).kind, 'cancelled');
assert.equal(last('Eli', tQ + 31 * MIN, pC.id).kind, 'proposal', 'no early "沒對上" when a plan falls through');
assert.equal(last('Eli', tQ + 31 * MIN, pC.id).proposal.status, 'awaiting_reply');
assert.equal(E.respond(u.Eli, pC.id, 'join', tQ + 31 * MIN), null, '...and a reply is still taken silently');
assert.equal((db.prepare('SELECT active FROM wishes WHERE id = ?').get(tennis) as { active: number }).active, 1, 'the wish its owner went for comes back');

join_('Vera', pV.id, tQ + 114 * MIN);
join_('Wen', pV.id, tQ + 115 * MIN);
const cooling = db.prepare('SELECT status, cooling_until, deadline_at FROM proposals WHERE id = ?').get(pV.id) as Record<string, string>;
assert.equal(cooling.status, 'cooling');
assert.equal(cooling.cooling_until, cooling.deadline_at, 'cooling never runs past the deadline');
assert.equal(last('Xavi', tQ + 115 * MIN, pV.id).proposal.reply_by, '12/24 12:00');
join_('Xavi', pV.id, tQ + 116 * MIN); // one too many: someone is cut at the deadline

E.tick(tQ + 120 * MIN);
assert.equal(proposalsAt('2026-12-27', 'lunch')[0].status, 'confirmed', 'confirmed at the deadline');
const cutV = ['Wen', 'Xavi'].find((n) => last(n, tQ + 120 * MIN, pV.id).kind !== 'confirmed')!;
assert.equal(last(cutV, tQ + 120 * MIN, pV.id).kind, 'no_match', 'cut at the deadline: told in the same tick, before any new match');
for (const n of ['Vera', 'Wen', 'Xavi'].filter((x) => x !== cutV)) {
  assert.ok(!forProposal(n, tQ + 120 * MIN, pV.id).some((x) => x.kind === 'no_match'), 'the people going never hear "沒對上"');
}
assert.equal(last(cut, tQ + 120 * MIN, pS.id).kind, 'no_match', 'the person cut hears at their deadline');
assert.equal(last('Ada', tQ + 120 * MIN, pR.id).kind, 'no_match', 'so does someone the refill did not ask again');
assert.equal(last('Bram', tQ + 120 * MIN, pR.id).kind, 'proposal', 'while the people asked again still can reply');
const pT = proposalsAt('2026-12-26', 'dinner').find((p) => p.id !== pS.id);
assert.ok(pT && forProposal(cut, tQ + 120 * MIN, pT.id).length, 'after the deadline the slot is free again');
E.tick(tQ + 141 * MIN);
assert.equal(last('Bram', tQ + 141 * MIN, pR.id).kind, 'no_match', 'told at their own deadline');
assert.equal(last('Eli', tQ + 141 * MIN, pC.id).kind, 'no_match');

// --- Privacy sweep over everything any user was shown ---
const all = outputs.join('\n');
for (const w of ['seed', 'score', 'count', 'member', 'skip"', 'hidden', 'user_id', 'withdrawn'])assert.ok(!all.includes(w), `nothing shows "${w}"`);
const preConfirm = outputs.filter((o) => !o.includes('"status":"confirmed"')).join('\n');
for (const n of NAMES) assert.ok(!preConfirm.includes(n), `no names before confirmation (${n})`);

console.log('ENGINE OK');
