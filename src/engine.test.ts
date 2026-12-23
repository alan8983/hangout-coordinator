// Engine test with a controllable clock: SCOPE v3 friends, circles, wish pool, +1, slot finding, lifecycle, privacy.
// Runs in-process on a temp DB with Alpha timings.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-engine-')), 't.db'), DB_KEY: 'ab'.repeat(32),
  LEAD_MIN_HOURS: '2', LEAD_MAX_DAYS: '7', REPLY_WINDOW_HOURS: '2', REPLY_BEFORE_EVENT_HOURS: '1', COOLDOWN_MINUTES: '10',
  REFILL_BEFORE_EVENT_HOURS: '1', WISH_POOL_DAYS: '30',
});
const { db } = await import('./db.ts');
const { createUser, hasLink, issueKey, issueToken } = await import('./auth.ts');
const { openerOf } = await import('./seal.ts');
const E = await import('./engine.ts');

const MIN = 60e3;
const T0 = Date.parse('2026-12-14T10:00:00+08:00'); // Monday 10:00 Taipei
const NAMES = ['Alan', 'Bob', 'Cara', 'Dan', 'Fay', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kai', 'Leo', 'Mia', 'Eve'];
const u = Object.fromEntries(NAMES.map((n) => [n, createUser(n).id]));
const K = Object.fromEntries(NAMES.map((n) => [n, openerOf(issueKey(u[n]))])); // what opens each one's messages
const outputs: { who: string; text: string }[] = []; // everything shown to users, for the privacy sweep

function circle(owner: string, name = '大學同學') {
  const id = crypto.randomUUID(), token = E.newToken();
  db.prepare('INSERT INTO circles (id, owner_id, name, invite_token) VALUES (?, ?, ?, ?)').run(id, u[owner], name, token);
  return { id, owner };
}
const invite = (c: { id: string; owner: string }, now = T0) => (E.createInvite(u[c.owner], c.id, null, null, now) as { token: string }).token;
const joins = (c: { id: string; owner: string }, ...who: string[]) => {
  for (const w of who) assert.equal(typeof E.joinCircle(u[w], invite(c), T0), 'object');
};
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
function free(who: string, date: string, slot: string) {
  freed.set(who, (freed.get(who) ?? new Set()).add(`${date}|${slot}`));
  sync(who);
}
function wish(owner: string, text: string, min: number, max: number, circles: string[], place: string | null = null, at = T0) {
  const id = crypto.randomUUID(), t = new Date(at).toISOString();
  db.prepare(`INSERT INTO wishes (id, user_id, text, place, min_people, max_people, status, pooled_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`).run(id, u[owner], text, place, min, max, t, t);
  for (const c of circles) db.prepare('INSERT INTO wish_circles (wish_id, circle_id) VALUES (?, ?)').run(id, c);
  return id;
}
function updates(who: string, now: number) {
  const r = E.updatesFor(u[who], now, K[who]);
  outputs.push({ who, text: JSON.stringify(r) });
  return r;
}
function pool(who: string) {
  const r = E.poolFor(u[who]);
  outputs.push({ who, text: JSON.stringify(r) });
  return r;
}
const forProposal = (who: string, now: number, pid: string) => updates(who, now).filter((x) => x.proposal?.proposal_id === pid);
const kinds = (who: string, now: number, kind: string) => updates(who, now).filter((x) => x.kind === kind);
const proposalsOf = (wishId: string) =>
  db.prepare('SELECT id, date, slot, status FROM proposals WHERE wish_id = ? ORDER BY created_at').all(wishId) as { id: string; date: string; slot: string; status: string }[];
const plus = (who: string, wishId: string, now: number) => assert.equal(E.plusOne(u[who], wishId, true, now), null);
const join_ = (who: string, pid: string, now: number) => assert.equal(E.respond(u[who], pid, 'join', now), null);
const wishStatus = (id: string) => E.getWish(id)!.status;

// --- Friends and circles ---
const uni = circle('Alan');
const work = circle('Alan', '同事');
joins(uni, 'Bob', 'Cara', 'Dan', 'Fay', 'Gus', 'Hana');
joins(work, 'Leo');
assert.equal(E.joinCircle(u.Alan, invite(uni), T0), 'this is your own invite link; send it to friends instead');
const once = invite(uni);
assert.equal(typeof E.joinCircle(u.Bob, once, T0), 'object');
assert.match(E.joinCircle(u.Cara, once, T0) as string, /already used/, 'an invite link works once');
assert.match(E.joinCircle(u.Cara, invite(uni), T0 + 7 * 24 * 60 * MIN) as string, /expired/, 'and stops working after 7 days');
assert.equal(typeof E.joinCircle(u.Mia, (E.createInvite(u.Alan, null, 'claude', 'AB-12', T0) as { token: string }).token, T0), 'object', 'an invite without a circle: friends only');
assert.ok(E.areFriends(u.Alan, u.Mia));
E.unfriend(u.Alan, u.Mia);
assert.equal(typeof E.joinCircle(u.Bob, 'nope', T0), 'string');
joins(uni, 'Bob'); // twice: nothing new
assert.ok(E.areFriends(u.Alan, u.Bob) && E.areFriends(u.Bob, u.Alan), 'joining makes you friends with the inviter');
assert.ok(!E.areFriends(u.Bob, u.Cara), 'people joining through the same link do not become friends');
assert.deepEqual(kinds('Bob', T0, 'friend_added').map((x) => x.message), ['你和 Alan 成為好友。']);
const joinedNotes = kinds('Alan', T0, 'friend_joined').map((x) => x.message);
assert.equal(joinedNotes.length, 7);
assert.ok(joinedNotes.includes('Bob 透過你的連結加入了，已放進「大學同學」。'));
assert.ok(!JSON.stringify(updates('Bob', T0)).includes('大學同學'), 'the joiner never sees the circle name');

// --- Wish pool and +1 ---
for (const p of ['Alan', 'Bob', 'Cara', 'Dan', 'Fay', 'Hana']) free(p, '2026-12-19', 'afternoon');
free('Gus', '2026-12-19', 'dinner'); // Gus is busy in the afternoon
const dune = wish('Alan', '沙丘 3', 3, 3, [uni.id], '信義威秀');
assert.deepEqual(pool('Bob').map((w) => w.title), ['沙丘 3']);
assert.deepEqual(pool('Leo'), [], 'friends outside the circles the wish went to do not get it');
assert.deepEqual(pool('Eve'), [], 'non-friends see nothing');
assert.ok(E.plusOne(u.Eve, dune, true, T0), 'and cannot +1 it');
assert.ok(E.plusOne(u.Alan, dune, true, T0), 'the owner cannot +1 their own wish');
const newWish = kinds('Cara', T0, 'new_wish');
assert.equal(newWish.length, 1);
assert.equal(newWish[0].message, 'Alan：沙丘 3');
E.tick(T0);
assert.equal(proposalsOf(dune).length, 0, 'owner alone is below min: no proposal');

plus('Fay', dune, T0 + 1 * MIN); // +1 order: Fay, Bob, Cara, Gus, (late) Hana
plus('Bob', dune, T0 + 2 * MIN);
assert.deepEqual(pool('Cara')[0].plus_ones, ['Bob', 'Fay'], 'people who got the same wish see each other\'s +1');
assert.equal(pool('Cara')[0].from, 'Alan');
plus('Cara', dune, T0 + 3 * MIN);
plus('Gus', dune, T0 + 4 * MIN);
assert.equal(E.plusOne(u.Gus, dune, false, T0 + 4 * MIN), null); // changes mind...
plus('Gus', dune, T0 + 4 * MIN); // ...and back
E.tick(T0 + 5 * MIN);
const [p1] = proposalsOf(dune);
assert.ok(p1, 'owner + +1s reach min: a proposal');
assert.deepEqual([p1.date, p1.slot], ['2026-12-19', 'afternoon'], 'the slot where the most people are free');
const pm = (pid: string) => (db.prepare('SELECT user_id FROM proposal_members WHERE proposal_id = ?').all(pid) as { user_id: string }[])
  .map((r) => NAMES.find((n) => u[n] === r.user_id)).sort();
assert.deepEqual(pm(p1.id), ['Alan', 'Bob', 'Cara', 'Fay'], 'only the owner and the +1s free at that slot: not Dan (no +1), not Gus (busy)');
const bobP = forProposal('Bob', T0 + 5 * MIN, p1.id)[0];
assert.equal(bobP.message, '12/19（六）下午有個提案：Alan 的「沙丘 3」，地點：信義威秀。要去還是略過？請在 12/14 12:05 前回覆。');
assert.ok(!/Cara|Fay/.test(JSON.stringify(bobP)), 'before confirmation nobody sees who else got it');
assert.equal(forProposal('Alan', T0 + 5 * MIN, p1.id)[0].proposal.wish_of, 'me');

plus('Hana', dune, T0 + 6 * MIN); // late +1, free: gets the proposal too
assert.deepEqual(pm(p1.id), ['Alan', 'Bob', 'Cara', 'Fay', 'Hana']);

// Over max: everyone joins, Fay first. Seats: owner, then +1 order (Fay, Bob) -> Cara and Hana are left out.
join_('Fay', p1.id, T0 + 7 * MIN);
join_('Hana', p1.id, T0 + 7 * MIN);
join_('Cara', p1.id, T0 + 8 * MIN);
assert.equal(E.respond(u.Bob, p1.id, 'skip', T0 + 8 * MIN), null);
assert.equal(forProposal('Bob', T0 + 8 * MIN, p1.id).at(-1)!.proposal.status, 'skipped');
join_('Bob', p1.id, T0 + 9 * MIN); // changes mind
join_('Alan', p1.id, T0 + 9 * MIN);
assert.equal(proposalsOf(dune)[0].status, 'cooling');
E.tick(T0 + 15 * MIN);
assert.equal(proposalsOf(dune)[0].status, 'cooling', 'cooling lasts COOLDOWN_MINUTES');
E.tick(T0 + 20 * MIN);
assert.equal(proposalsOf(dune)[0].status, 'confirmed');
const bobOk = forProposal('Bob', T0 + 20 * MIN, p1.id).find((x) => x.kind === 'confirmed')!;
assert.deepEqual(bobOk.proposal.going_with, ['Alan', 'Fay'], 'owner first, then +1 order (not reply order)');
assert.deepEqual(forProposal('Bob', T0 + 20 * MIN, p1.id).map((x) => x.kind), ['confirmed'], 'the old proposal prompt is gone once confirmed');
assert.match(bobOk.message, /成團了！12\/19（六）下午沙丘 3，地點：信義威秀，一起去的有：Alan、Fay。/);
assert.equal(wishStatus(dune), 'done');
assert.deepEqual(pool('Dan'), [], 'a confirmed wish leaves the pool');
const caraEarly = forProposal('Cara', T0 + 20 * MIN, p1.id);
assert.equal(caraEarly.at(-1)!.proposal.status, 'going', 'the people left out look like everyone else waiting, until their deadline');
assert.deepEqual(kinds('Gus', T0 + 20 * MIN, 'wish_closed').map((x) => x.message), ['你 +1 的「沙丘 3」已經有一場成團，沒排到你。要不要自己許一個一樣的？']);
assert.ok(!/Alan|Bob|Fay/.test(JSON.stringify(kinds('Gus', T0 + 20 * MIN, 'wish_closed'))), 'who went is not said');
E.tick(T0 + 126 * MIN); // past the 12:05 deadline
assert.equal(forProposal('Cara', T0 + 126 * MIN, p1.id).at(-1)!.message, '「沙丘 3」這次時間沒對上。');
assert.ok(!/Bob|Fay/.test(JSON.stringify(forProposal('Hana', T0 + 126 * MIN, p1.id))), 'the people left out never learn who went');

// --- Dropping out: refill from the +1s, then confirmed again ---
const tW = T0 + 3 * 60 * MIN;
// A plan missing from the calendar is asked about once per person, whichever Agent reports it, and only by someone going.
const missing = (who: string) => E.askAboutMissing(u[who], [p1.id, 'nope'], tW).map((p) => p.proposal_id);
assert.deepEqual([missing('Fay'), missing('Fay'), missing('Leo')], [[p1.id], [], []]);
assert.equal(E.withdraw(u.Fay, p1.id, tW), null);
const alanChanged = forProposal('Alan', tW, p1.id).find((x) => x.kind === 'changed')!;
assert.equal(alanChanged.message, '「沙丘 3」人數有變動，現在是你和 Bob。', 'nobody is named as the one who left');
assert.equal(proposalsOf(dune)[0].status, 'open', 'below min: refill');
assert.equal(forProposal('Cara', tW, p1.id).at(-1)!.proposal.status, 'awaiting_reply', 'a +1 who is free is asked again');
assert.deepEqual(forProposal('Gus', tW, p1.id), [], 'a +1 who is busy then is not asked');
join_('Cara', p1.id, tW + 1 * MIN);
E.tick(tW + 12 * MIN);
assert.equal(proposalsOf(dune)[0].status, 'confirmed');
assert.deepEqual(forProposal('Alan', tW + 12 * MIN, p1.id).at(-1)!.proposal.going_with, ['Bob', 'Cara']);
assert.equal(kinds('Gus', tW + 12 * MIN, 'wish_closed').length, 1, 'wish_closed is sent once');

// --- Dropping out with nobody to refill: cancelled, wish back in the pool ---
const leo = wish('Alan', '打球', 2, 2, [work.id]);
free('Alan', '2026-12-20', 'morning'); free('Leo', '2026-12-20', 'morning');
plus('Leo', leo, tW);
E.tick(tW);
const [pL] = proposalsOf(leo);
join_('Alan', pL.id, tW + 1 * MIN); join_('Leo', pL.id, tW + 1 * MIN);
E.tick(tW + 12 * MIN);
assert.equal(proposalsOf(leo)[0].status, 'confirmed');
assert.equal(E.withdraw(u.Leo, pL.id, tW + 13 * MIN), null);
assert.equal(proposalsOf(leo)[0].status, 'cancelled');
assert.equal(forProposal('Alan', tW + 13 * MIN, pL.id).at(-1)!.message, '「打球」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。');
assert.equal(wishStatus(leo), 'open', 'the wish goes back to the pool');

// --- No re-proposing the same wish slot after slot: wait for a new +1 ---
const ramen = wish('Ivan', '拉麵', 2, 4, [circle('Ivan').id]);
joins({ id: (db.prepare('SELECT id FROM circles WHERE owner_id = ?').get(u.Ivan) as { id: string }).id, owner: 'Ivan' }, 'Jade', 'Kai');
for (const p of ['Ivan', 'Jade', 'Kai']) { free(p, '2026-12-16', 'night'); free(p, '2026-12-17', 'night'); }
plus('Jade', ramen, T0);
E.tick(T0);
assert.equal(proposalsOf(ramen).length, 1);
E.tick(T0 + 121 * MIN);
assert.equal(proposalsOf(ramen)[0].status, 'expired');
E.tick(T0 + 122 * MIN);
assert.equal(proposalsOf(ramen).length, 1, 'no new proposal without a new +1');
plus('Kai', ramen, T0 + 123 * MIN);
E.tick(T0 + 124 * MIN);
assert.equal(proposalsOf(ramen).length, 2, 'a new +1: try again');
assert.notDeepEqual([proposalsOf(ramen)[1].date, proposalsOf(ramen)[1].slot], [proposalsOf(ramen)[0].date, proposalsOf(ramen)[0].slot]);

// --- Expiry after WISH_POOL_DAYS ---
const old = wish('Mia', '溯溪', 3, 6, [circle('Mia').id], null, T0 - 31 * 24 * 60 * MIN);
E.tick(T0 + 125 * MIN);
assert.equal(wishStatus(old), 'expired');
assert.deepEqual(kinds('Mia', T0 + 125 * MIN, 'wish_expired').map((x) => x.message), ['「溯溪」放進許願池 30 天還沒成團，要續放嗎？']);

// --- After the plan: add each other as friends? (both must say yes) ---
const tS = Date.parse('2026-12-19T14:30:00+08:00');
E.tick(tS);
const bobSug = kinds('Bob', tS, 'friend_suggest');
assert.equal(bobSug.length, 1);
assert.equal(bobSug[0].message, '你跟 Cara 一起參加過「沙丘 3」，要新增好友嗎？');
assert.ok(E.answerFriends(u.Bob, p1.id, [u.Dan], tS), 'only people from the plan');
assert.equal(E.answerFriends(u.Bob, p1.id, [u.Cara], tS), null);
assert.ok(!E.areFriends(u.Bob, u.Cara), 'one yes is not enough, and nobody is told');
assert.equal(E.answerFriends(u.Cara, p1.id, [u.Bob], tS), null);
assert.ok(E.areFriends(u.Bob, u.Cara));
assert.ok(kinds('Cara', tS, 'friend_added').some((x) => x.message === '你和 Bob 成為好友。'));
assert.equal(E.answerFriends(u.Cara, p1.id, [u.Bob, u.Bob], tS), 'person_id must be someone from this plan who is not your friend yet');
E.unfriend(u.Bob, u.Cara);
assert.equal(E.answerFriends(u.Cara, p1.id, [u.Bob], tS), null);
assert.ok(!E.areFriends(u.Bob, u.Cara), 'an old yes cannot re-friend someone who unfriended you');

// --- A removed wish never forms ---
const tR = tS + 60 * MIN;
for (const p of ['Alan', 'Bob', 'Cara', 'Fay']) { free(p, '2026-12-21', 'lunch'); free(p, '2026-12-22', 'dinner'); free(p, '2026-12-23', 'afternoon'); free(p, '2026-12-24', 'night'); }
const bbq = wish('Alan', '烤肉', 2, 4, [uni.id], null, tR);
plus('Bob', bbq, tR);
E.tick(tR);
const [pB] = proposalsOf(bbq);
db.prepare("UPDATE wishes SET status = 'removed' WHERE id = ?").run(bbq); // remove_wish
join_('Alan', pB.id, tR + MIN); join_('Bob', pB.id, tR + MIN);
E.tick(tR + 30 * MIN);
assert.equal(proposalsOf(bbq)[0].status, 'open', 'removed: never cools or confirms');

// --- Someone unfriended mid-proposal stops counting and is cut silently ---
const pot = wish('Alan', '火鍋', 3, 4, [uni.id], null, tR + 2 * MIN);
for (const p of ['Bob', 'Cara', 'Fay']) plus(p, pot, tR + 2 * MIN);
E.tick(tR + 3 * MIN);
const pP = proposalsOf(pot)[0];
assert.deepEqual(pm(pP.id), ['Alan', 'Bob', 'Cara', 'Fay']);
E.unfriend(u.Alan, u.Fay);
for (const p of ['Alan', 'Bob', 'Fay']) join_(p, pP.id, tR + 4 * MIN);
assert.equal(proposalsOf(pot)[0].status, 'open', 'Fay no longer counts');
join_('Cara', pP.id, tR + 5 * MIN);
E.tick(tR + 16 * MIN);
assert.equal(proposalsOf(pot)[0].status, 'confirmed');
assert.deepEqual(forProposal('Alan', tR + 16 * MIN, pP.id).at(-1)!.proposal.going_with, ['Bob', 'Cara']);
assert.equal(forProposal('Fay', tR + 16 * MIN, pP.id).at(-1)!.proposal.status, 'going', 'Fay looks like anyone left out until her deadline');

// --- Everyone confirmed withdraws mid-refill: the wish still goes back to the pool ---
const cafe = wish('Alan', '咖啡', 2, 2, [uni.id], null, tR + 20 * MIN);
plus('Bob', cafe, tR + 20 * MIN); plus('Cara', cafe, tR + 20 * MIN);
E.tick(tR + 21 * MIN);
const pC = proposalsOf(cafe)[0];
join_('Alan', pC.id, tR + 22 * MIN); join_('Bob', pC.id, tR + 22 * MIN);
E.tick(tR + 33 * MIN);
assert.equal(proposalsOf(cafe)[0].status, 'confirmed');
assert.equal(E.withdraw(u.Bob, pC.id, tR + 34 * MIN), null);
assert.equal(proposalsOf(cafe)[0].status, 'open', 'refill asks Cara');
assert.equal(E.withdraw(u.Alan, pC.id, tR + 35 * MIN), null);
E.tick(tR + 5 * 60 * MIN);
assert.equal(proposalsOf(cafe)[0].status, 'cancelled');
assert.equal(wishStatus(cafe), 'open');

// --- Skip, get another proposal for the same slot, then un-skip: no double booking ---
const hc = circle('Hana');
joins(hc, 'Gus');
for (const p of ['Hana', 'Gus']) free(p, '2026-12-25', 'night');
const game = wish('Hana', '桌遊', 2, 2, [hc.id], null, tR + 40 * MIN);
const room = wish('Hana', '密室', 2, 2, [hc.id], null, tR + 41 * MIN);
const tD = tR + 5 * 60 * MIN + MIN;
plus('Gus', game, tD); plus('Gus', room, tD);
E.tick(tD);
const pG = proposalsOf(game)[0];
assert.equal(proposalsOf(room).length, 0, 'one open proposal per person per slot');
assert.equal(E.respond(u.Hana, pG.id, 'skip', tD + MIN), null);
assert.equal(E.respond(u.Gus, pG.id, 'skip', tD + MIN), null);
E.tick(tD + 2 * MIN);
const pR = proposalsOf(room)[0];
assert.deepEqual([pR.date, pR.slot], [pG.date, pG.slot]);
join_('Hana', pR.id, tD + 3 * MIN); join_('Gus', pR.id, tD + 3 * MIN);
assert.ok(E.respond(u.Gus, pG.id, 'join', tD + 4 * MIN), 'cannot join a second plan in the same slot');

// --- Unfriending cuts the pool ---
const tea = wish('Alan', '下午茶', 2, 4, [uni.id], null, tS);
assert.ok(pool('Dan').some((w) => w.title === '下午茶'));
E.unfriend(u.Dan, u.Alan);
assert.deepEqual(pool('Dan'), []);
assert.ok(E.plusOne(u.Dan, tea, true, tS));

// --- Asking one friend by name: only they get it, two people make a plan ---
db.prepare("UPDATE wishes SET status = 'removed' WHERE id = ?").run(leo); // back in the pool since the cancelled plan; would take the slot
const ask = wish('Alan', '吃晚餐', 2, 2, [], null, tS);
db.prepare('INSERT INTO wish_people (wish_id, user_id) VALUES (?, ?)').run(ask, u.Leo);
const poolHas = (who: string) => pool(who).some((w) => w.wish_id === ask);
assert.equal(pool('Leo').find((w) => w.wish_id === ask)!.asked_you, true);
assert.ok(!poolHas('Bob') && !poolHas('Eve'), 'nobody else gets it, friend or not');
assert.ok(E.plusOne(u.Bob, ask, true, tS), 'and cannot +1 it');
assert.ok(kinds('Leo', tS, 'new_wish').some((x) => x.message === 'Alan 想約你：吃晚餐'));
free('Alan', '2026-12-21', 'dinner'); free('Leo', '2026-12-21', 'dinner');
const tA = Date.parse('2026-12-20T18:00:00+08:00');
plus('Leo', ask, tA);
E.tick(tA);
const [pA] = proposalsOf(ask);
assert.deepEqual([pA.date, pA.slot, pm(pA.id)], ['2026-12-21', 'dinner', ['Alan', 'Leo']]);
join_('Alan', pA.id, tA + 1 * MIN); join_('Leo', pA.id, tA + 1 * MIN);
E.tick(tA + 12 * MIN);
assert.equal(proposalsOf(ask)[0].status, 'confirmed');
const ask2 = wish('Alan', '看展', 2, 2, [], null, tA);
db.prepare('INSERT INTO wish_people (wish_id, user_id) VALUES (?, ?)').run(ask2, u.Leo);
E.unfriend(u.Leo, u.Alan);
assert.deepEqual(pool('Leo'), [], 'unfriending takes back a direct ask');

// --- Messages between friends' Agents ---
const tM = tA + 60 * MIN;
assert.equal(typeof E.sendMessage(u.Alan, u.Leo, 'x', tM), 'string', 'friends only (Leo unfriended Alan)');
const sent = E.sendMessage(u.Alan, u.Bob, '週五要不要帶桌遊？', tM) as { message_id: string };
assert.ok(sent.message_id);
const got = kinds('Bob', tM, 'message');
assert.deepEqual(got.map((x) => [x.from, x.text, x.message]), [['Alan', '週五要不要帶桌遊？', 'Alan 傳了訊息給你。']]);
assert.deepEqual(kinds('Cara', tM, 'message'), [], 'only the addressee gets it');
E.sendMessage(u.Bob, u.Alan, '好', tM + MIN);
assert.deepEqual(E.messagesWith(u.Alan, u.Bob, K.Alan).map((m) => [m.from, m.text]), [['me', '週五要不要帶桌遊？'], ['Bob', '好']]);
// What a friend may send, per kind. Nothing chosen yet: a link waits for a yes, and only its kind shows.
assert.ok(E.updatesFor(u.Bob, T0, K.Bob).filter((x) => x.kind === 'friend_added').every((x) => x.ask_permissions && x.person_id));
const waits = E.sendMessage(u.Alan, u.Bob, '看 evil.shop/x', tM) as { message_id: string; waiting_for_ok?: true };
assert.equal(waits.waiting_for_ok, true);
const [asked] = kinds('Bob', tM, 'message_waiting');
assert.equal(asked.message, 'Alan 想傳給你一則含網址的訊息，要收嗎？');
assert.ok(!JSON.stringify([asked, E.messagesWith(u.Bob, u.Alan, K.Bob)]).includes('evil'), 'no content before the yes');
assert.equal(E.messagesWith(u.Alan, u.Bob, K.Alan).find((m) => m.message_id === waits.message_id)!.text, '看 evil.shop/x', 'the sender still sees their own');
assert.equal(typeof E.answerWaiting(u.Alan, waits.message_id, true, K.Alan), 'string', 'the sender cannot accept for them');
assert.equal((E.answerWaiting(u.Bob, waits.message_id, true, K.Bob) as any).text, '看 evil.shop/x');
assert.ok(kinds('Bob', tM, 'message').some((x) => x.update_id === `msg-${waits.message_id}`) && !kinds('Bob', tM, 'message_waiting').length);
const no = E.sendMessage(u.Alan, u.Bob, 'b.com', tM) as { message_id: string };
E.answerWaiting(u.Bob, no.message_id, false, K.Bob);
assert.equal(typeof E.answerWaiting(u.Bob, no.message_id, true, K.Bob), 'string', 'a no is final');
assert.ok(!E.messagesWith(u.Bob, u.Alan, K.Bob).some((m) => m.message_id === no.message_id), 'gone for the receiver');
// Waiting messages follow a new choice; a message with two kinds needs both.
const file = { kind: 'file' as const, url: 'https://a.example/x.pdf' };
const both = E.sendMessage(u.Alan, u.Bob, 'c.com', tM, file) as { message_id: string };
const pic = E.sendMessage(u.Alan, u.Bob, '圖', tM, { kind: 'media', url: 'https://a.example/x.jpg' }) as { message_id: string };
const stateOf = (id: string) => (db.prepare('SELECT state FROM messages WHERE id = ?').get(id) as { state: string }).state;
E.setPermissions(u.Bob, u.Alan, { link: 'always' });
assert.deepEqual([stateOf(both.message_id), stateOf(pic.message_id), E.permissionsFor(u.Bob, u.Alan).chosen], ['held', 'held', false]);
E.setPermissions(u.Bob, u.Alan, { file: 'always', media: 'never' });
assert.deepEqual([stateOf(both.message_id), stateOf(pic.message_id), E.permissionsFor(u.Bob, u.Alan).chosen], ['ok', 'declined', true]);
assert.deepEqual((E.messagesWith(u.Bob, u.Alan, K.Bob).find((m) => m.message_id === both.message_id) as any).attachment, file);
assert.deepEqual(E.permissionsFor(u.Alan, u.Bob).accepts, { link: 'ask', media: 'ask', file: 'ask' }, 'each side chooses for itself');
db.prepare('DELETE FROM messages WHERE id IN (?, ?, ?, ?)').run(waits.message_id, no.message_id, both.message_id, pic.message_id);
// Links are noticed however they are spelled; ordinary text is not.
E.setPermissions(u.Bob, u.Alan, { link: 'never' });
for (const t of ['https://a.com', 'evil.shop/x', 'evil.page', 'evil。com', 'evil．com', 'ｈｔｔｐｓ：／／evil．shop', '1.2.3.4/x']) {
  assert.match(String(E.sendMessage(u.Alan, u.Bob, t, tM)), /does not accept.*link/, t);
}
for (const t of ['7.30 見', '我用Claude。好', '等等...ok', 'v1.2 出了', '12.24 晚上，約 3.5 小時']) assert.ok(!hasLink(t), t);
// Sealed at rest: the stored row shows nothing, only the two people's tokens open it, and rows cannot be swapped.
const rows = db.prepare('SELECT id, text, keys FROM messages ORDER BY rowid').all() as { id: string; text: string; keys: string }[];
assert.ok(rows.length === 2 && rows.every((r) => r.keys && !/[\u4e00-\u9fff]/.test(r.text)), 'no plain text in the database');
assert.deepEqual(E.messagesWith(u.Alan, u.Bob).map((m) => m.text), [null, null], 'without a token nothing opens');
assert.deepEqual(E.messagesWith(u.Alan, u.Bob, K.Cara).map((m) => m.text), [null, null], "someone else's token opens nothing");
const second = openerOf(issueToken(u.Bob)); // a second Agent, connected now
assert.deepEqual(E.messagesWith(u.Bob, u.Alan, second).map((m) => m.text), [null, null], 'a new Agent cannot open older messages');
assert.match(E.updatesFor(u.Bob, tM + MIN, second).find((x) => x.kind === 'message')!.message, /打不開/);
E.sendMessage(u.Alan, u.Bob, '第三則', tM + 2 * MIN);
for (const k of [K.Bob, second]) assert.equal(E.messagesWith(u.Bob, u.Alan, k)[2].text, '第三則', 'both Agents open what is sent from now on');
db.prepare('UPDATE messages SET text = ?, keys = ? WHERE id = ?').run(rows[1].text, rows[1].keys, rows[0].id);
assert.throws(() => E.messagesWith(u.Alan, u.Bob, K.Alan), 'a swapped row is refused, not shown as something else');
const noAgent = createUser('Noa').id;
db.prepare('INSERT INTO friends (user_id, friend_id) VALUES (?, ?), (?, ?)').run(noAgent, u.Cara, u.Cara, noAgent);
assert.equal(typeof E.sendMessage(u.Cara, noAgent, 'x', tM - 120 * MIN), 'string', 'nobody to seal it to: refused, never stored as plain text');
for (let i = 0; i < 40; i++) E.sendMessage(u.Cara, u.Alan, 'spam', tM);
assert.equal((db.prepare('SELECT COUNT(*) AS n FROM messages WHERE from_id = ?').get(u.Cara) as any).n, 30, 'rate limit per sender');
E.unfriend(u.Alan, u.Bob);
assert.deepEqual([kinds('Bob', tM, 'message'), E.messagesWith(u.Alan, u.Bob)], [[], []], 'unfriending deletes the thread');
E.tick(tM + 31 * 24 * 60 * MIN);
assert.equal((db.prepare('SELECT COUNT(*) AS n FROM messages').get() as any).n, 0, 'messages are deleted after MESSAGE_DAYS');

// --- Privacy sweep over everything any user was shown ---
const all = outputs.map((o) => o.text).join('\n');
for (const word of ['seed', 'score', 'hidden', 'user_id', 'member', 'withdrawn', '"n":', 'busy', 'template']) {
  assert.ok(!all.includes(word), `no output mentions "${word}"`);
}
for (const o of outputs) {
  for (const item of JSON.parse(o.text) as any[]) {
    if (item.kind !== 'proposal' || item.proposal?.status === 'confirmed') continue;
    const others = NAMES.filter((n) => n !== o.who && n !== item.proposal.wish_of);
    for (const n of others) assert.ok(!JSON.stringify(item).includes(n), `${o.who}: a proposal before confirmation names only the wish owner`);
  }
}
// --- Wake webhook: only public https hosts; content-free, signed, at most one a minute, off after 5 failures ---
const W = await import('./wake.ts');
const { createHmac } = await import('node:crypto');
for (const [a, pub] of [['8.8.8.8', true], ['2606:4700::1111', true], ['127.0.0.1', false], ['10.1.2.3', false], ['169.254.169.254', false],
  ['192.168.1.1', false], ['100.64.0.1', false], ['::1', false], ['::ffff:10.0.0.1', false], ['fd00::1', false], ['fe80::1', false], ['not-an-ip', false]] as const) {
  assert.equal(W.isPublic(a), pub, a);
}
for (const bad of ['http://a.example/x', 'https://127.0.0.1/x', 'https://[::1]/x', 'https://a.example:8443/x', 'https://localhost/x', 'https://u:p@a.example/x', 'ftp://a.example', 'x']) {
  assert.ok(W.urlError(bad), bad);
}
assert.equal(W.urlError('https://a.example/hook?x=1'), null);
const wakes: { url: string; headers: Record<string, string>; body: string }[] = [];
W.out.send = async (url, headers, body) => { wakes.push({ url, headers, body }); return wakes.length === 1 ? 200 : 500; };
const settle = () => new Promise((r) => setTimeout(r, 5));
const [w1, w2] = [createUser('Wim').id, createUser('Wen').id];
issueKey(w1); issueKey(w2);
assert.equal(typeof E.joinCircle(w2, (E.createInvite(w1, null, null, null, T0) as { token: string }).token, T0), 'object');
const secret = W.newSecret();
db.prepare("UPDATE users SET wake_url = 'https://a.example/h', wake_token = 'k1', wake_headers = ?, wake_secret = ? WHERE id = ?").run('{"x-beta":"1"}', secret, w2);
const TW = T0 + 1000 * MIN;
assert.equal(typeof E.sendMessage(w1, w2, '週六打球？', TW), 'object');
assert.equal(wakes.length, 1, 'a message wakes the receiver');
const call = wakes[0];
assert.deepEqual([call.url, call.headers.authorization, call.headers['x-beta']], ['https://a.example/h', 'Bearer k1', '1']);
assert.ok(!/Wim|打球/.test(call.body) && /get_updates/.test(call.body), 'the wake call carries no user content');
assert.equal(call.headers['webhook-signature'], 'v1,' + createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
  .update(`${call.headers['webhook-id']}.${call.headers['webhook-timestamp']}.${call.body}`).digest('base64'), 'signed as in Standard Webhooks');
E.sendMessage(w1, w2, '第二則', TW + 10e3);
assert.equal(wakes.length, 1, 'at most one wake a minute');
for (let i = 1; i <= 6; i++) { W.wake(w2, TW + i * 2 * MIN); await settle(); }
assert.equal(wakes.length, 6, 'after 5 failed calls in a row the webhook is switched off');

// --- R1 regression: a +1 toggle must not re-arm match() to probe a friend's free time slot by slot ---
{
  const owner = createUser('ProbeOwner').id, spy = createUser('ProbeSpy').id;
  issueKey(owner); issueKey(spy);
  const pc = crypto.randomUUID();
  db.prepare('INSERT INTO circles (id, owner_id, name, invite_token) VALUES (?, ?, ?, ?)').run(pc, owner, 'spy-circle', E.newToken());
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(owner, spy);
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(spy, owner);
  db.prepare('INSERT INTO memberships (circle_id, user_id) VALUES (?, ?)').run(pc, spy);
  // make exactly the listed [date, slot] cells free through 12/28 (same shape as free() above, but by raw id)
  const setFree = (id: string, cells: [string, string][]) => {
    db.prepare('DELETE FROM templates WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM busy WHERE user_id = ?').run(id);
    for (const [date, slot] of cells) db.prepare('INSERT OR IGNORE INTO templates (user_id, weekday, slot) VALUES (?, ?, ?)').run(id, new Date(date).getUTCDay(), slot);
    for (let d = Date.parse('2026-12-13'); d <= Date.parse('2026-12-28'); d += 86400e3) {
      const date = new Date(d).toISOString().slice(0, 10);
      for (const [fd, slot] of cells) if (new Date(fd).getUTCDay() === new Date(date).getUTCDay() && date !== fd) {
        db.prepare('INSERT OR IGNORE INTO busy (user_id, date, slot) VALUES (?, ?, ?)').run(id, date, slot);
      }
    }
    db.prepare("UPDATE users SET checked_through = '2026-12-28', last_polled_at = '2099-01-01T00:00:00.000Z' WHERE id = ?").run(id);
  };
  const SA: [string, string] = ['2026-12-20', 'afternoon'], SB: [string, string] = ['2026-12-21', 'afternoon'];
  setFree(owner, [SA, SB]); // owner free at both candidate slots
  setFree(spy, [SA]);       // spy free only at slot A for now
  const probe = crypto.randomUUID(), at = new Date(T0).toISOString();
  db.prepare(`INSERT INTO wishes (id, user_id, text, min_people, max_people, status, pooled_at, created_at)
    VALUES (?, ?, '探測', 2, 2, 'open', ?, ?)`).run(probe, owner, at, at);
  db.prepare('INSERT INTO wish_circles (wish_id, circle_id) VALUES (?, ?)').run(probe, pc);

  assert.equal(E.plusOne(spy, probe, true, T0), null);
  E.tick(T0 + MIN);
  const first = proposalsOf(probe);
  assert.deepEqual([first.length, first[0]?.date, first[0]?.slot], [1, '2026-12-20', 'afternoon'],
    'spy +1 forms one proposal at slot A: the single acknowledged two-person leak');
  E.tick(T0 + 3 * 60 * MIN); // unanswered -> the proposal expires
  assert.equal(proposalsOf(probe)[0].status, 'expired');
  // spy toggles +1 off, moves their free slot to B, toggles back on
  assert.equal(E.plusOne(spy, probe, false, T0 + 181 * MIN), null);
  setFree(spy, [SB]);
  assert.equal(E.plusOne(spy, probe, true, T0 + 182 * MIN), null);
  E.tick(T0 + 183 * MIN);
  assert.equal(proposalsOf(probe).length, 1, 'a +1 toggle must not re-arm matching: the spy cannot probe slot B');

  // --- no calendar fit -> matching waits; a plan needs its owner; a formed wish stays in the pool for those not going ---
  const o = createUser('SlowOwner').id, f = createUser('SlowF').id, g = createUser('SlowG').id;
  for (const x of [o, f, g]) issueKey(x);
  for (const x of [f, g]) {
    db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(o, x);
    db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(x, o);
  }
  db.prepare(`INSERT INTO wishes (id, user_id, text, min_people, max_people, status, pooled_at, created_at)
    VALUES ('slow', ?, '慢慢來', 2, 2, 'open', ?, ?)`).run(o, at, at);
  for (const x of [f, g]) db.prepare('INSERT INTO wish_people (wish_id, user_id) VALUES (?, ?)').run('slow', x);
  setFree(o, [SA]); setFree(f, [SB]); setFree(g, [SB]);
  assert.equal(E.plusOne(f, 'slow', true, T0), null);
  assert.equal(E.plusOne(g, 'slow', true, T0), null);
  E.tick(T0 + MIN);
  setFree(o, [SB]); // the owner moves their own free time to ask "are they free at B?"
  E.tick(T0 + 2 * MIN);
  assert.equal(proposalsOf('slow').length, 0, 'no calendar fit: the next try waits, so a calendar edit is not answered within the minute');
  const t1 = T0 + 6 * 60 * MIN + 2 * MIN;
  E.tick(t1);
  const [sp] = proposalsOf('slow');
  assert.deepEqual([sp?.date, sp?.slot], SB, 'tried again after matchRetryHours');
  assert.equal(E.respond(f, sp.id, 'join', t1 + MIN), null);
  assert.equal(E.respond(g, sp.id, 'join', t1 + MIN), null);
  E.tick(t1 + 30 * MIN);
  assert.equal(proposalsOf('slow')[0].status, 'open', 'enough people, but never without the owner');
  assert.equal(E.respond(o, sp.id, 'join', t1 + 31 * MIN), null);
  E.tick(t1 + 32 * MIN); E.tick(t1 + 45 * MIN);
  assert.equal(proposalsOf('slow')[0].status, 'confirmed');
  // max 2: owner + f go, g (said yes, over the limit) is not going and must not be able to tell before their deadline
  assert.ok(E.poolFor(g, t1 + 46 * MIN).some((w) => w.wish_id === 'slow'), 'still in the pool of someone not going');
  assert.equal(E.plusOne(g, 'slow', true, t1 + 46 * MIN), null, 'and +1 still answers as before');
  assert.ok(!E.poolFor(f, t1 + 46 * MIN).some((w) => w.wish_id === 'slow'), 'gone for those going');
  assert.ok(!E.poolFor(g, t1 + 121 * MIN).some((w) => w.wish_id === 'slow'), 'gone once their own deadline passed');
}
console.log('ENGINE OK');
