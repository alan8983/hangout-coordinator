// Matching + proposal lifecycle (SCOPE.md "配對規則" / "提案生命週期").
// Every function takes `now` (ms) so tests can fast-forward time.
//
// Privacy: the only way a proposal leaves this module is viewFor(), which shows a user
// their own status only. is_seed, other people's replies, counts and scores never leave.
// Member names appear only after confirmation, and only to the people going.
import { randomUUID } from 'node:crypto';
import { config, SLOTS, SLOT_LABELS, type Category, type Slot } from './config.ts';
import { db } from './db.ts';
import { taipeiDate } from './time.ts';

const H = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();
const SLOT_ORDER = (Object.keys(SLOTS) as Slot[]).sort((a, b) => SLOTS[a] - SLOTS[b]);
const MEALS: Partial<Record<Slot, string>> = { breakfast: '一起吃早餐', lunch: '一起吃午餐', dinner: '一起吃晚餐' };
// Candidates score at most 4 (very free 2 + liked category 1 + shared tag 1).
const SEED_SCORE = 10; // the seed and the wish owner are never the ones cut when over max
const KEEP_SCORE = SEED_SCORE + 1; // people already confirmed keep their seat when a plan is refilled
const WEEKDAYS = '日一二三四五六';

type Proposal = {
  id: string; circle_id: string; wish_id: string | null; activity: string; date: string; slot: Slot;
  place: string | null; min_people: number; max_people: number;
  status: 'open' | 'cooling' | 'confirmed' | 'expired' | 'cancelled'; deadline_at: string; cooling_until: string | null;
  round: number; // bumped by each refill
};
// reply_until is per person: a refill gives a new deadline only to the people it asks again.
type Member = { user_id: string; is_seed: number; state: string; hidden: number; score: number; responded_at: string | null; reply_until: string; round: number };
type Wish = {
  id: string; user_id: string; text: string; place: string | null; category: Category; tags: string;
  min_people: number; max_people: number; level: string;
};
type Activity = {
  wish_id: string | null; owner: string | null; text: string; place: string | null; category: Category; tags: string[]; min: number; max: number;
};
type Candidate = { user_id: string; score: number };

export const slotStart = (date: string, slot: Slot) => Date.parse(`${date}T00:00:00+08:00`) + SLOTS[slot] * H;
const deadlineFor = (now: number, start: number) =>
  Math.min(now + config.replyWindowHours * H, start - config.replyBeforeEventHours * H);

const getProposal = (id: string) => db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Proposal | undefined;
const membersOf = (pid: string) =>
  db.prepare('SELECT * FROM proposal_members WHERE proposal_id = ? ORDER BY score DESC, responded_at').all(pid) as Member[];
const fromWish = (w: Wish): Activity => ({
  wish_id: w.id, owner: w.user_id, text: w.text, place: w.place, category: w.category, tags: JSON.parse(w.tags), min: w.min_people, max: w.max_people,
});
/** The no-wish fallback: only at breakfast, lunch and dinner. */
const mealAt = (slot: Slot): Activity | null => MEALS[slot]
  ? { wish_id: null, owner: null, text: MEALS[slot]!, place: null, category: '吃飯', tags: [], min: 2, max: 6 }
  : null;

function addEvent(userId: string, proposalId: string, kind: string, now: number) {
  db.prepare('INSERT INTO events (id, user_id, proposal_id, kind, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(randomUUID(), userId, proposalId, kind, iso(now));
}
const lastEvent = (userId: string, pid: string) =>
  (db.prepare('SELECT kind FROM events WHERE user_id = ? AND proposal_id = ? ORDER BY rowid DESC LIMIT 1').get(userId, pid) as
    { kind: string } | undefined)?.kind;

/** People who were told the plan is on and are still going. Only they ever see names. */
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
    if (lastEvent(m.user_id, pid) === 'proposal') addEvent(m.user_id, pid, 'no_match', now);
  }
}

// --- eligibility ------------------------------------------------------------

/**
 * The slot is held by a proposal the person hasn't heard the end of (incl. "going" but not yet told the outcome,
 * which lasts until the original deadline), or by a plan they're going to. Skipped ones don't count.
 */
function busy(userId: string, date: string, slot: Slot, now: number, exceptPid = ''): boolean {
  return !!db.prepare(`
    SELECT 1 FROM proposal_members pm JOIN proposals p ON p.id = pm.proposal_id
    WHERE pm.user_id = ? AND p.date = ? AND p.slot = ? AND p.id != ? AND pm.hidden = 0 AND pm.state != 'withdrawn'
      AND p.status IN ('open','cooling','confirmed','cancelled')
      AND (pm.state = 'accepted' AND p.status != 'cancelled' OR pm.state != 'accepted' AND pm.reply_until > ?)`)
    .get(userId, date, slot, exceptPid, iso(now));
}

const weekday = (date: string) => new Date(date).getUTCDay();
const has = (sql: string, ...args: unknown[]) => !!db.prepare(sql).get(...args);

/**
 * Free time is computed, never uploaded: very free > template open, minus busy marks.
 * Only up to the date the Agent last checked the calendar, and only while the Agent is still pulling updates.
 */
function freeLevel(userId: string, date: string, slot: Slot, now: number): 'active' | 'passive' | undefined {
  const u = db.prepare('SELECT checked_through, last_polled_at FROM users WHERE id = ?').get(userId) as
    { checked_through: string | null; last_polled_at: string | null } | undefined;
  if (!u?.checked_through || date > u.checked_through) return;
  if (!u.last_polled_at || Date.parse(u.last_polled_at) < now - config.offlineHours * H) return;
  if (has('SELECT 1 FROM busy WHERE user_id = ? AND date = ? AND slot = ?', userId, date, slot)) return;
  if (has('SELECT 1 FROM very_free WHERE user_id = ? AND date = ? AND slot = ?', userId, date, slot)) return 'active';
  if (has('SELECT 1 FROM templates WHERE user_id = ? AND weekday = ? AND slot = ?', userId, weekday(date), slot)) return 'passive';
}

const interestOf = (userId: string, category: Category) =>
  (db.prepare('SELECT level FROM interests WHERE user_id = ? AND category = ?').get(userId, category) as { level: string } | undefined)?.level;

/** Category filter: "別找我" excludes, except for "其他" and the wish's owner. */
const fits = (userId: string, act: Activity) =>
  act.category === '其他' || act.owner === userId || interestOf(userId, act.category) !== 'no';

/** Filter candidates for one activity and add the bonus: +1 for a liked category, +1 for a shared custom tag. */
function forActivity(cands: Candidate[], act: Activity): Candidate[] {
  return cands.filter((c) => fits(c.user_id, act)).map((c) => {
    const tagHit = act.tags.length > 0 &&
      has(`SELECT 1 FROM tags WHERE user_id = ? AND tag IN (${act.tags.map(() => '?').join(',')})`, c.user_id, ...act.tags);
    return { ...c, score: c.score + (interestOf(c.user_id, act.category) === 'like' ? 1 : 0) + (tagHit ? 1 : 0) };
  });
}

/** Proposals this person triggered as seed in the last 7 days. */
const seedsThisWeek = (userId: string, now: number) =>
  (db.prepare('SELECT COUNT(*) AS n FROM proposal_members WHERE user_id = ? AND is_seed = 1 AND pushed_at > ?')
    .get(userId, iso(now - 7 * 24 * H)) as { n: number }).n;

/**
 * Matching starts once MIN_CIRCLE_SIZE members have a weekly template, after a random delay picked the first
 * time that happens (so the creator can't tell from timing who the third person was).
 */
export function circleReady(circleId: string, now: number): boolean {
  const c = db.prepare('SELECT matching_at FROM circles WHERE id = ?').get(circleId) as { matching_at: string | null } | undefined;
  if (!c) return false;
  if (c.matching_at) return Date.parse(c.matching_at) <= now;
  const n = (db.prepare(`SELECT COUNT(DISTINCT t.user_id) AS n FROM templates t
    JOIN memberships m ON m.user_id = t.user_id AND m.circle_id = ?`).get(circleId) as { n: number }).n;
  if (n < config.minCircleSize) return false;
  const at = now + Math.random() * config.matchDelayMaxMinutes * 60e3;
  db.prepare('UPDATE circles SET matching_at = ? WHERE id = ?').run(iso(at), circleId);
  return at <= now;
}

/** Non-seed pushes in the last 7 days (rolling). Being the seed never counts. */
function pushesThisWeek(userId: string, now: number): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM proposal_members WHERE user_id = ? AND is_seed = 0 AND pushed_at > ?')
    .get(userId, iso(now - 7 * 24 * H)) as { n: number }).n;
}

/** Circle members (other than `exclude`) who are free at the slot, not busy, and under the push cap. */
function candidates(circleId: string, date: string, slot: Slot, exclude: string, now: number): Candidate[] {
  const ids = db.prepare('SELECT user_id FROM memberships WHERE circle_id = ? AND user_id != ?').all(circleId, exclude) as { user_id: string }[];
  return ids.flatMap(({ user_id }) => {
    const level = freeLevel(user_id, date, slot, now);
    if (!level || busy(user_id, date, slot, now) || pushesThisWeek(user_id, now) >= config.weeklyPushCap) return [];
    return [{ user_id, score: level === 'active' ? 2 : 1 }];
  });
}

/** Slots inside the lead window whose reply deadline is still in the future. */
function upcomingSlots(now: number): { date: string; slot: Slot; start: number }[] {
  const out: { date: string; slot: Slot; start: number }[] = [];
  for (let d = 0; d <= config.leadMaxDays; d++) {
    const date = taipeiDate(new Date(now + d * 24 * H));
    for (const slot of SLOT_ORDER) {
      const start = slotStart(date, slot);
      if (start >= now + config.leadMinHours * H && deadlineFor(now, start) > now) out.push({ date, slot, start });
    }
  }
  return out;
}

/** Active wishes visible in the circle: scoped to it, or open to all circles of an owner who is in it. */
function circleWishes(circleId: string): Wish[] {
  return db.prepare(`
    SELECT w.* FROM wishes w JOIN memberships m ON m.user_id = w.user_id AND m.circle_id = ?
    WHERE w.active = 1 AND (w.circle_id IS NULL OR w.circle_id = ?)
      AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.wish_id = w.id AND p.status IN ('open','cooling'))
    ORDER BY w.created_at`).all(circleId, circleId) as Wish[];
}

function alreadyProposed(circleId: string, act: Activity, date: string, slot: Slot): boolean {
  return !!db.prepare('SELECT 1 FROM proposals WHERE circle_id = ? AND date = ? AND slot = ? AND activity = ? AND wish_id IS ?')
    .get(circleId, date, slot, act.text, act.wish_id);
}

// --- creating proposals -----------------------------------------------------

function createProposal(circleId: string, act: Activity, date: string, slot: Slot, seedId: string, others: Candidate[], now: number): string {
  const id = randomUUID();
  db.prepare(`INSERT INTO proposals (id, circle_id, wish_id, activity, date, slot, place, min_people, max_people, status, deadline_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
    .run(id, circleId, act.wish_id, act.text, date, slot, act.place, act.min, act.max, iso(deadlineFor(now, slotStart(date, slot))), iso(now));
  const deadline = iso(deadlineFor(now, slotStart(date, slot)));
  const ins = db.prepare(`INSERT INTO proposal_members (proposal_id, user_id, is_seed, state, score, pushed_at, reply_until)
    VALUES (?, ?, ?, 'invited', ?, ?, ?)`);
  for (const m of [{ user_id: seedId, score: SEED_SCORE, seed: 1 }, ...others.map((o) => ({ ...o, seed: 0 }))]) {
    const score = m.user_id === act.owner ? SEED_SCORE : m.score; // the wish owner always gets a seat too
    ins.run(id, m.user_id, m.seed, score, iso(now), deadline);
    addEvent(m.user_id, id, 'proposal', now); // identical for seed and others
  }
  return id;
}

/** Best match for a seed at a given slot: an activity plus the people to invite. */
function matchAt(circleId: string, seedId: string, date: string, slot: Slot, wishes: Wish[], now: number) {
  if (!freeLevel(seedId, date, slot, now) || busy(seedId, date, slot, now)) return null;
  const base = candidates(circleId, date, slot, seedId, now);
  for (const w of wishes) {
    const act = fromWish(w);
    if (!fits(seedId, act)) continue;
    const others = forActivity(base, act);
    if (w.user_id !== seedId && !others.some((o) => o.user_id === w.user_id)) continue; // wish owner must be free too
    if (others.length + 1 >= w.min_people && !alreadyProposed(circleId, act, date, slot)) return { act, others };
  }
  const meal = mealAt(slot);
  if (meal && fits(seedId, meal)) {
    const others = forActivity(base, meal);
    if (others.length >= 1 && !alreadyProposed(circleId, meal, date, slot)) return { act: meal, others };
  }
  return null;
}

/** Seeds push proposals. Without a seed nothing is proposed: no forced plans, and no way to probe who is free. */
export function match(now: number) {
  const circles = (db.prepare('SELECT id FROM circles').all() as { id: string }[]).filter((c) => circleReady(c.id, now));
  const slots = upcomingSlots(now);
  const underSeedCap = (userId: string) => seedsThisWeek(userId, now) < config.weeklySeedCap;
  for (const { id: circle_id } of circles) {
    // Seed wishes: pick the slot with the most eager people, earliest on ties. No meal fallback here.
    for (const w of circleWishes(circle_id).filter((w) => w.level === 'active')) {
      let best: { date: string; slot: Slot; others: Candidate[]; score: number } | null = null;
      for (const s of slots) {
        const m = matchAt(circle_id, w.user_id, s.date, s.slot, [w], now);
        if (!m || m.act.wish_id !== w.id) continue;
        const score = m.others.reduce((t, o) => t + o.score, 0);
        if (!best || score > best.score) best = { ...s, others: m.others, score };
      }
      if (best && underSeedCap(w.user_id)) createProposal(circle_id, fromWish(w), best.date, best.slot, w.user_id, best.others, now);
    }
    // Seed slots ("very free"): fill with any wish in the circle, else a meal at meal times.
    const seedSlots = db.prepare(`
      SELECT v.user_id, v.date, v.slot FROM very_free v JOIN memberships m ON m.user_id = v.user_id AND m.circle_id = ?`)
      .all(circle_id) as { user_id: string; date: string; slot: Slot }[];
    for (const s of slots) {
      for (const a of seedSlots.filter((x) => x.date === s.date && x.slot === s.slot)) {
        const m = matchAt(circle_id, a.user_id, s.date, s.slot, circleWishes(circle_id), now);
        if (m && underSeedCap(a.user_id)) createProposal(circle_id, m.act, s.date, s.slot, a.user_id, m.others, now);
      }
    }
  }
}

// --- lifecycle --------------------------------------------------------------

function pickPlace(p: Proposal, going: Member[]): string | null {
  // ponytail: most common anchor among the people going. Replace with transit-time search (Maps API) later.
  const weekday = new Date(p.date).getUTCDay();
  const useWork = weekday >= 1 && weekday <= 5 && SLOTS[p.slot] >= 7 && SLOTS[p.slot] < 18;
  const tally = new Map<string, number>();
  for (const m of going) {
    const rows = db.prepare('SELECT kind, label FROM anchors WHERE user_id = ?').all(m.user_id) as { kind: string; label: string }[];
    const label = rows.find((r) => r.kind === (useWork ? 'work' : 'home'))?.label ?? rows.find((r) => r.kind === 'home')?.label;
    if (label) tally.set(label, (tally.get(label) ?? 0) + 1);
  }
  return [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** The plan fell through after it had retired its wish (the owner went): the wish goes back to its owner. */
function restoreWish(p: Proposal) {
  if (p.wish_id && has(`SELECT 1 FROM events e JOIN wishes w ON w.id = ? AND w.user_id = e.user_id
    WHERE e.proposal_id = ? AND e.kind = 'confirmed'`, p.wish_id, p.id)) db.prepare('UPDATE wishes SET active = 1 WHERE id = ?').run(p.wish_id);
}

/** Deadline passed without enough people. A refill that failed falls back; a fresh proposal just expires. */
function lapse(p: Proposal, now: number) {
  if (revealed(p.id).length) return fallback(p, now);
  db.prepare("UPDATE proposals SET status = 'expired' WHERE id = ?").run(p.id);
  restoreWish(p);
  closeOut(p.id, now);
}

/** Moves one proposal forward: open -> cooling -> confirmed, or -> expired. */
export function advance(id: string, now: number) {
  const p = getProposal(id);
  if (!p) return;
  const accepted = membersOf(id).filter((m) => m.state === 'accepted');

  if (p.status === 'open') {
    if (accepted.length >= p.min_people) {
      db.prepare("UPDATE proposals SET status = 'cooling', cooling_until = ? WHERE id = ?").run(iso(Math.min(now + config.cooldownMinutes * 60e3, Date.parse(p.deadline_at))), id); // never past the deadline
    } else if (now >= Date.parse(p.deadline_at)) lapse(p, now);
    return;
  }

  if (p.status === 'cooling' && now >= Date.parse(p.cooling_until!)) {
    if (accepted.length < p.min_people) {
      // Someone changed their mind during cooling.
      if (now < Date.parse(p.deadline_at)) db.prepare("UPDATE proposals SET status = 'open', cooling_until = NULL WHERE id = ?").run(id);
      else lapse(p, now);
      return;
    }
    const going = accepted.slice(0, p.max_people);
    const goingIds = new Set(going.map((m) => m.user_id));
    db.exec('BEGIN');
    try {
      db.prepare("UPDATE proposals SET status = 'confirmed', place = ? WHERE id = ?").run(p.place ?? pickPlace(p, going), id);
      const owner = p.wish_id && (db.prepare('SELECT user_id FROM wishes WHERE id = ?').get(p.wish_id) as { user_id: string }).user_id;
      if (owner && goingIds.has(owner)) db.prepare('UPDATE wishes SET active = 0 WHERE id = ?').run(p.wish_id);
      for (const m of membersOf(id)) {
        if (goingIds.has(m.user_id)) addEvent(m.user_id, id, 'confirmed', now);
        else if (m.state === 'accepted') db.prepare("UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND user_id = ?").run(id, m.user_id);
      }
      // Everyone not going hears "沒對上" only at the original deadline (tick), so timing can't tell them it formed without them.
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  }
}

// --- dropping out (SCOPE.md 流程 4) ------------------------------------------

/** "週五去不了". Others hear only that the head count changed; then refill -> re-propose -> cancel. */
export function withdraw(userId: string, pid: string, now: number): string | null {
  const p = getProposal(pid);
  if (!p || !revealed(pid).includes(userId)) return 'no confirmed plan with this id; use list_my_plans';
  if (slotStart(p.date, p.slot) <= now) return 'this plan has already started';
  db.exec('BEGIN');
  try {
    db.prepare("UPDATE proposal_members SET state = 'withdrawn' WHERE proposal_id = ? AND user_id = ?").run(pid, userId);
    const left = revealed(pid);
    for (const id of left) addEvent(id, pid, 'changed', now);
    // Mid-refill (open/cooling) the deadline or cooling check in advance() takes it from here.
    if (p.status === 'confirmed' && left.length < p.min_people) refill(p, now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
  return null;
}

/** Re-asks people from the same proposal who didn't make it in. They get an ordinary proposal. */
function refill(p: Proposal, now: number) {
  const start = slotStart(p.date, p.slot);
  const deadline = deadlineFor(now, start);
  const pool = start - now >= config.refillBeforeEventHours * H && deadline > now
    ? membersOf(p.id).filter((m) => (m.state === 'invited' || m.state === 'cut') && !m.hidden // never re-ask someone who skipped
        && freeLevel(m.user_id, p.date, p.slot, now) && !busy(m.user_id, p.date, p.slot, now, p.id))
    : [];
  if (!pool.length) return fallback(p, now);
  const round = p.round + 1; // the deadline alone can't tell rounds apart: it may come out the same
  db.prepare("UPDATE proposals SET status = 'open', deadline_at = ?, cooling_until = NULL, round = ? WHERE id = ?").run(iso(deadline), round, p.id);
  db.prepare("UPDATE proposal_members SET score = ?, reply_until = ?, round = ? WHERE proposal_id = ? AND state = 'accepted'")
    .run(KEEP_SCORE, iso(deadline), round, p.id);
  for (const m of pool) { // asked again: only an explicit "join" brings them in, and only they get the new deadline
    db.prepare("UPDATE proposal_members SET state = 'invited', responded_at = NULL, reply_until = ?, round = ? WHERE proposal_id = ? AND user_id = ?")
      .run(iso(deadline), round, p.id, m.user_id);
    addEvent(m.user_id, p.id, 'proposal', now);
  }
}

/** No refill possible: cancel, then suggest something that fits the people left (same time). */
function fallback(p: Proposal, now: number) {
  const left = revealed(p.id);
  // People who joined the refill round but were never confirmed are treated like anyone cut.
  db.prepare(`UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND state = 'accepted'
    AND user_id NOT IN (${left.map(() => '?').join(',') || "''"})`).run(p.id, ...left);
  db.prepare("UPDATE proposals SET status = 'cancelled' WHERE id = ?").run(p.id);
  restoreWish(p);
  for (const id of left) addEvent(id, p.id, 'cancelled', now);
  // Everyone else hears "沒對上" at their own deadline, as if nothing happened in between.
  closeOut(p.id, now, true);
  if (left.length < 2 || deadlineFor(now, slotStart(p.date, p.slot)) <= now) return;
  const n = left.length;
  // With 2 left, one person's wish would tell the other whose wish it is: meal only.
  const fit = n < 3 ? undefined : circleWishes(p.circle_id).find((w) => w.id !== p.wish_id && left.includes(w.user_id)
    && w.min_people <= n && n <= w.max_people && left.every((id) => fits(id, fromWish(w))));
  const meal = mealAt(p.slot);
  const act = fit ? fromWish(fit) : meal && meal.text !== p.activity && left.every((id) => fits(id, meal)) ? meal : null;
  if (!act) return;
  const seed = fit?.user_id ?? left[0];
  createProposal(p.circle_id, act, p.date, p.slot, seed, left.filter((id) => id !== seed).map((user_id) => ({ user_id, score: 1 })), now);
}

export function tick(now: number) {
  // Free time is the most private data: past days are deleted, not kept.
  const today = taipeiDate(new Date(now));
  db.prepare('DELETE FROM busy WHERE date < ?').run(today);
  db.prepare('DELETE FROM very_free WHERE date < ?').run(today);
  db.prepare("UPDATE wishes SET level = 'passive' WHERE active = 1 AND level = 'active' AND created_at < ?")
    .run(iso(now - config.wishActiveDays * 24 * H));
  const live = db.prepare("SELECT id FROM proposals WHERE status IN ('open','cooling')").all() as { id: string }[];
  for (const { id } of live) advance(id, now);
  // Then (after plans at their deadline were settled) people not going hear "沒對上" once their own deadline passes,
  // before match() may offer them the same slot again.
  const due = db.prepare(`SELECT DISTINCT p.id FROM proposals p JOIN proposal_members pm ON pm.proposal_id = p.id
    WHERE pm.reply_until <= ? AND p.date >= ?`)
    .all(iso(now), taipeiDate(new Date(now - 24 * H))) as { id: string }[];
  for (const { id } of due) closeOut(id, now, true);
  match(now);
}

// --- what users see -----------------------------------------------------------

const fmtTime = (ms: number) => {
  const t = new Date(ms + 8 * H).toISOString();
  return `${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${t.slice(11, 16)}`;
};
const whenLabel = (date: string, slot: Slot) =>
  `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEKDAYS[new Date(date).getUTCDay()]}）${SLOT_LABELS[slot]}`;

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

  const view: Record<string, unknown> = {
    proposal_id: p.id,
    activity: p.activity,
    when: whenLabel(p.date, p.slot),
    date: p.date,
    slot: p.slot,
    status,
  };
  // Before confirmation only the wish's own place shows; a place picked from the anchors of the people going never does.
  const wishPlace = p.wish_id && (db.prepare('SELECT place FROM wishes WHERE id = ?').get(p.wish_id) as { place: string | null }).place;
  const place = status === 'confirmed' ? p.place : wishPlace;
  if (place) view.place = place;
  if (status === 'awaiting_reply' || status === 'skipped' || status === 'going') view.reply_by = fmtTime(Date.parse(me.reply_until));
  if (status === 'confirmed') {
    const others = shown.filter((id) => id !== userId);
    view.going_with = others.length
      ? (db.prepare(`SELECT display_name FROM users WHERE id IN (${others.map(() => '?').join(',')}) ORDER BY display_name`)
        .all(...others) as { display_name: string }[]).map((r) => r.display_name)
      : [];
  }
  return view;
}

function message(kind: string, v: Record<string, any>): string {
  const where = v.place ? `，地點：${v.place}` : '';
  if (kind === 'proposal' && v.status === 'closed') return `「${v.activity}」這次時間沒對上。`;
  if (kind === 'proposal') return `${v.when}有個提案：${v.activity}${where}。要去還是略過？請在 ${v.reply_by} 前回覆。`;
  if (kind === 'confirmed' || kind === 'changed' || kind === 'cancelled') {
    if (v.status !== 'confirmed') return `「${v.activity}」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。`;
    if (kind === 'changed') return `「${v.activity}」人數有變動，現在${v.going_with.length ? `是你和 ${v.going_with.join('、')}` : '只剩你'}。`;
    return `成團了！${v.when}${v.activity}${where || '，地點可以在群組再討論'}，一起去的有：${v.going_with.join('、')}。請在主人的行事曆寫一筆私人事件，不要加來賓。`;
  }
  return `「${v.activity}」這次時間沒對上。`;
}

/** Pure read: recent updates with stable ids. The caller (Muse) remembers which ids it already showed. */
export function updatesFor(userId: string, now: number) {
  const events = db.prepare('SELECT id, kind, proposal_id FROM events WHERE user_id = ? AND created_at > ? ORDER BY created_at, rowid')
    .all(userId, iso(now - config.updatesLookbackHours * H)) as { id: string; kind: string; proposal_id: string }[];
  return events.flatMap((e) => {
    const v = viewFor(userId, e.proposal_id, now);
    if (!v || ((e.kind === 'confirmed' || e.kind === 'changed') && v.status !== 'confirmed')) return []; // superseded by 'cancelled'
    return [{ update_id: e.id, kind: e.kind, message: message(e.kind, v), proposal: v }];
  });
}

export function respond(userId: string, proposalId: string, answer: 'join' | 'skip', now: number): string | null {
  const p = getProposal(proposalId);
  const me = p && (db.prepare('SELECT * FROM proposal_members WHERE proposal_id = ? AND user_id = ?').get(p.id, userId) as Member | undefined);
  if (!p || !me) return 'no such proposal';
  if (revealed(p.id).includes(userId)) return 'you are already going; to drop out use withdraw_from_plan';
  if (me.state === 'withdrawn' || !canReply(p, me, now)) return 'this proposal is closed';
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

/** Upcoming plans the user is going to (for "週五去不了" -> which one). */
export function plansFor(userId: string, now: number) {
  const rows = db.prepare(`
    SELECT p.id, p.date, p.slot FROM proposals p JOIN proposal_members pm ON pm.proposal_id = p.id
    WHERE pm.user_id = ? AND pm.state = 'accepted' AND p.status IN ('open','cooling','confirmed') ORDER BY p.date`)
    .all(userId) as { id: string; date: string; slot: Slot }[];
  return rows.filter((r) => slotStart(r.date, r.slot) > now)
    .map((r) => viewFor(userId, r.id, now)!).filter((v) => v.status === 'confirmed');
}
