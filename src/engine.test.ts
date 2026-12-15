// Engine test with a controllable clock: SCOPE v3.2 friends, circles, wish pool, +1, slot finding, time seeds (時 -> 事), lifecycle, privacy.
// Runs in-process on a temp DB with Alpha timings.
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

Object.assign(process.env, {
  DB_PATH: join(mkdtempSync(join(tmpdir(), 'hc-engine-')), 't.db'), DB_KEY: 'ab'.repeat(32),
  LEAD_MIN_HOURS: '2', LEAD_MAX_DAYS: '7', REPLY_WINDOW_HOURS: '2', REPLY_BEFORE_EVENT_HOURS: '1', COOLDOWN_MINUTES: '10',
  REFILL_BEFORE_EVENT_HOURS: '1', WISH_POOL_DAYS: '30', WEEKLY_PUSH_LIMIT: '2', WEEKLY_SEED_LIMIT: '3',
});
const { db } = await import('./db.ts');
const { createUser } = await import('./auth.ts');
const E = await import('./engine.ts');

const MIN = 60e3;
const T0 = Date.parse('2026-12-14T10:00:00+08:00'); // Monday 10:00 Taipei
const NAMES = ['Alan', 'Bob', 'Cara', 'Dan', 'Fay', 'Gus', 'Hana', 'Ivan', 'Jade', 'Kai', 'Leo', 'Mia', 'Eve'];
const u = Object.fromEntries(NAMES.map((n) => [n, createUser(n).id]));
const outputs: { who: string; text: string }[] = []; // everything shown to users, for the privacy sweep

function circle(owner: string, name = '大學同學') {
  const id = crypto.randomUUID(), token = E.newToken();
  db.prepare('INSERT INTO circles (id, owner_id, name, invite_token) VALUES (?, ?, ?, ?)').run(id, u[owner], name, token);
  return { id, token };
}
const joins = (c: { token: string }, ...who: string[]) => {
  for (const w of who) assert.equal(typeof E.joinCircle(u[w], c.token, T0), 'object');
};
const makeFriends = (a: string, b: string) => {
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(u[a], u[b]);
  db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)').run(u[b], u[a]);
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
function wish(owner: string, text: string, min: number, max: number, circles: string[], place: string | null = null, at = T0, category = '其他') {
  const id = crypto.randomUUID(), t = new Date(at).toISOString();
  db.prepare(`INSERT INTO wishes (id, user_id, text, place, category, min_people, max_people, status, pooled_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`).run(id, u[owner], text, place, category, min, max, t, t);
  for (const c of circles) db.prepare('INSERT INTO wish_circles (wish_id, circle_id) VALUES (?, ?)').run(id, c);
  return id;
}
function veryFree(who: string, date: string, slot: string, circles: string[], at = T0) {
  db.prepare('INSERT OR REPLACE INTO very_free (user_id, date, slot, circle_ids, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(u[who], date, slot, JSON.stringify(circles), new Date(at).toISOString());
}
function setInterest(who: string, category: string, level: 'like' | 'no') {
  db.prepare('INSERT OR REPLACE INTO interests (user_id, category, level) VALUES (?, ?, ?)').run(u[who], category, level);
}
function updates(who: string, now: number) {
  const r = E.updatesFor(u[who], now);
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
assert.equal(E.joinCircle(u.Alan, uni.token, T0), 'this is your own invite link; send it to friends instead');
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
const ivanC = (db.prepare('SELECT invite_token FROM circles WHERE owner_id = ?').get(u.Ivan) as { invite_token: string }).invite_token;
joins({ token: ivanC }, 'Jade', 'Kai');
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

// --- Time -> Thing (時 -> 事): waking a wish, mutual-friend clique, category filter, meal fallback, quotas ---
const tV = Date.parse('2026-12-20T10:00:00+08:00');
const squad = circle('Mia', '週五團');
joins(squad, 'Ivan', 'Jade', 'Kai', 'Eve');
// Pairwise friendships inside Mia's circle:
// Clique A: {Mia, Ivan, Jade} all mutual friends.
// Kai is friends with Mia only (not Ivan or Jade). Eve is friends with Mia, Ivan, Jade, but blocks KTV.
makeFriends('Ivan', 'Jade');
makeFriends('Eve', 'Ivan');
makeFriends('Eve', 'Jade');
setInterest('Eve', 'KTV', 'no');
setInterest('Jade', 'KTV', 'like');
for (const p of ['Mia', 'Ivan', 'Jade', 'Kai', 'Eve']) free(p, '2026-12-23', 'night');

// Mia has a KTV wish (min 3) with zero +1s; she marks 12/23 night as very_free.
const ktv = wish('Mia', '唱 KTV', 3, 4, [squad.id], null, tV, 'KTV');
veryFree('Mia', '2026-12-23', 'night', [squad.id], tV);
E.tick(tV);
const [pKtv] = proposalsOf(ktv);
assert.ok(pKtv, 'time seed wakes an open wish by expanding to non-+1 mutual friends');
assert.deepEqual(pm(pKtv.id), ['Ivan', 'Jade', 'Mia'], 'only pairwise mutual friends who allow KTV: not Eve (no KTV), not Kai (not friends with Ivan/Jade)');
assert.equal(forProposal('Jade', tV, pKtv.id)[0].proposal.category, 'KTV');
assert.equal(kinds('Eve', tV, 'new_wish').some((x) => x.wish?.wish_id === ktv), false, 'new_wish digest skips categories marked no');
assert.equal(E.poolFor(u.Eve, { hideNo: true }).some((w) => w.wish_id === ktv), false, 'poolFor hideNo skips categories marked no');

// Waking a friend's wish respects recipient intersection: Ivan's wish goes only to {Mia, Jade}, NOT Kai.
const ivanSolo = circle('Ivan', '電影組');
joins(ivanSolo, 'Mia', 'Jade');
const sci = wish('Ivan', '星際效應', 2, 4, [ivanSolo.id], null, tV, '電影');
for (const p of ['Mia', 'Ivan', 'Jade', 'Kai']) free(p, '2026-12-24', 'afternoon');
veryFree('Mia', '2026-12-24', 'afternoon', [squad.id], tV);
E.tick(tV + MIN);
const [pSci] = proposalsOf(sci);
assert.ok(pSci, 'time seed wakes friend wish in recipient intersection');
assert.deepEqual(pm(pSci.id), ['Ivan', 'Jade', 'Mia'], 'never leaks Ivan wish to Kai who did not receive it');

// Non-mealtime with no wish does NOT create a proposal; mealtime (2-person circle) creates an anonymous meal proposal.
const duo = circle('Leo', '兩人吃飯');
joins(duo, 'Kai');
for (const p of ['Leo', 'Kai']) {
  free(p, '2026-12-22', 'afternoon');
  free(p, '2026-12-22', 'dinner');
}
veryFree('Leo', '2026-12-22', 'afternoon', [duo.id], tV);
veryFree('Leo', '2026-12-22', 'dinner', [duo.id], tV);
E.tick(tV + 2 * MIN);
const mealProps = db.prepare("SELECT id, date, slot, activity, status FROM proposals WHERE wish_id IS NULL AND seed_circle_id = ?")
  .all(duo.id) as { id: string; date: string; slot: string; activity: string; status: string }[];
assert.equal(mealProps.length, 1, 'non-mealtime afternoon left empty; mealtime dinner creates fallback');
assert.deepEqual([mealProps[0].date, mealProps[0].slot, mealProps[0].activity], ['2026-12-22', 'dinner', '一起吃晚餐']);
const kaiMeal = forProposal('Kai', tV + 2 * MIN, mealProps[0].id)[0];
assert.equal(kaiMeal.proposal.wish_of, undefined, 'mealtime proposal is anonymous before confirmation');
assert.ok(!kaiMeal.message.includes('Leo'), 'mealtime prompt never names the seed');
assert.equal(kaiMeal.proposal.category, '吃飯');
join_('Leo', mealProps[0].id, tV + 3 * MIN);
join_('Kai', mealProps[0].id, tV + 3 * MIN);
E.tick(tV + 14 * MIN);
assert.equal(forProposal('Kai', tV + 14 * MIN, mealProps[0].id).at(-1)!.proposal.going_with[0], 'Leo');

// Weekly push quota: Jade already received 2 non-+1 pushes (pKtv, pSci) -> blocked from a 3rd non-+1 meal push.
for (const p of ['Mia', 'Jade']) free(p, '2026-12-25', 'lunch');
veryFree('Mia', '2026-12-25', 'lunch', [squad.id], tV + 20 * MIN);
E.tick(tV + 20 * MIN);
const miaLunch = db.prepare("SELECT id FROM proposals WHERE wish_id IS NULL AND seed_circle_id = ? AND date = '2026-12-25' AND slot = 'lunch'").all(squad.id);
assert.equal(miaLunch.length, 0, 'Jade reached weeklyPushLimit=2 so 3rd non-+1 push is blocked');

// Past very_free rows are deleted on tick.
veryFree('Leo', '2026-12-19', 'dinner', [duo.id], tV);
E.tick(tV + 21 * MIN);
assert.equal((db.prepare("SELECT COUNT(*) AS n FROM very_free WHERE date < '2026-12-20'").get() as { n: number }).n, 0);

// Regression 1: Expired Layer 1 on a mealtime slot must NOT cascade into a Layer 2 meal fallback on the same (circle, date, slot).
const tReg = Date.parse('2026-12-21T10:00:00+08:00');
const trio = circle('Eve', '桌遊咖');
joins(trio, 'Alan', 'Bob');
makeFriends('Alan', 'Bob');
for (const p of ['Eve', 'Alan', 'Bob']) free(p, '2026-12-26', 'dinner');
const bg = wish('Eve', '阿瓦隆', 2, 2, [trio.id], null, tReg, '桌遊密室');
veryFree('Eve', '2026-12-26', 'dinner', [trio.id], tReg);
E.tick(tReg);
const [pBg] = proposalsOf(bg);
assert.ok(pBg, 'Layer 1 wakes bg wish');
// Regression 3: max_people=2 caps clique expansion to 2 people (not all 3), preserving the 3rd friend's quota.
assert.equal(pm(pBg.id).length, 2, 'clique capped at max_people=2 so excess friend quota is preserved');
// Let pBg expire without replies, then tick again: must NOT spawn a Layer 2 meal fallback for the same slot.
E.tick(tReg + 180 * MIN);
assert.equal(proposalsOf(bg)[0].status, 'expired');
const cascade = db.prepare("SELECT id FROM proposals WHERE source = 'time_seed' AND seed_circle_id = ? AND date = '2026-12-26' AND slot = 'dinner'").all(trio.id);
assert.equal(cascade.length, 1, 'expired Layer 1 never cascades into Layer 2 on the same (circle, date, slot)');

// Regression 5: Late +1 who is not friends with all existing members of a time_seed proposal is NOT added.
const tLate = Date.parse('2026-12-21T14:00:00+08:00');
const lateC = circle('Dan', '咖啡團');
joins(lateC, 'Eve', 'Kai'); // Eve and Kai are NOT friends
const pourOver = wish('Dan', '手沖咖啡', 2, 4, [lateC.id], null, tLate, '咖啡甜點');
for (const p of ['Dan', 'Eve', 'Kai']) free(p, '2026-12-27', 'afternoon');
veryFree('Dan', '2026-12-27', 'afternoon', [lateC.id], tLate);
E.tick(tLate);
const [pCafe] = proposalsOf(pourOver);
assert.ok(pCafe);
assert.equal(pm(pCafe.id).length, 2, 'only a 2-person mutual clique forms initially');
const outsider = pm(pCafe.id).includes('Eve') ? 'Kai' : 'Eve';
assert.equal(E.plusOne(u[outsider], pourOver, true, tLate + MIN), null);
assert.ok(!pm(pCafe.id).includes(outsider), 'late +1 who is not mutual friends with all time_seed members is not added');

// --- Privacy sweep over everything any user was shown ---
const all = outputs.map((o) => o.text).join('\n');
for (const word of ['seed', 'score', 'hidden', 'user_id', 'member', 'withdrawn', '"n":', 'busy', 'template', 'counts_quota', 'very_free']) {
  assert.ok(!all.includes(word), `no output mentions "${word}"`);
}
for (const o of outputs) {
  for (const item of JSON.parse(o.text) as any[]) {
    if (item.kind !== 'proposal' || item.proposal?.status === 'confirmed') continue;
    const others = NAMES.filter((n) => n !== o.who && n !== item.proposal.wish_of);
    for (const n of others) assert.ok(!JSON.stringify(item).includes(n), `${o.who}: a proposal before confirmation names only the wish owner`);
  }
}
console.log('ENGINE OK');
