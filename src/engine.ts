// Wish pool, +1, slot finding, time seeds (時 -> 事) and the proposal lifecycle (SCOPE.md v3.2).
// Every function takes `now` (ms) so tests can fast-forward time.
//
// Privacy: proposals leave this module only through viewFor(), which shows a user their own status only.
// Other people's replies, counts, scores and seed/quota flags never leave. Before confirmation a wish proposal
// names only the wish owner, and a mealtime time-seed proposal names nobody; the people going see each other
// only after confirmation. Wishes and +1s are shown only to the people who received the wish. Who is free is
// never shown to anyone.
import { randomBytes, randomUUID } from 'node:crypto';
import { config, MEAL_LABELS, SLOTS, SLOT_LABELS, type Slot } from './config.ts';
import { db } from './db.ts';
import { taipeiDate } from './time.ts';

const H = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();
const SLOT_ORDER = (Object.keys(SLOTS) as Slot[]).sort((a, b) => SLOTS[a] - SLOTS[b]);
// Seat order when more people go than max_people: seats kept through a refill, then the owner, then +1 order, then expanded friends.
const KEEP_SCORE = 1;
const OWNER_SCORE = 0; // +1s score -1, -2, ... in the order they came; expanded friends score <= -1000
const WEEKDAYS = '日一二三四五六';
const PROPOSAL_KINDS = ['proposal', 'confirmed', 'changed', 'cancelled', 'no_match'];

type Proposal = {
  id: string; wish_id: string | null; source: 'wish_pool' | 'time_seed'; category: string;
  seed_circle_id: string | null;
  activity: string; date: string; slot: Slot;
  place: string | null; min_people: number; max_people: number;
  status: 'open' | 'cooling' | 'confirmed' | 'expired' | 'cancelled'; deadline_at: string; cooling_until: string | null;
  round: number; // bumped by each refill
  created_at: string;
};
// reply_until is per person: a refill gives a new deadline only to the people it asks again.
type Member = {
  user_id: string; state: string; hidden: number; score: number;
  is_seed: number; counts_quota: number;
  responded_at: string | null; reply_until: string; round: number;
};
export type Wish = {
  id: string; user_id: string; text: string; place: string | null; category: string; tags: string;
  min_people: number; max_people: number; status: 'open' | 'done' | 'expired' | 'removed'; pooled_at: string; created_at: string;
};

export const slotStart = (date: string, slot: Slot) => Date.parse(`${date}T00:00:00+08:00`) + SLOTS[slot] * H;
const deadlineFor = (now: number, start: number) =>
  Math.min(now + config.replyWindowHours * H, start - config.replyBeforeEventHours * H);

const has = (sql: string, ...args: unknown[]) => !!db.prepare(sql).get(...args);
const getProposal = (id: string) => db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Proposal | undefined;
export const getWish = (id: string) => db.prepare('SELECT * FROM wishes WHERE id = ?').get(id) as Wish | undefined;
const membersOf = (pid: string) =>
  db.prepare('SELECT * FROM proposal_members WHERE proposal_id = ? ORDER BY score DESC, responded_at').all(pid) as Member[];
export const nameOf = (id: string) =>
  (db.prepare('SELECT display_name FROM users WHERE id = ?').get(id) as { display_name: string } | undefined)?.display_name ?? '';
const names = (ids: string[]) => ids.map(nameOf).sort();

type Refs = { proposal_id?: string; wish_id?: string; other_id?: string; circle_id?: string };
function addEvent(userId: string, kind: string, now: number, r: Refs = {}) {
  db.prepare('INSERT INTO events (id, user_id, proposal_id, wish_id, other_id, circle_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(), userId, r.proposal_id ?? null, r.wish_id ?? null, r.other_id ?? null, r.circle_id ?? null, kind, iso(now));
}
const lastEvent = (userId: string, pid: string) =>
  (db.prepare(`SELECT kind FROM events WHERE user_id = ? AND proposal_id = ? AND kind IN (${PROPOSAL_KINDS.map(() => '?').join(',')})
    ORDER BY rowid DESC LIMIT 1`).get(userId, pid, ...PROPOSAL_KINDS) as { kind: string } | undefined)?.kind;

/** Runs fn in a transaction, or inside the one already open. */
export function tx<T>(fn: () => T): T {
  if (db.inTransaction) return fn();
  db.exec('BEGIN');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

// --- friends and circles ------------------------------------------------------

export const areFriends = (a: string, b: string) => has('SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?', a, b);

function befriend(a: string, b: string) {
  const ins = db.prepare('INSERT OR IGNORE INTO friends (user_id, friend_id) VALUES (?, ?)');
  ins.run(a, b); ins.run(b, a);
}

/** Either side can end a friendship. Both drop out of each other's circles; nothing is announced. Open proposals stop counting them (advance). */
export function unfriend(a: string, b: string) {
  tx(() => {
    for (const [x, y] of [[a, b], [b, a]]) {
      db.prepare('DELETE FROM friends WHERE user_id = ? AND friend_id = ?').run(x, y);
      db.prepare('DELETE FROM memberships WHERE user_id = ? AND circle_id IN (SELECT id FROM circles WHERE owner_id = ?)').run(y, x);
      db.prepare('DELETE FROM friend_yes WHERE user_id = ? AND other_id = ?').run(x, y); // an old "yes" can't re-friend them
    }
  });
}

export const newToken = () => randomBytes(12).toString('base64url'); // 16 chars

/** Invite link: become friends with its owner and land in that circle. The joiner never sees the circle's name. */
export function joinCircle(userId: string, token: string, now: number): { inviter: string } | string {
  const c = db.prepare('SELECT id, owner_id FROM circles WHERE invite_token = ?').get(token) as { id: string; owner_id: string } | undefined;
  if (!c) return 'invite not found; ask your friend for the link again';
  if (c.owner_id === userId) return 'this is your own invite link; send it to friends instead';
  tx(() => {
    if (!areFriends(userId, c.owner_id)) {
      befriend(userId, c.owner_id);
      addEvent(userId, 'friend_added', now, { other_id: c.owner_id });
    }
    if (db.prepare('INSERT OR IGNORE INTO memberships (circle_id, user_id) VALUES (?, ?)').run(c.id, userId).changes) {
      addEvent(c.owner_id, 'friend_joined', now, { other_id: userId, circle_id: c.id });
    }
  });
  return { inviter: nameOf(c.owner_id) };
}

/** Friends currently in a circle (plus the circle's owner). */
function circleGroup(circleId: string): string[] {
  const c = db.prepare('SELECT owner_id FROM circles WHERE id = ?').get(circleId) as { owner_id: string } | undefined;
  if (!c) return [];
  const members = (db.prepare(`SELECT m.user_id FROM memberships m
    JOIN friends f ON f.user_id = ? AND f.friend_id = m.user_id
    WHERE m.circle_id = ?`).all(c.owner_id, circleId) as { user_id: string }[]).map((r) => r.user_id);
  return [c.owner_id, ...members];
}

// --- interests and quotas -----------------------------------------------------

function interestLevel(userId: string, cat: string): 'like' | 'ok' | 'no' {
  const r = db.prepare('SELECT level FROM interests WHERE user_id = ? AND category = ?').get(userId, cat) as { level: 'like' | 'no' } | undefined;
  return r?.level ?? 'ok';
}

// "其他" category is never filtered out by interests.
const categoryAllowed = (userId: string, cat: string) => cat === '其他' || interestLevel(userId, cat) !== 'no';

function hasTagMatch(userId: string, tagsJson: string): boolean {
  let wTags: string[];
  try { wTags = JSON.parse(tagsJson); } catch { return false; }
  if (!Array.isArray(wTags) || !wTags.length) return false;
  const mine = new Set((db.prepare('SELECT tag FROM user_tags WHERE user_id = ?').all(userId) as { tag: string }[]).map((r) => r.tag));
  return wTags.some((t) => mine.has(t));
}

function withinPushQuota(userId: string, now: number): boolean {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM proposal_members WHERE user_id = ? AND counts_quota = 1 AND pushed_at >= ?')
    .get(userId, iso(now - 7 * 24 * H)) as { n: number }).n;
  return n < config.weeklyPushLimit;
}

function withinSeedQuota(userId: string, now: number): boolean {
  const n = (db.prepare('SELECT COUNT(*) AS n FROM proposal_members WHERE user_id = ? AND is_seed = 1 AND pushed_at >= ?')
    .get(userId, iso(now - 7 * 24 * H)) as { n: number }).n;
  return n < config.weeklySeedLimit;
}

/**
 * Deterministic maximum-score mutual-friend clique containing all `required` users, bounded by `maxSize`.
 * Exact branch-and-bound for up to 25 optional candidates; greedy fallback beyond 25.
 */
function bestClique(required: string[], optional: string[], minSize: number, scoreOf: (id: string) => number, maxSize = Infinity): { people: string[]; score: number } | null {
  const req = [...new Set(required)];
  if (req.length > maxSize) return null;
  for (let i = 0; i < req.length; i++) {
    for (let j = i + 1; j < req.length; j++) if (!areFriends(req[i], req[j])) return null;
  }
  const reqSet = new Set(req);
  const opt = [...new Set(optional)]
    .filter((id) => !reqSet.has(id) && req.every((r) => areFriends(id, r)))
    .sort((a, b) => scoreOf(b) - scoreOf(a) || a.localeCompare(b));

  const baseScore = req.reduce((s, id) => s + scoreOf(id), 0);
  if (req.length + opt.length < minSize) return null;

  const optScores = opt.map(scoreOf);
  let bestPeople: string[] | null = req.length >= minSize ? [...req] : null;
  let bestScore = bestPeople ? baseScore : -Infinity;
  let bestKey = bestPeople ? [...bestPeople].sort().join(',') : '';

  const consider = (chosen: string[], score: number) => {
    if (chosen.length < minSize || chosen.length > maxSize) return;
    if (score > bestScore || (score === bestScore && (!bestPeople || chosen.length > bestPeople.length))) {
      bestScore = score; bestPeople = [...chosen]; bestKey = [...chosen].sort().join(',');
    } else if (score === bestScore && bestPeople && chosen.length === bestPeople.length) {
      const key = [...chosen].sort().join(',');
      if (key < bestKey) { bestPeople = [...chosen]; bestKey = key; }
    }
  };

  if (opt.length <= 25) {
    const adj = opt.map((a, i) => opt.map((b, j) => i !== j && areFriends(a, b)));
    const suffix = new Array<number>(opt.length + 1).fill(0);
    for (let i = opt.length - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + Math.max(0, optScores[i]);
    const pickedIdx: number[] = [];
    const dfs = (idx: number, curScore: number) => {
      consider([...req, ...pickedIdx.map((k) => opt[k])], curScore);
      if (idx >= opt.length) return;
      if (req.length + pickedIdx.length + (opt.length - idx) < minSize) return;
      if (curScore + suffix[idx] < bestScore) return;
      if (req.length + pickedIdx.length < maxSize && pickedIdx.every((k) => adj[idx][k])) {
        pickedIdx.push(idx);
        dfs(idx + 1, curScore + optScores[idx]);
        pickedIdx.pop();
      }
      dfs(idx + 1, curScore);
    };
    dfs(0, baseScore);
  } else {
    const chosen = [...req];
    let score = baseScore;
    for (let i = 0; i < opt.length; i++) {
      if (chosen.length >= maxSize) break;
      if (chosen.every((u) => areFriends(opt[i], u))) {
        chosen.push(opt[i]);
        score += optScores[i];
      }
    }
    consider(chosen, score);
  }
  return bestPeople ? { people: bestPeople, score: bestScore } : null;
}

// --- the pool -----------------------------------------------------------------

/** People who receive the wish: the owner's friends in the circles it was made for. */
function recipients(wishId: string): string[] {
  return (db.prepare(`
    SELECT DISTINCT m.user_id FROM wish_circles wc JOIN wishes w ON w.id = wc.wish_id
    JOIN memberships m ON m.circle_id = wc.circle_id
    JOIN friends f ON f.user_id = w.user_id AND f.friend_id = m.user_id
    WHERE wc.wish_id = ?`).all(wishId) as { user_id: string }[]).map((r) => r.user_id);
}

/** +1s from people who still receive the wish, in the order they came. */
export function plusOners(wishId: string): string[] {
  const r = new Set(recipients(wishId));
  return (db.prepare('SELECT user_id FROM plus_ones WHERE wish_id = ? ORDER BY created_at, rowid').all(wishId) as { user_id: string }[])
    .map((x) => x.user_id).filter((id) => r.has(id));
}
export const plusOneNames = (wishId: string) => names(plusOners(wishId));

/** A wish as someone who received it sees it: never the owner's circles. */
function poolView(userId: string, w: Wish) {
  const plus = plusOners(w.id);
  const v: Record<string, unknown> = {
    wish_id: w.id, title: w.text, category: w.category, from: nameOf(w.user_id),
    min_people: w.min_people, max_people: w.max_people,
    interest: interestLevel(userId, w.category),
  };
  if (w.place) v.place = w.place;
  v.plus_ones = names(plus.filter((id) => id !== userId));
  v.my_plus_one = plus.includes(userId);
  return v;
}

const poolWishes = (userId: string) => db.prepare(`
  SELECT DISTINCT w.* FROM wishes w JOIN wish_circles wc ON wc.wish_id = w.id
  JOIN memberships m ON m.circle_id = wc.circle_id AND m.user_id = ?
  JOIN friends f ON f.user_id = w.user_id AND f.friend_id = ?
  WHERE w.status = 'open' ORDER BY w.created_at DESC`).all(userId, userId) as Wish[];

export function poolFor(userId: string, opts: { category?: string; hideNo?: boolean } = {}) {
  const rank = (w: Wish) => {
    const lv = interestLevel(userId, w.category);
    if (lv === 'like') return hasTagMatch(userId, w.tags) ? 0 : 1;
    if (lv === 'ok' || w.category === '其他') return hasTagMatch(userId, w.tags) ? 2 : 3;
    return 4;
  };
  return poolWishes(userId)
    .filter((w) => (!opts.category || w.category === opts.category) && (!opts.hideNo || categoryAllowed(userId, w.category)))
    .sort((a, b) => rank(a) - rank(b) || b.created_at.localeCompare(a.created_at))
    .map((w) => poolView(userId, w));
}

export function plusOne(userId: string, wishId: string, on: boolean, now: number): string | null {
  const w = getWish(wishId);
  if (!w || w.status !== 'open' || !recipients(wishId).includes(userId)) return 'no such wish in your pool; use get_wish_pool';
  tx(() => {
    if (!on) { db.prepare('DELETE FROM plus_ones WHERE wish_id = ? AND user_id = ?').run(wishId, userId); return; }
    if (!db.prepare('INSERT OR IGNORE INTO plus_ones (wish_id, user_id, created_at) VALUES (?, ?, ?)').run(wishId, userId, iso(now)).changes) return;
    // A late +1 who is free at a proposal still open for replies gets it too.
    // On a time_seed proposal, keep the pairwise mutual-friend invariant intact.
    const p = db.prepare("SELECT * FROM proposals WHERE wish_id = ? AND status IN ('open','cooling')").get(wishId) as Proposal | undefined;
    if (p && now < Date.parse(p.deadline_at) && !has('SELECT 1 FROM proposal_members WHERE proposal_id = ? AND user_id = ?', p.id, userId)
      && available(userId, p.date, p.slot, now)
      && (p.source !== 'time_seed' || membersOf(p.id).every((m) => areFriends(userId, m.user_id)))) {
      addMember(p, w, userId, p.deadline_at, now, 0, 0);
    }
  });
  return null;
}

// --- eligibility ------------------------------------------------------------

/**
 * The slot is held by a proposal the person hasn't heard the end of (incl. "going" but not yet told the outcome,
 * which lasts until the original deadline), or by a plan they're going to. Skipped ones don't count.
 */
function busy(userId: string, date: string, slot: Slot, now: number, exceptPid = ''): boolean {
  return has(`
    SELECT 1 FROM proposal_members pm JOIN proposals p ON p.id = pm.proposal_id
    WHERE pm.user_id = ? AND p.date = ? AND p.slot = ? AND p.id != ? AND pm.hidden = 0 AND pm.state != 'withdrawn'
      AND p.status IN ('open','cooling','confirmed','cancelled')
      AND (pm.state = 'accepted' AND p.status != 'cancelled' OR pm.state != 'accepted' AND pm.reply_until > ?)`,
  userId, date, slot, exceptPid, iso(now));
}

const weekday = (date: string) => new Date(date).getUTCDay();

/**
 * Free time is computed, never uploaded: template open, minus busy marks. Only up to the date the Agent last
 * checked the calendar, and only while the Agent is still pulling updates. Never shown to anyone.
 */
function isFree(userId: string, date: string, slot: Slot, now: number): boolean {
  const u = db.prepare('SELECT checked_through, last_polled_at FROM users WHERE id = ?').get(userId) as
    { checked_through: string | null; last_polled_at: string | null } | undefined;
  if (!u?.checked_through || date > u.checked_through) return false;
  if (!u.last_polled_at || Date.parse(u.last_polled_at) < now - config.offlineHours * H) return false;
  if (has('SELECT 1 FROM busy WHERE user_id = ? AND date = ? AND slot = ?', userId, date, slot)) return false;
  return has('SELECT 1 FROM templates WHERE user_id = ? AND weekday = ? AND slot = ?', userId, weekday(date), slot);
}
const available = (userId: string, date: string, slot: Slot, now: number, exceptPid = '') =>
  isFree(userId, date, slot, now) && !busy(userId, date, slot, now, exceptPid);

/** Slots inside the lead window whose reply deadline is still in the future, earliest first. */
function upcomingSlots(now: number): { date: string; slot: Slot }[] {
  const out: { date: string; slot: Slot }[] = [];
  for (let d = 0; d <= config.leadMaxDays; d++) {
    const date = taipeiDate(new Date(now + d * 24 * H));
    for (const slot of SLOT_ORDER) {
      const start = slotStart(date, slot);
      if (start >= now + config.leadMinHours * H && deadlineFor(now, start) > now) out.push({ date, slot });
    }
  }
  return out;
}

// --- creating proposals -----------------------------------------------------

function seatScore(w: Wish | null, userId: string, isSeed = 0): number {
  if (!w) return isSeed ? OWNER_SCORE : interestLevel(userId, '吃飯') === 'like' ? -10 : -20;
  if (userId === w.user_id) return OWNER_SCORE;
  const idx = plusOners(w.id).indexOf(userId);
  if (idx >= 0) return -(idx + 1);
  const tagBonus = hasTagMatch(userId, w.tags) ? 1 : 0;
  return (interestLevel(userId, w.category) === 'like' ? -1000 : -2000) + tagBonus;
}

function addMember(p: Proposal, w: Wish | null, userId: string, replyUntil: string, now: number, isSeed = 0, countsQuota = 0) {
  db.prepare(`INSERT INTO proposal_members (proposal_id, user_id, state, score, is_seed, counts_quota, pushed_at, reply_until, round)
    VALUES (?, ?, 'invited', ?, ?, ?, ?, ?, ?)`).run(p.id, userId, seatScore(w, userId, isSeed), isSeed, countsQuota, iso(now), replyUntil, p.round);
  addEvent(userId, 'proposal', now, { proposal_id: p.id });
}

function createProposal(w: Wish, date: string, slot: Slot, people: string[], now: number) {
  const id = randomUUID();
  const deadline = iso(deadlineFor(now, slotStart(date, slot)));
  db.prepare(`INSERT INTO proposals (id, wish_id, source, category, activity, date, slot, place, min_people, max_people, status, deadline_at, created_at)
    VALUES (?, ?, 'wish_pool', ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
    .run(id, w.id, w.category, w.text, date, slot, w.place, w.min_people, w.max_people, deadline, iso(now));
  const p = getProposal(id)!;
  for (const u of people) addMember(p, w, u, deadline, now, 0, 0);
}

function createTimeSeedProposal(
  seedUserId: string, circleId: string, w: Wish | null, date: string, slot: Slot,
  people: string[], plusSet: Set<string>, now: number,
) {
  const id = randomUUID();
  const deadline = iso(deadlineFor(now, slotStart(date, slot)));
  const category = w ? w.category : '吃飯';
  const activity = w ? w.text : MEAL_LABELS[slot]!;
  const place = w ? w.place : null;
  const minPeople = w ? w.min_people : 2;
  const maxPeople = w ? w.max_people : Math.max(people.length, 6);
  db.prepare(`INSERT INTO proposals (id, wish_id, source, category, seed_circle_id, activity, date, slot, place, min_people, max_people, status, deadline_at, created_at)
    VALUES (?, ?, 'time_seed', ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
    .run(id, w?.id ?? null, category, circleId, activity, date, slot, place, minPeople, maxPeople, deadline, iso(now));
  const p = getProposal(id)!;
  for (const u of people) {
    const isSeed = u === seedUserId ? 1 : 0;
    const countsQuota = isSeed || (w && (u === w.user_id || plusSet.has(u))) ? 0 : 1;
    addMember(p, w, u, deadline, now, isSeed, countsQuota);
  }
}

/**
 * 事 -> 時: Owner + the +1s reach min_people: among slots where the owner is free, pick the one with the most people free
 * (at least min_people), earliest on ties. A wish that already had a proposal waits for a new +1 (or a renew)
 * before it is tried again, so nobody gets the same wish re-proposed slot after slot.
 */
export function match(now: number) {
  const wishes = db.prepare(`SELECT w.* FROM wishes w WHERE w.status = 'open' AND NOT EXISTS (
    SELECT 1 FROM proposals p WHERE p.wish_id = w.id AND (p.status IN ('open','cooling')
      OR p.created_at >= max(w.pooled_at, COALESCE((SELECT MAX(created_at) FROM plus_ones x WHERE x.wish_id = w.id), ''))))
    ORDER BY w.created_at`).all() as Wish[];
  const slots = upcomingSlots(now);
  for (const w of wishes) {
    const group = [w.user_id, ...plusOners(w.id)];
    if (group.length < w.min_people) continue;
    let best: { date: string; slot: Slot; free: string[] } | null = null;
    for (const s of slots) {
      if (!available(w.user_id, s.date, s.slot, now)) continue;
      const free = group.filter((id) => available(id, s.date, s.slot, now));
      if (free.length >= w.min_people && (!best || free.length > best.free.length)
        && !has('SELECT 1 FROM proposals WHERE wish_id = ? AND date = ? AND slot = ?', w.id, s.date, s.slot)) best = { ...s, free };
    }
    const pick = best;
    if (pick) tx(() => createProposal(w, pick.date, pick.slot, pick.free, now));
  }
}

/**
 * 時 -> 事: Runs after match() so explicit +1 wishes take priority.
 * Every participant in a time-seed proposal must be pairwise mutual friends (a clique).
 * Layer 1: wake an open wish (intersecting the seed's circle and the wish's recipients), expanding to
 *          same-circle friends who did not +1 but allow the category (subject to weeklyPushLimit).
 * Layer 2: if no wish fits and the slot is a mealtime, propose a meal to the best mutual-friend clique
 *          in the seed's circle (min 2 people, anonymous before confirmation).
 */
export function matchTimeSeeds(now: number) {
  const seeds = db.prepare('SELECT user_id, date, slot, circle_ids FROM very_free ORDER BY created_at, user_id, date, slot')
    .all() as { user_id: string; date: string; slot: Slot; circle_ids: string }[];
  if (!seeds.length) return;
  const upcoming = new Set(upcomingSlots(now).map((s) => `${s.date}|${s.slot}`));

  type Candidate = { layer: 1 | 2; score: number; circleId: string; wish: Wish | null; people: string[]; plusSet: Set<string> };

  for (const vf of seeds) {
    if (!upcoming.has(`${vf.date}|${vf.slot}`)) continue;
    if (!available(vf.user_id, vf.date, vf.slot, now)) continue;
    if (!withinSeedQuota(vf.user_id, now)) continue;

    let circleIds: string[];
    try { circleIds = JSON.parse(vf.circle_ids); } catch { continue; }
    let best: Candidate | null = null;

    for (const circleId of circleIds) {
      if (!has('SELECT 1 FROM circles WHERE id = ? AND owner_id = ?', circleId, vf.user_id)) continue;
      // At most one time-seed attempt per (circle, date, slot) so an expired Layer 1 never cascades into Layer 2 spam.
      if (has("SELECT 1 FROM proposals WHERE source = 'time_seed' AND seed_circle_id = ? AND date = ? AND slot = ?", circleId, vf.date, vf.slot)) continue;
      const group = circleGroup(circleId);
      if (group.length < 2) continue;

      // Layer 1: open wishes owned by the seed for this circle, or owned by a friend in this circle and received by the seed.
      const ownWishes = db.prepare(`SELECT w.* FROM wishes w JOIN wish_circles wc ON wc.wish_id = w.id
        WHERE w.status = 'open' AND w.user_id = ? AND wc.circle_id = ? ORDER BY w.created_at`).all(vf.user_id, circleId) as Wish[];
      const friendWishes = poolWishes(vf.user_id).filter((w) => group.includes(w.user_id));
      const seenW = new Set<string>();
      const wishes = [...ownWishes, ...friendWishes].filter((w) => !seenW.has(w.id) && (seenW.add(w.id), true));

      for (const w of wishes) {
        if (has("SELECT 1 FROM proposals WHERE wish_id = ? AND (status IN ('open','cooling') OR (date = ? AND slot = ?))", w.id, vf.date, vf.slot)) continue;
        if (!available(w.user_id, vf.date, vf.slot, now)) continue;
        if (!categoryAllowed(vf.user_id, w.category)) continue;

        const wishPool = new Set([w.user_id, ...recipients(w.id)]);
        const plusSet = new Set(plusOners(w.id));
        const eligible = group.filter((id) =>
          wishPool.has(id)
          && available(id, vf.date, vf.slot, now)
          && (id === w.user_id || plusSet.has(id) || categoryAllowed(id, w.category))
          && (id === vf.user_id || id === w.user_id || plusSet.has(id) || withinPushQuota(id, now)));

        const required = vf.user_id === w.user_id ? [vf.user_id] : [vf.user_id, w.user_id];
        if (!required.every((id) => eligible.includes(id))) continue;

        const scoreOf = (id: string) => {
          if (id === w.user_id) return 100;
          if (plusSet.has(id)) return 50;
          const base = interestLevel(id, w.category) === 'like' ? 20 : 10;
          return base + (hasTagMatch(id, w.tags) ? 5 : 0);
        };
        // Cap clique size at max_people so large circles don't burn weekly push quotas for excess non-+1 friends.
        const clique = bestClique(required, eligible, w.min_people, scoreOf, Math.max(w.max_people, required.length));
        if (clique && (!best || best.layer > 1 || clique.score > best.score)) {
          best = { layer: 1, score: clique.score, circleId, wish: w, people: clique.people, plusSet };
        }
      }

      // Layer 2: mealtime fallback only when no wish matched so far.
      if ((!best || best.layer === 2) && MEAL_LABELS[vf.slot] && categoryAllowed(vf.user_id, '吃飯')) {
        const eligible = group.filter((id) =>
          available(id, vf.date, vf.slot, now)
          && categoryAllowed(id, '吃飯')
          && (id === vf.user_id || withinPushQuota(id, now)));
        const scoreOf = (id: string) => id === vf.user_id ? 100 : interestLevel(id, '吃飯') === 'like' ? 20 : 10;
        const clique = bestClique([vf.user_id], eligible, 2, scoreOf, 6);
        if (clique && (!best || clique.score > best.score)) {
          best = { layer: 2, score: clique.score, circleId, wish: null, people: clique.people, plusSet: new Set() };
        }
      }
    }

    if (best) {
      const pick = best;
      tx(() => createTimeSeedProposal(vf.user_id, pick.circleId, pick.wish, vf.date, vf.slot, pick.people, pick.plusSet, now));
    }
  }
}

// --- lifecycle --------------------------------------------------------------

/** People who were told the plan is on and are still going. Only they ever see each other's names. */
function revealed(pid: string): string[] {
  return (db.prepare(`
    SELECT pm.user_id FROM proposal_members pm JOIN proposals p ON p.id = pm.proposal_id
    WHERE pm.proposal_id = ? AND pm.state = 'accepted' AND p.status IN ('open','cooling','confirmed')
      AND EXISTS (SELECT 1 FROM events e WHERE e.proposal_id = pm.proposal_id AND e.user_id = pm.user_id AND e.kind = 'confirmed')`)
    .all(pid) as { user_id: string }[]).map((r) => r.user_id);
}

/** Anyone whose last word on this proposal was an unanswered push hears it didn't work out (onlyDue: once their own deadline passed). */
function closeOut(pid: string, now: number, onlyDue = false) {
  for (const m of membersOf(pid)) {
    if (onlyDue && Date.parse(m.reply_until) > now) continue;
    if (lastEvent(m.user_id, pid) === 'proposal') addEvent(m.user_id, 'no_match', now, { proposal_id: pid });
  }
}

function pickPlace(p: Proposal, going: string[]): string | null {
  // ponytail: most common anchor among the people going. Replace with transit-time search (Maps API) later.
  const wd = weekday(p.date);
  const useWork = wd >= 1 && wd <= 5 && SLOTS[p.slot] >= 7 && SLOTS[p.slot] < 18;
  const tally = new Map<string, number>();
  for (const id of going) {
    const rows = db.prepare('SELECT kind, label FROM anchors WHERE user_id = ?').all(id) as { kind: string; label: string }[];
    const label = rows.find((r) => r.kind === (useWork ? 'work' : 'home'))?.label ?? rows.find((r) => r.kind === 'home')?.label;
    if (label) tally.set(label, (tally.get(label) ?? 0) + 1);
  }
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** Deadline passed without enough people. A refill that failed falls back; a fresh proposal just expires. */
function lapse(p: Proposal, now: number) {
  if (p.round > 0 || revealed(p.id).length) return fallback(p, now);
  db.prepare("UPDATE proposals SET status = 'expired' WHERE id = ?").run(p.id);
  closeOut(p.id, now);
}

/** Keeps a pairwise mutual-friend subset of accepted members, prioritizing already-revealed people then score order. */
function mutualAccepted(accepted: Member[], shown: Set<string>): Member[] {
  const ordered = [...accepted.filter((m) => shown.has(m.user_id)), ...accepted.filter((m) => !shown.has(m.user_id))];
  const kept: Member[] = [];
  for (const m of ordered) {
    if (kept.every((k) => areFriends(k.user_id, m.user_id))) kept.push(m);
  }
  return kept;
}

/** Moves one proposal forward: open -> cooling -> confirmed, or -> expired. */
export function advance(id: string, now: number) {
  const p = getProposal(id);
  if (!p) return;
  const shownList = revealed(id);
  const shown = new Set(shownList);
  const w = p.wish_id ? getWish(p.wish_id) : undefined;
  let accepted: Member[];
  if (w) {
    // Counts only people who still receive the wish (or already confirmed): someone unfriended or moved out of the circle
    // is cut silently. A wish its owner removed never forms; it runs out at the deadline like any other.
    const ok = new Set([w.user_id, ...recipients(w.id), ...shownList]);
    accepted = w.status === 'removed' ? [] : membersOf(id).filter((m) => m.state === 'accepted' && ok.has(m.user_id));
  } else {
    // Mealtime time-seed proposal: keep only people still in seed_circle_id (or already confirmed).
    const ok = new Set([...(p.seed_circle_id ? circleGroup(p.seed_circle_id) : []), ...shownList]);
    accepted = membersOf(id).filter((m) => m.state === 'accepted' && ok.has(m.user_id));
  }
  if (p.source === 'time_seed') accepted = mutualAccepted(accepted, shown);

  if (p.status === 'open') {
    if (accepted.length >= p.min_people) {
      db.prepare("UPDATE proposals SET status = 'cooling', cooling_until = ? WHERE id = ?").run(iso(Math.min(now + config.cooldownMinutes * 60e3, Date.parse(p.deadline_at))), id); // never past the deadline
    } else if (now >= Date.parse(p.deadline_at)) tx(() => lapse(p, now));
    return;
  }

  if (p.status === 'cooling' && now >= Date.parse(p.cooling_until!)) {
    if (accepted.length < p.min_people) {
      // Someone changed their mind during cooling.
      if (now < Date.parse(p.deadline_at)) db.prepare("UPDATE proposals SET status = 'open', cooling_until = NULL WHERE id = ?").run(id);
      else tx(() => lapse(p, now));
      return;
    }
    const going = accepted.slice(0, p.max_people).map((m) => m.user_id);
    tx(() => {
      const first = !has("SELECT 1 FROM events WHERE proposal_id = ? AND kind = 'confirmed'", id);
      db.prepare("UPDATE proposals SET status = 'confirmed', place = ? WHERE id = ?").run(p.place ?? pickPlace(p, going), id);
      if (p.wish_id) db.prepare("UPDATE wishes SET status = 'done' WHERE id = ? AND status = 'open'").run(p.wish_id);
      const members = membersOf(id);
      for (const m of members) {
        if (going.includes(m.user_id)) addEvent(m.user_id, 'confirmed', now, { proposal_id: id });
        else if (m.state === 'accepted') db.prepare("UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND user_id = ?").run(id, m.user_id);
      }
      // +1s who never got this proposal (busy then) hear the wish is closed; who went is not said.
      // Everyone who got it but isn't going hears "沒對上" only at their own deadline (tick), so timing can't tell them it formed without them.
      if (first && p.wish_id) {
        for (const u of plusOners(p.wish_id)) if (!members.some((m) => m.user_id === u)) addEvent(u, 'wish_closed', now, { wish_id: p.wish_id });
      }
    });
  }
}

// --- dropping out (SCOPE.md 流程 6) ------------------------------------------

/** "週六去不了". Others hear only that the head count changed; then refill -> cancel. */
export function withdraw(userId: string, pid: string, now: number): string | null {
  const p = getProposal(pid);
  if (!p || !revealed(pid).includes(userId)) return 'no confirmed plan with this id; use list_my_plans';
  if (slotStart(p.date, p.slot) <= now) return 'this plan has already started';
  tx(() => {
    db.prepare("UPDATE proposal_members SET state = 'withdrawn' WHERE proposal_id = ? AND user_id = ?").run(pid, userId);
    const left = revealed(pid);
    for (const id of left) addEvent(id, 'changed', now, { proposal_id: pid });
    // Mid-refill (open/cooling) the deadline or cooling check in advance() takes it from here.
    if (p.status === 'confirmed' && left.length < p.min_people) refill(p, now);
  });
  return null;
}

/** Asks eligible friends who are free now and haven't skipped this proposal. Only an explicit "join" brings them in. */
function refill(p: Proposal, now: number) {
  const start = slotStart(p.date, p.slot);
  const deadline = deadlineFor(now, start);
  const members = membersOf(p.id);
  const memberById = new Map(members.map((m) => [m.user_id, m]));
  const open = start - now >= config.refillBeforeEventHours * H && deadline > now;
  const w = p.wish_id ? getWish(p.wish_id)! : null;
  const plus = w ? plusOners(w.id) : [];
  const plusSet = new Set(plus);

  let again: string[] = [];
  let fresh: string[] = [];

  if (open && p.source === 'wish_pool' && w) {
    const fits = (id: string) => (id === w.user_id || plusSet.has(id)) && available(id, p.date, p.slot, now, p.id);
    // Never re-ask someone who skipped (hidden).
    again = members.filter((m) => (m.state === 'invited' || m.state === 'cut') && !m.hidden && fits(m.user_id)).map((m) => m.user_id);
    fresh = plus.filter((id) => !memberById.has(id) && fits(id));
  } else if (open && p.source === 'time_seed') {
    const left = revealed(p.id);
    const leftSet = new Set(left);
    const circlePool = p.seed_circle_id ? circleGroup(p.seed_circle_id) : [];
    const wishPool = w ? new Set([w.user_id, ...recipients(w.id)]) : null;
    const basePool = wishPool
      ? (circlePool.length ? circlePool.filter((id) => wishPool.has(id)) : [...wishPool])
      : circlePool;

    const candidates = basePool.filter((id) => {
      if (leftSet.has(id)) return false;
      const m = memberById.get(id);
      if (m && (m.state === 'withdrawn' || m.hidden)) return false;
      if (!available(id, p.date, p.slot, now, p.id)) return false;
      if (!(w && (id === w.user_id || plusSet.has(id))) && !categoryAllowed(id, p.category)) return false;
      if (!(w && (id === w.user_id || plusSet.has(id))) && !withinPushQuota(id, now)) return false;
      return true;
    });

    const scoreOf = (id: string) => {
      if (w && id === w.user_id) return 100;
      if (plusSet.has(id)) return 50;
      const base = interestLevel(id, p.category) === 'like' ? 20 : 10;
      return base + (w && hasTagMatch(id, w.tags) ? 5 : 0);
    };
    // Maintain pairwise mutual friendship among remaining confirmed people and all refill invitees, bounded by max_people.
    const clique = bestClique(left, candidates, left.length + 1, scoreOf, Math.max(p.max_people, left.length + 1));
    if (clique) {
      const added = clique.people.filter((id) => !leftSet.has(id));
      again = added.filter((id) => memberById.has(id));
      fresh = added.filter((id) => !memberById.has(id));
    }
  }

  if (!again.length && !fresh.length) return fallback(p, now);
  const round = p.round + 1; // the deadline alone can't tell rounds apart: it may come out the same
  db.prepare("UPDATE proposals SET status = 'open', deadline_at = ?, cooling_until = NULL, round = ? WHERE id = ?").run(iso(deadline), round, p.id);
  db.prepare("UPDATE proposal_members SET score = ?, reply_until = ?, round = ? WHERE proposal_id = ? AND state = 'accepted'")
    .run(KEEP_SCORE, iso(deadline), round, p.id);
  for (const id of again) {
    const countsQuota = p.source === 'time_seed' && !(w && (id === w.user_id || plusSet.has(id))) ? 1 : 0;
    db.prepare("UPDATE proposal_members SET state = 'invited', responded_at = NULL, pushed_at = ?, counts_quota = ?, reply_until = ?, round = ? WHERE proposal_id = ? AND user_id = ?")
      .run(iso(now), countsQuota, iso(deadline), round, p.id, id);
    addEvent(id, 'proposal', now, { proposal_id: p.id });
  }
  const p2 = getProposal(p.id)!;
  for (const id of fresh) {
    const countsQuota = p.source === 'time_seed' && !(w && (id === w.user_id || plusSet.has(id))) ? 1 : 0;
    addMember(p2, w, id, iso(deadline), now, 0, countsQuota);
  }
}

/** No refill possible: cancel, and the wish goes back to the pool. */
function fallback(p: Proposal, now: number) {
  const left = revealed(p.id);
  // People who joined the refill round but were never confirmed are treated like anyone cut.
  db.prepare(`UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND state = 'accepted'
    AND user_id NOT IN (${left.map(() => '?').join(',') || "''"})`).run(p.id, ...left);
  db.prepare("UPDATE proposals SET status = 'cancelled' WHERE id = ?").run(p.id);
  if (p.wish_id) db.prepare("UPDATE wishes SET status = 'open', pooled_at = ? WHERE id = ? AND status = 'done'").run(iso(now), p.wish_id);
  for (const id of left) addEvent(id, 'cancelled', now, { proposal_id: p.id });
  // Everyone else hears "沒對上" at their own deadline, as if nothing happened in between.
  closeOut(p.id, now, true);
}

/** People going to a plan with you who aren't your friends yet. */
const strangersAt = (userId: string, pid: string) => revealed(pid).filter((id) => id !== userId && !areFriends(userId, id));

export function tick(now: number) {
  // Free time is the most private data: past days are deleted, not kept.
  const today = taipeiDate(new Date(now));
  const yesterday = taipeiDate(new Date(now - 24 * H));
  db.prepare('DELETE FROM busy WHERE date < ?').run(today);
  db.prepare('DELETE FROM very_free WHERE date < ?').run(today);
  // Wishes with no plan leave the pool after WISH_POOL_DAYS; the owner's Agent asks whether to renew.
  const stale = db.prepare(`SELECT id, user_id FROM wishes w WHERE status = 'open' AND pooled_at < ?
    AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.wish_id = w.id AND p.status IN ('open','cooling'))`)
    .all(iso(now - config.wishPoolDays * 24 * H)) as { id: string; user_id: string }[];
  for (const w of stale) tx(() => {
    db.prepare("UPDATE wishes SET status = 'expired' WHERE id = ?").run(w.id);
    addEvent(w.user_id, 'wish_expired', now, { wish_id: w.id });
  });
  const live = db.prepare("SELECT id FROM proposals WHERE status IN ('open','cooling')").all() as { id: string }[];
  for (const { id } of live) advance(id, now);
  // Then (after plans at their deadline were settled) people not going hear "沒對上" once their own deadline passes,
  // before match() may offer them the same slot again.
  const due = db.prepare(`SELECT DISTINCT p.id FROM proposals p JOIN proposal_members pm ON pm.proposal_id = p.id
    WHERE pm.reply_until <= ? AND p.date >= ?`).all(iso(now), yesterday) as { id: string }[];
  for (const { id } of due) closeOut(id, now, true);
  // Once a plan has started, people who went together but aren't friends are asked whether to add each other.
  const started = db.prepare("SELECT id, date, slot FROM proposals WHERE status = 'confirmed' AND date BETWEEN ? AND ?")
    .all(yesterday, today) as { id: string; date: string; slot: Slot }[];
  for (const p of started.filter((p) => slotStart(p.date, p.slot) <= now)) {
    for (const u of revealed(p.id)) {
      if (strangersAt(u, p.id).length && !has("SELECT 1 FROM events WHERE user_id = ? AND proposal_id = ? AND kind = 'friend_suggest'", u, p.id)) {
        addEvent(u, 'friend_suggest', now, { proposal_id: p.id });
      }
    }
  }
  match(now);
  matchTimeSeeds(now);
}

/** "要新增好友嗎？" A pair becomes friends once both said yes; a missing yes is never shown. */
export function answerFriends(userId: string, pid: string, yes: string[], now: number): string | null {
  const p = getProposal(pid);
  if (!p || p.status !== 'confirmed' || !revealed(pid).includes(userId)) return 'no such plan; use the proposal_id from the friend suggestion';
  const allowed = strangersAt(userId, pid);
  if (yes.some((id) => !allowed.includes(id))) return 'person_id must be someone from this plan who is not your friend yet';
  tx(() => {
    for (const id of new Set(yes)) {
      db.prepare('INSERT OR IGNORE INTO friend_yes (proposal_id, user_id, other_id) VALUES (?, ?, ?)').run(pid, userId, id);
      if (has('SELECT 1 FROM friend_yes WHERE proposal_id = ? AND user_id = ? AND other_id = ?', pid, id, userId)) {
        befriend(userId, id);
        addEvent(userId, 'friend_added', now, { other_id: id });
        addEvent(id, 'friend_added', now, { other_id: userId });
      }
    }
  });
  return null;
}

// --- what users see -----------------------------------------------------------

const fmtTime = (ms: number) => {
  const t = new Date(ms + 8 * H).toISOString();
  return `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${t.slice(11, 16)}`;
};
const whenLabel = (date: string, slot: Slot) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAYS[weekday(date)]}）${SLOT_LABELS[slot]}`;

/** Replies are taken until the person's own deadline, even after the plan formed (a late "join" is taken silently). */
// A plan that fell through still looks open to the people not told yet (they hear at their own deadline).
const canReply = (p: Proposal, me: Member, now: number) =>
  (p.status === 'open' || p.status === 'cooling' || p.status === 'confirmed' || (p.status === 'cancelled' && me.state !== 'accepted'))
  && now < Date.parse(me.reply_until);
/** Counts toward the plan: a reply in the round currently asking this person. Anything else is taken silently. */
const inRound = (p: Proposal, me: Member) => (p.status === 'open' || p.status === 'cooling') && me.round === p.round;

/** The single exit point for proposal data. Returns null if the user is not part of it. */
export function viewFor(userId: string, proposalId: string, now: number) {
  const p = getProposal(proposalId);
  const me = p && (db.prepare('SELECT * FROM proposal_members WHERE proposal_id = ? AND user_id = ?').get(p.id, userId) as Member | undefined);
  if (!p || !me) return null;

  const shown = revealed(p.id);
  let status: 'awaiting_reply' | 'going' | 'skipped' | 'confirmed' | 'closed';
  if (shown.includes(userId)) status = 'confirmed';
  else if (canReply(p, me, now) && me.state !== 'withdrawn') status = me.state === 'accepted' || me.state === 'cut' ? 'going' : me.hidden ? 'skipped' : 'awaiting_reply';
  else status = 'closed';

  const w = p.wish_id ? getWish(p.wish_id) : undefined;
  const view: Record<string, any> = {
    proposal_id: p.id,
    activity: p.activity,
    category: p.category,
    when: whenLabel(p.date, p.slot),
    date: p.date,
    slot: p.slot,
    status,
  };
  if (w) view.wish_of = w.user_id === userId ? 'me' : nameOf(w.user_id);
  // Before confirmation only the wish's own place shows; a place picked from the anchors of the people going never does.
  const place = status === 'confirmed' ? p.place : (w?.place ?? null);
  if (place) view.place = place;
  if (status === 'awaiting_reply' || status === 'skipped' || status === 'going') view.reply_by = fmtTime(Date.parse(me.reply_until));
  if (status === 'confirmed') view.going_with = names(shown.filter((id) => id !== userId));
  return view;
}

function message(kind: string, v: Record<string, any>): string {
  const where = v.place ? `，地點：${v.place}` : '';
  const what = !v.wish_of ? v.activity : v.wish_of === 'me' ? `你的願望「${v.activity}」` : `${v.wish_of} 的「${v.activity}」`;
  if (kind === 'proposal' && v.status === 'closed') return `「${v.activity}」這次時間沒對上。`;
  if (kind === 'proposal') return `${v.when}有個提案：${what}${where}。要去還是略過？請在 ${v.reply_by} 前回覆。`;
  if (kind === 'confirmed' || kind === 'changed' || kind === 'cancelled') {
    if (v.status !== 'confirmed') return `「${v.activity}」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。`;
    if (kind === 'changed') return `「${v.activity}」人數有變動，現在${v.going_with.length ? `是你和 ${v.going_with.join('、')}` : '只剩你'}。`;
    return `成團了！${v.when}${v.activity}${where || '，地點可以在群組再討論'}，一起去的有：${v.going_with.join('、')}。請在主人的行事曆寫一筆私人事件，不要加來賓。`;
  }
  return `「${v.activity}」這次時間沒對上。`;
}

type Ev = { id: string; kind: string; proposal_id: string | null; wish_id: string | null; other_id: string | null; circle_id: string | null };

/** Pure read: recent updates with stable ids. The caller (the Agent) remembers which ids it already showed. */
export function updatesFor(userId: string, now: number) {
  const since = iso(now - config.updatesLookbackHours * H);
  const events = db.prepare(`SELECT id, kind, proposal_id, wish_id, other_id, circle_id FROM events
    WHERE user_id = ? AND created_at > ? ORDER BY created_at, rowid`).all(userId, since) as Ev[];
  const out = events.flatMap((e): Record<string, any>[] => {
    const base = { update_id: e.id, kind: e.kind };
    if (PROPOSAL_KINDS.includes(e.kind)) {
      const v = viewFor(userId, e.proposal_id!, now);
      if (!v || ((e.kind === 'confirmed' || e.kind === 'changed') && v.status !== 'confirmed')) return []; // superseded by 'cancelled'
      if (e.kind === 'proposal' && v.status === 'confirmed') return []; // superseded by 'confirmed'
      return [{ ...base, message: message(e.kind, v), proposal: v }];
    }
    if (e.kind === 'friend_suggest') {
      const v = viewFor(userId, e.proposal_id!, now);
      const people = strangersAt(userId, e.proposal_id!).map((id) => ({ person_id: id, name: nameOf(id) }));
      if (!v || v.status !== 'confirmed' || !people.length) return [];
      return [{ ...base, proposal_id: e.proposal_id, people,
        message: `你跟 ${people.map((x) => x.name).join('、')} 一起參加過「${v.activity}」，要新增好友嗎？` }];
    }
    if (e.kind === 'wish_closed') {
      const w = getWish(e.wish_id!)!;
      return [{ ...base, wish_id: w.id, message: `你 +1 的「${w.text}」已經有一場成團，沒排到你。要不要自己許一個一樣的？` }];
    }
    if (e.kind === 'wish_expired') {
      const w = getWish(e.wish_id!)!;
      if (w.status !== 'expired') return []; // renewed since
      return [{ ...base, wish_id: w.id, message: `「${w.text}」放進許願池 ${config.wishPoolDays} 天還沒成團，要續放嗎？` }];
    }
    if (e.kind === 'friend_joined' || e.kind === 'friend_added') {
      if (!areFriends(userId, e.other_id!)) return [];
      const circle = e.circle_id && (db.prepare('SELECT name FROM circles WHERE id = ?').get(e.circle_id) as { name: string } | undefined)?.name;
      return [{ ...base, message: e.kind === 'friend_joined'
        ? `${nameOf(e.other_id!)} 透過你的連結加入了，已放進「${circle}」。`
        : `你和 ${nameOf(e.other_id!)} 成為好友。` }];
    }
    return [];
  });
  // New wishes in the pool: the Agent bundles these into at most one message a day.
  for (const w of poolWishes(userId).filter((w) => w.created_at > since && categoryAllowed(userId, w.category)).reverse()) {
    out.push({ update_id: `wish-${w.id}`, kind: 'new_wish', message: `${nameOf(w.user_id)}：${w.text}`, wish: poolView(userId, w) });
  }
  return out;
}

export function respond(userId: string, proposalId: string, answer: 'join' | 'skip', now: number): string | null {
  const p = getProposal(proposalId);
  const me = p && (db.prepare('SELECT * FROM proposal_members WHERE proposal_id = ? AND user_id = ?').get(p.id, userId) as Member | undefined);
  if (!p || !me) return 'no such proposal';
  if (revealed(p.id).includes(userId)) return 'you are already going; to drop out use withdraw_from_plan';
  if (me.state === 'withdrawn' || !canReply(p, me, now)) return 'this proposal is closed';
  if (answer === 'join' && busy(userId, p.date, p.slot, now, p.id)) return 'the user already has another plan or proposal at this time; skip that one first';
  if (answer === 'join') {
    // Outside the current round (plan formed, or a refill that didn't ask again) a join is taken silently
    // and answered with "沒對上" at the person's deadline, like anyone not picked.
    const state = inRound(p, me) ? 'accepted' : 'cut';
    db.prepare("UPDATE proposal_members SET state = ?, hidden = 0, responded_at = ? WHERE proposal_id = ? AND user_id = ?")
      .run(state, iso(now), p.id, userId);
  } else {
    // Skip is treated like no reply everywhere. `hidden` is kept only so a refill of this proposal won't ask again.
    db.prepare("UPDATE proposal_members SET state = 'invited', hidden = 1, responded_at = NULL WHERE proposal_id = ? AND user_id = ?")
      .run(p.id, userId);
  }
  advance(p.id, now);
  return null;
}

/** Upcoming plans the user is going to (for "週六去不了" -> which one). */
export function plansFor(userId: string, now: number) {
  const rows = db.prepare(`
    SELECT p.id, p.date, p.slot FROM proposals p JOIN proposal_members pm ON pm.proposal_id = p.id
    WHERE pm.user_id = ? AND pm.state = 'accepted' AND p.status IN ('open','cooling','confirmed') ORDER BY p.date`)
    .all(userId) as { id: string; date: string; slot: Slot }[];
  return rows.filter((r) => slotStart(r.date, r.slot) > now)
    .map((r) => viewFor(userId, r.id, now)!).filter((v) => v.status === 'confirmed');
}
