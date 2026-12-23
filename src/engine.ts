// Wish pool, +1, slot finding and the proposal lifecycle (SCOPE.md v3 "找時段" / "提案生命週期").
// Every function takes `now` (ms) so tests can fast-forward time.
//
// Privacy: proposals leave this module only through viewFor(), which shows a user their own status only.
// Other people's replies, counts and scores never leave. Before confirmation a proposal names only the wish owner;
// the people going see each other only after confirmation. Wishes and +1s are shown only to the people who received
// the wish (friends in the circles it was made for, or asked by name). Who is free is never shown to anyone.
import { randomBytes, randomUUID } from 'node:crypto';
import { config, SLOTS, SLOT_LABELS, type Slot } from './config.ts';
import { wake } from './wake.ts';
import { db } from './db.ts';
import { hasLink, keysOf } from './auth.ts';
import { open, seal, type Opener } from './seal.ts';
import { taipeiDate } from './time.ts';

const H = 3600e3;
const iso = (ms: number) => new Date(ms).toISOString();
const SLOT_ORDER = (Object.keys(SLOTS) as Slot[]).sort((a, b) => SLOTS[a] - SLOTS[b]);
// Seat order when more people go than max_people: seats kept through a refill, then the owner, then +1 order.
const KEEP_SCORE = 1;
const OWNER_SCORE = 0; // +1s score -1, -2, ... in the order they came
const WEEKDAYS = '日一二三四五六';
const PROPOSAL_KINDS = ['proposal', 'confirmed', 'changed', 'cancelled', 'no_match'];

type Proposal = {
  id: string; wish_id: string; activity: string; date: string; slot: Slot;
  place: string | null; min_people: number; max_people: number;
  status: 'open' | 'cooling' | 'confirmed' | 'expired' | 'cancelled'; deadline_at: string; cooling_until: string | null;
  round: number; // bumped by each refill
  created_at: string;
};
// reply_until is per person: a refill gives a new deadline only to the people it asks again.
type Member = { user_id: string; state: string; hidden: number; score: number; responded_at: string | null; reply_until: string; round: number };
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
  wake(userId, now);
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
      db.prepare('DELETE FROM wish_people WHERE user_id = ? AND wish_id IN (SELECT id FROM wishes WHERE user_id = ?)').run(y, x);
      db.prepare('DELETE FROM friend_yes WHERE user_id = ? AND other_id = ?').run(x, y); // an old "yes" can't re-friend them
      db.prepare('DELETE FROM messages WHERE from_id = ? AND to_id = ?').run(x, y);
    }
  });
}

export const newToken = () => randomBytes(12).toString('base64url'); // 16 chars

export const AGENTS = ['muse', 'claude', 'chatgpt', 'gemini', 'grok'] as const;
type Invite = { owner_id: string; circle_id: string | null; agent: string | null; agent_code: string | null };

/** A new invite link: works once, for config.inviteDays. At most 50 unused ones per user. */
export function createInvite(ownerId: string, circleId: string | null, agent: string | null, agentCode: string | null, now: number): { token: string } | string {
  const live = db.prepare('SELECT COUNT(*) AS n FROM invites WHERE owner_id = ? AND expires_at > ?').get(ownerId, iso(now)) as { n: number };
  if (live.n >= 50) return 'too many unused invite links; wait until some are used or expire';
  const token = newToken();
  db.prepare('INSERT INTO invites (token, owner_id, circle_id, agent, agent_code, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(token, ownerId, circleId, agent, agentCode, iso(now + config.inviteDays * 24 * H));
  return { token };
}

export const liveInvite = (token: string, now: number) =>
  db.prepare('SELECT owner_id, circle_id, agent, agent_code FROM invites WHERE token = ? AND expires_at > ?').get(token, iso(now)) as Invite | undefined;

/** Uses up an invite link: become friends with its owner and land in their circle, if it names one. The joiner never sees the circle's name. */
export function joinCircle(userId: string, token: string, now: number): { inviter: string; inviter_id: string } | string {
  const c = liveInvite(token, now);
  if (!c) return 'invite not found, already used, or expired; ask your friend for a new link';
  if (c.owner_id === userId) return 'this is your own invite link; send it to friends instead';
  tx(() => {
    db.prepare('DELETE FROM invites WHERE token = ?').run(token);
    const fresh = !areFriends(userId, c.owner_id);
    if (fresh) {
      befriend(userId, c.owner_id);
      addEvent(userId, 'friend_added', now, { other_id: c.owner_id });
    }
    const landed = c.circle_id && db.prepare('INSERT OR IGNORE INTO memberships (circle_id, user_id) VALUES (?, ?)').run(c.circle_id, userId).changes;
    if (landed || fresh) addEvent(c.owner_id, 'friend_joined', now, { other_id: userId, circle_id: c.circle_id ?? undefined });
  });
  return { inviter: nameOf(c.owner_id), inviter_id: c.owner_id };
}

/** Tells the user another Agent joined their account, in case it was not them. */
export const agentAdded = (userId: string, now: number) => addEvent(userId, 'agent_added', now);

// --- messages -----------------------------------------------------------------
// The bridge between friends' Agents: text relayed as is and stored sealed. The server never acts on it.

export const KINDS = ['link', 'media', 'file'] as const;
export const LEVELS = ['always', 'ask', 'never'] as const;
type Kind = (typeof KINDS)[number];
export type Permissions = Record<Kind, (typeof LEVELS)[number]>;
export type Attachment = { kind: 'media' | 'file'; url: string };
const KIND_LABELS: Record<Kind, string> = { link: '網址', media: '多媒體', file: '檔案' };

/** What the user accepts from this friend. chosen: false until the user has decided on all three. */
export function permissionsFor(userId: string, friendId: string): { accepts: Permissions; chosen: boolean } {
  const p = db.prepare('SELECT allow_link AS link, allow_media AS media, allow_file AS file FROM friends WHERE user_id = ? AND friend_id = ?')
    .get(userId, friendId) as Record<Kind, Permissions[Kind] | null>;
  return { accepts: { link: p.link ?? 'ask', media: p.media ?? 'ask', file: p.file ?? 'ask' }, chosen: KINDS.every((k) => p[k]) };
}

/** Kinds left out stay. Messages already waiting follow the new choice. */
export function setPermissions(userId: string, friendId: string, change: Partial<Permissions>) {
  tx(() => {
    for (const k of KINDS) {
      if (change[k]) db.prepare(`UPDATE friends SET allow_${k} = ? WHERE user_id = ? AND friend_id = ?`).run(change[k], userId, friendId);
    }
    const { accepts } = permissionsFor(userId, friendId);
    const held = db.prepare("SELECT id, kinds FROM messages WHERE to_id = ? AND from_id = ? AND state = 'held'").all(userId, friendId) as { id: string; kinds: string }[];
    for (const m of held) db.prepare('UPDATE messages SET state = ? WHERE id = ?').run(stateFor(m.kinds.split(',') as Kind[], accepts), m.id);
  });
}
const stateFor = (kinds: Kind[], accepts: Permissions) =>
  kinds.some((k) => accepts[k] === 'never') ? 'declined' : kinds.some((k) => accepts[k] === 'ask') ? 'held' : 'ok';

type Msg = { id: string; from_id: string; to_id: string; text: string; keys: string | null; kinds: string; state: string; created_at: string };
const msgAad = (m: { id: string; from_id: string; to_id: string }) => `${m.id}|${m.from_id}|${m.to_id}`;
/** text is null when the asking Agent was connected after the message was sent: it was never sealed to that Agent. */
function msgView(userId: string, m: Msg, opener?: Opener) {
  const base = { message_id: m.id, from: m.from_id === userId ? 'me' : nameOf(m.from_id), sent_at: m.created_at };
  // Waiting for the receiver's yes: their Agent learns what kind of thing it is, not what it says.
  if (m.state === 'held' && m.to_id === userId) return { ...base, text: null, waiting_for_ok: m.kinds.split(',') };
  if (m.keys === null) return { ...base, text: m.text }; // from before sealing
  const box = opener ? open({ text: m.text, keys: m.keys }, opener, msgAad(m)) : null;
  return { ...base, text: null, ...(box !== null && JSON.parse(box) as { text: string; attachment?: Attachment }) };
}

// Send times per sender for the hourly cap, delete-proof (see sendMessage). Pruned lazily on each send.
const sends = new Map<string, number[]>();
export function sendMessage(from: string, to: string, text: string, now: number, attachment?: Attachment): { message_id: string; waiting_for_ok?: true } | string {
  if (!areFriends(from, to)) return 'person_id is not a friend of the user; use get_my_circles';
  // The receiver decides: no messages at all (set_message_settings), or per friend and kind (set_friend_permissions).
  if (!has('SELECT 1 FROM users WHERE id = ? AND accept_messages = 1', to)) return 'this friend is not accepting messages';
  // ponytail: media or file is what the sender's Agent calls it; nothing here fetches the URL to check.
  const kinds: Kind[] = [...(hasLink(text) ? ['link' as const] : []), ...(attachment ? [attachment.kind] : [])];
  const { accepts } = permissionsFor(to, from);
  const refused = kinds.filter((k) => accepts[k] === 'never');
  if (refused.length) return `this friend does not accept this from the user: ${refused.join(', ')}; send it without that`;
  const state = stateFor(kinds, accepts);
  // Rate limit by send times, not by rows in `messages`: delete_messages erases rows, so counting them let a sender
  // reset the hourly cap by deleting the thread and sending again. ponytail: in-memory, single process, like the HTTP
  // rate limit in server.ts; a restart forgives the window, which is fine for an anti-spam cap.
  const win = (sends.get(from) ?? []).filter((t) => t > now - H);
  if (win.length >= config.messagesPerHour) return 'too many messages this hour; try again later';
  const theirs = keysOf(to);
  if (!theirs.length) return 'this friend has no Agent that can receive messages yet; it can once their Agent has checked in again';
  const id = randomUUID();
  const box = seal(JSON.stringify({ text, attachment }), [...theirs, ...keysOf(from)], msgAad({ id, from_id: from, to_id: to }));
  db.prepare('INSERT INTO messages (id, from_id, to_id, text, keys, kinds, state, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, from, to, box.text, box.keys, kinds.join(','), state, iso(now));
  sends.set(from, [...win, now]);
  wake(to, now);
  return { message_id: id, ...(state === 'held' && { waiting_for_ok: true as const }) };
}

/** The receiver's answer to one waiting message. The sender is not told about a no. */
export function answerWaiting(userId: string, messageId: string, accept: boolean, opener?: Opener) {
  const m = db.prepare("SELECT * FROM messages WHERE id = ? AND to_id = ? AND state = 'held'").get(messageId, userId) as Msg | undefined;
  if (!m) return 'no message with this message_id is waiting for an answer';
  const state = accept ? 'ok' : 'declined';
  db.prepare('UPDATE messages SET state = ? WHERE id = ?').run(state, m.id);
  return accept ? { update_id: `msg-${m.id}`, ...msgView(userId, { ...m, state }, opener) } : { declined: true };
}

/** The last 30 messages between the user and one friend, oldest first. */
export function messagesWith(userId: string, otherId: string, opener?: Opener) {
  if (!areFriends(userId, otherId)) return [];
  return (db.prepare(`SELECT * FROM messages
    WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ? AND state != 'declined') ORDER BY created_at DESC, rowid DESC LIMIT 30`)
    .all(userId, otherId, otherId, userId) as Msg[]).reverse().map((m) => msgView(userId, m, opener));
}

/** Either side can erase the whole thread, for both. */
export function deleteMessages(userId: string, otherId: string): number {
  return db.prepare('DELETE FROM messages WHERE (from_id = ? AND to_id = ?) OR (from_id = ? AND to_id = ?)')
    .run(userId, otherId, otherId, userId).changes as number;
}

// --- the pool -----------------------------------------------------------------

/** SQL condition: friend f of the owner of wish w receives it. The one rule for who sees a wish. */
const RECEIVES = `(
  EXISTS (SELECT 1 FROM wish_people wp WHERE wp.wish_id = w.id AND wp.user_id = f.friend_id)
  OR EXISTS (SELECT 1 FROM wish_circles wc JOIN memberships m ON m.circle_id = wc.circle_id
    WHERE wc.wish_id = w.id AND m.user_id = f.friend_id))`;

/** People who receive the wish: the owner's friends in the circles it was made for, plus friends asked by name. */
function recipients(wishId: string): string[] {
  return (db.prepare(`
    SELECT f.friend_id AS user_id FROM wishes w JOIN friends f ON f.user_id = w.user_id
    WHERE w.id = ? AND ${RECEIVES}`).all(wishId) as { user_id: string }[]).map((r) => r.user_id);
}

/** +1s from people who still receive the wish, in the order they came. */
export function plusOners(wishId: string): string[] {
  const r = new Set(recipients(wishId));
  return (db.prepare('SELECT user_id FROM plus_ones WHERE wish_id = ? AND active = 1 ORDER BY created_at, rowid').all(wishId) as { user_id: string }[])
    .map((x) => x.user_id).filter((id) => r.has(id));
}
export const plusOneNames = (wishId: string) => names(plusOners(wishId));

const askedByName = (userId: string, wishId: string) => has('SELECT 1 FROM wish_people WHERE wish_id = ? AND user_id = ?', wishId, userId);

/** A wish as someone who received it sees it: never the owner's circles. */
function poolView(userId: string, w: Wish) {
  const plus = plusOners(w.id);
  const v: Record<string, unknown> = { wish_id: w.id, title: w.text, category: w.category, from: nameOf(w.user_id) };
  if (askedByName(userId, w.id)) v.asked_you = true;
  if (w.place) v.place = w.place;
  v.plus_ones = names(plus.filter((id) => id !== userId));
  v.my_plus_one = plus.includes(userId);
  return v;
}

// A wish that formed a plan stays visible to anyone who got the proposal but isn't going, until their own reply
// deadline: the wish vanishing from the pool early would tell them it formed without them (same rule as "沒對上").
const poolWishes = (userId: string, now: number) => db.prepare(`
  SELECT w.* FROM wishes w JOIN friends f ON f.user_id = w.user_id AND f.friend_id = ?
  WHERE (w.status = 'open' OR w.status = 'done' AND EXISTS (
    SELECT 1 FROM proposal_members pm JOIN proposals p ON p.id = pm.proposal_id
    WHERE p.wish_id = w.id AND pm.user_id = f.friend_id AND p.status IN ('open','cooling','confirmed')
      AND pm.state IN ('invited','cut') AND pm.reply_until > ?))
    AND ${RECEIVES} ORDER BY w.created_at DESC`).all(userId, iso(now)) as Wish[];

export const poolFor = (userId: string, now = Date.now()) => poolWishes(userId, now).map((w) => poolView(userId, w));

export function plusOne(userId: string, wishId: string, on: boolean, now: number): string | null {
  const w = getWish(wishId);
  if (!w || !poolWishes(userId, now).some((x) => x.id === wishId)) return 'no such wish in your pool; use get_wish_pool';
  tx(() => {
    // Soft delete: keep the row (active = 0) so created_at survives a toggle.
    if (!on) { db.prepare('UPDATE plus_ones SET active = 0 WHERE wish_id = ? AND user_id = ?').run(wishId, userId); return; }
    if (has('SELECT 1 FROM plus_ones WHERE wish_id = ? AND user_id = ? AND active = 1', wishId, userId)) return; // already +1'd
    // A new +1 arms matching (fresh created_at); reactivating a toggled-off +1 keeps the old created_at, so an off/on
    // toggle cannot re-arm match() to map a friend's free time slot by slot.
    db.prepare(`INSERT INTO plus_ones (wish_id, user_id, created_at, active) VALUES (?, ?, ?, 1)
      ON CONFLICT (wish_id, user_id) DO UPDATE SET active = 1`).run(wishId, userId, iso(now));
    // A late +1 who is free at a proposal still open for replies gets it too.
    const p = db.prepare("SELECT * FROM proposals WHERE wish_id = ? AND status IN ('open','cooling')").get(wishId) as Proposal | undefined;
    if (p && now < Date.parse(p.deadline_at) && !has('SELECT 1 FROM proposal_members WHERE proposal_id = ? AND user_id = ?', p.id, userId)
      && available(userId, p.date, p.slot, now)) addMember(p, w, userId, p.deadline_at, now);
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

const seatScore = (w: Wish, userId: string) => userId === w.user_id ? OWNER_SCORE : -(plusOners(w.id).indexOf(userId) + 1);

function addMember(p: Proposal, w: Wish, userId: string, replyUntil: string, now: number) {
  db.prepare(`INSERT INTO proposal_members (proposal_id, user_id, state, score, pushed_at, reply_until, round)
    VALUES (?, ?, 'invited', ?, ?, ?, ?)`).run(p.id, userId, seatScore(w, userId), iso(now), replyUntil, p.round);
  addEvent(userId, 'proposal', now, { proposal_id: p.id });
}

function createProposal(w: Wish, date: string, slot: Slot, people: string[], now: number) {
  const id = randomUUID();
  const deadline = iso(deadlineFor(now, slotStart(date, slot)));
  db.prepare(`INSERT INTO proposals (id, wish_id, activity, date, slot, place, min_people, max_people, status, deadline_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
    .run(id, w.id, w.text, date, slot, w.place, w.min_people, w.max_people, deadline, iso(now));
  const p = getProposal(id)!;
  for (const u of people) addMember(p, w, u, deadline, now);
}

/**
 * Owner + the +1s reach min_people: among slots where the owner is free, pick the one with the most people free
 * (at least min_people), earliest on ties. A wish that already had a proposal waits for a new +1 (or a renew)
 * before it is tried again, so nobody gets the same wish re-proposed slot after slot.
 */
export function match(now: number) {
  const wishes = db.prepare(`SELECT w.* FROM wishes w WHERE w.status = 'open' AND NOT EXISTS (
    SELECT 1 FROM proposals p WHERE p.wish_id = w.id AND (p.status IN ('open','cooling')
      OR p.created_at >= max(w.pooled_at, COALESCE((SELECT MAX(created_at) FROM plus_ones x WHERE x.wish_id = w.id AND x.active = 1), ''))))
    AND (w.tried_at IS NULL OR w.tried_at <= ?
      OR w.tried_at < max(w.pooled_at, COALESCE((SELECT MAX(created_at) FROM plus_ones x WHERE x.wish_id = w.id AND x.active = 1), '')))
    ORDER BY w.created_at`).all(iso(now - config.matchRetryHours * H)) as Wish[];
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
    // No slot fits even by calendar alone: wait matchRetryHours (or a new +1 / renew) before trying again. Otherwise
    // "no proposal this minute" answers one calendar question a minute, and someone who edits their own calendar
    // between ticks could map a friend's free time slot by slot. A wish held back only because a slot is taken by
    // another proposal (busy) is not marked: it retries as soon as that proposal clears.
    // ponytail: per wish, so many wishes shared with one friend still give many questions; throttle per pair if abused.
    else if (!slots.some((s) => isFree(w.user_id, s.date, s.slot, now) && group.filter((id) => isFree(id, s.date, s.slot, now)).length >= w.min_people
      && !has('SELECT 1 FROM proposals WHERE wish_id = ? AND date = ? AND slot = ?', w.id, s.date, s.slot))) {
      db.prepare('UPDATE wishes SET tried_at = ? WHERE id = ?').run(iso(now), w.id);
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

/** Moves one proposal forward: open -> cooling -> confirmed, or -> expired. */
export function advance(id: string, now: number) {
  const p = getProposal(id);
  if (!p) return;
  // Counts only people who still receive the wish (or already confirmed): someone unfriended or moved out of the circle
  // is cut silently. A wish its owner removed never forms; it runs out at the deadline like any other.
  const w = getWish(p.wish_id)!;
  const ok = new Set([w.user_id, ...recipients(w.id), ...revealed(id)]);
  const accepted = w.status === 'removed' ? [] : membersOf(id).filter((m) => m.state === 'accepted' && ok.has(m.user_id));
  // A plan first forms only with the wish's owner in it (SCOPE: 許願人優先): "A's wish is on" without A would tell
  // everyone going that A skipped. Once it has formed, the owner dropping out leaves it to the others (refill).
  const enough = accepted.length >= p.min_people
    && (accepted.some((m) => m.user_id === w.user_id) || has("SELECT 1 FROM events WHERE proposal_id = ? AND kind = 'confirmed'", id));

  if (p.status === 'open') {
    if (enough) {
      db.prepare("UPDATE proposals SET status = 'cooling', cooling_until = ? WHERE id = ?").run(iso(Math.min(now + config.cooldownMinutes * 60e3, Date.parse(p.deadline_at))), id); // never past the deadline
    } else if (now >= Date.parse(p.deadline_at)) tx(() => lapse(p, now));
    return;
  }

  if (p.status === 'cooling' && now >= Date.parse(p.cooling_until!)) {
    if (!enough) {
      // Someone changed their mind during cooling.
      if (now < Date.parse(p.deadline_at)) db.prepare("UPDATE proposals SET status = 'open', cooling_until = NULL WHERE id = ?").run(id);
      else tx(() => lapse(p, now));
      return;
    }
    const going = accepted.slice(0, p.max_people).map((m) => m.user_id);
    tx(() => {
      const first = !has("SELECT 1 FROM events WHERE proposal_id = ? AND kind = 'confirmed'", id);
      db.prepare("UPDATE proposals SET status = 'confirmed', place = ? WHERE id = ?").run(p.place ?? pickPlace(p, going), id);
      db.prepare("UPDATE wishes SET status = 'done' WHERE id = ? AND status = 'open'").run(p.wish_id);
      const members = membersOf(id);
      for (const m of members) {
        if (going.includes(m.user_id)) addEvent(m.user_id, 'confirmed', now, { proposal_id: id });
        else if (m.state === 'accepted') db.prepare("UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND user_id = ?").run(id, m.user_id);
      }
      // +1s who never got this proposal (busy then) hear the wish is closed; who went is not said.
      // Everyone who got it but isn't going hears "沒對上" only at their own deadline (tick), so timing can't tell them it formed without them.
      if (first) for (const u of plusOners(p.wish_id)) if (!members.some((m) => m.user_id === u)) addEvent(u, 'wish_closed', now, { wish_id: p.wish_id });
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

/** Asks the wish's owner and current +1s who are free now and haven't skipped this proposal. Only an explicit "join" brings them in. */
function refill(p: Proposal, now: number) {
  const start = slotStart(p.date, p.slot);
  const deadline = deadlineFor(now, start);
  const members = membersOf(p.id);
  const w = getWish(p.wish_id)!;
  const plus = plusOners(w.id);
  const fits = (id: string) => (id === w.user_id || plus.includes(id)) && available(id, p.date, p.slot, now, p.id);
  const open = start - now >= config.refillBeforeEventHours * H && deadline > now;
  // Never re-ask someone who skipped (hidden).
  const again = open ? members.filter((m) => (m.state === 'invited' || m.state === 'cut') && !m.hidden && fits(m.user_id)).map((m) => m.user_id) : [];
  const fresh = open ? plus.filter((id) => !members.some((m) => m.user_id === id) && fits(id)) : [];
  if (!again.length && !fresh.length) return fallback(p, now);
  const round = p.round + 1; // the deadline alone can't tell rounds apart: it may come out the same
  db.prepare("UPDATE proposals SET status = 'open', deadline_at = ?, cooling_until = NULL, round = ? WHERE id = ?").run(iso(deadline), round, p.id);
  db.prepare("UPDATE proposal_members SET score = ?, reply_until = ?, round = ? WHERE proposal_id = ? AND state = 'accepted'")
    .run(KEEP_SCORE, iso(deadline), round, p.id);
  for (const id of again) {
    db.prepare("UPDATE proposal_members SET state = 'invited', responded_at = NULL, reply_until = ?, round = ? WHERE proposal_id = ? AND user_id = ?")
      .run(iso(deadline), round, p.id, id);
    addEvent(id, 'proposal', now, { proposal_id: p.id });
  }
  const p2 = getProposal(p.id)!;
  for (const id of fresh) addMember(p2, w, id, iso(deadline), now);
}

/** No refill possible: cancel, and the wish goes back to the pool. */
function fallback(p: Proposal, now: number) {
  const left = revealed(p.id);
  // People who joined the refill round but were never confirmed are treated like anyone cut.
  db.prepare(`UPDATE proposal_members SET state = 'cut' WHERE proposal_id = ? AND state = 'accepted'
    AND user_id NOT IN (${left.map(() => '?').join(',') || "''"})`).run(p.id, ...left);
  db.prepare("UPDATE proposals SET status = 'cancelled' WHERE id = ?").run(p.id);
  db.prepare("UPDATE wishes SET status = 'open', pooled_at = ? WHERE id = ? AND status = 'done'").run(iso(now), p.wish_id);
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
  db.prepare('DELETE FROM messages WHERE created_at < ?').run(iso(now - config.messageDays * 24 * H));
  db.prepare('DELETE FROM invites WHERE expires_at <= ?').run(iso(now));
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

  const w = getWish(p.wish_id)!;
  const view: Record<string, any> = {
    proposal_id: p.id,
    activity: p.activity,
    wish_of: w.user_id === userId ? 'me' : nameOf(w.user_id),
    when: whenLabel(p.date, p.slot),
    date: p.date,
    slot: p.slot,
    status,
  };
  // Before confirmation only the wish's own place shows; a place picked from the anchors of the people going never does.
  const place = status === 'confirmed' ? p.place : w.place;
  if (place) view.place = place;
  if (status === 'awaiting_reply' || status === 'skipped' || status === 'going') view.reply_by = fmtTime(Date.parse(me.reply_until));
  if (status === 'confirmed') view.going_with = names(shown.filter((id) => id !== userId));
  return view;
}

function message(kind: string, v: Record<string, any>): string {
  const where = v.place ? `，地點：${v.place}` : '';
  const what = v.wish_of === 'me' ? `你的願望「${v.activity}」` : `${v.wish_of} 的「${v.activity}」`;
  if (kind === 'proposal' && v.status === 'closed') return `「${v.activity}」這次時間沒對上。`;
  if (kind === 'proposal') return `${v.when}有個提案：${what}${where}。要去還是略過？請在 ${v.reply_by} 前回覆。`;
  if (kind === 'confirmed' || kind === 'changed' || kind === 'cancelled') {
    if (v.status !== 'confirmed') return `「${v.activity}」這次行程有變，下次再約。請刪掉行事曆上這筆私人事件。`;
    if (kind === 'changed') return `「${v.activity}」人數有變動，現在${v.going_with.length ? `是你和 ${v.going_with.join('、')}` : '只剩你'}。`;
    return `成團了！${v.when}${v.activity}${where || '，地點可以在群組再討論'}，一起去的有：${v.going_with.join('、')}。請在主人的行事曆寫一筆私人事件，不要加來賓。`;
  }
  return `「${v.activity}」這次時間沒對上。`;
}

type Ev = { id: string; created_at: string; kind: string; proposal_id: string | null; wish_id: string | null; other_id: string | null; circle_id: string | null };

/**
 * Pure read: recent updates with stable ids. The caller (the Agent) remembers which ids it already showed.
 * shownUntil: another Agent of the user fetched everything up to here, so it already told the user.
 */
export function updatesFor(userId: string, now: number, opener?: Opener, shownUntil: string | null = null) {
  const mark = (at: string) => shownUntil !== null && at <= shownUntil && { already_shown: true };
  const since = iso(now - config.updatesLookbackHours * H);
  const events = db.prepare(`SELECT id, created_at, kind, proposal_id, wish_id, other_id, circle_id FROM events
    WHERE user_id = ? AND created_at > ? ORDER BY created_at, rowid`).all(userId, since) as Ev[];
  const out = events.flatMap((e): Record<string, any>[] => {
    const base = { update_id: e.id, kind: e.kind, ...mark(e.created_at) };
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
    if (e.kind === 'agent_added') return [{ ...base, message: '你的帳號接上了另一個 Agent。如果不是你接的，請告訴我，我把它中斷。' }];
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
      return [{ ...base, person_id: e.other_id, ...(!permissionsFor(userId, e.other_id!).chosen && { ask_permissions: true }), message: e.kind === 'friend_joined'
        ? `${nameOf(e.other_id!)} 透過你的連結加入了${circle ? `，已放進「${circle}」` : ''}。`
        : `你和 ${nameOf(e.other_id!)} 成為好友。` }];
    }
    return [];
  });
  // Messages from friends. `message` is ours; `text` is the friend's words and stays in its own field.
  const msgs = db.prepare(`SELECT m.* FROM messages m
    JOIN friends f ON f.user_id = m.to_id AND f.friend_id = m.from_id
    JOIN users me ON me.id = m.to_id AND me.accept_messages = 1
    WHERE m.to_id = ? AND m.created_at > ? AND m.state != 'declined' ORDER BY m.created_at, m.rowid`).all(userId, since) as Msg[];
  for (const m of msgs) {
    const v = msgView(userId, m, opener);
    if (m.state === 'held') {
      out.push({ update_id: `msg-${m.id}-ask`, kind: 'message_waiting', ...mark(m.created_at), person_id: m.from_id, ...v,
        message: `${v.from} 想傳給你一則含${(m.kinds.split(',') as Kind[]).map((k) => KIND_LABELS[k]).join('和')}的訊息，要收嗎？` });
      continue;
    }
    out.push({ update_id: `msg-${m.id}`, kind: 'message', ...mark(m.created_at), person_id: m.from_id, ...v, message: v.text === null
      ? `${v.from} 傳過一則訊息給你，但那時這個 Agent 還沒接上，打不開。沒看過的話，請對方再傳一次。`
      : `${v.from} 傳了訊息給你。` });
  }
  // New wishes in the pool: the Agent bundles these into at most one message a day, except when the user was asked by name.
  for (const w of poolWishes(userId, now).filter((w) => w.created_at > since).reverse()) {
    out.push({ update_id: `wish-${w.id}`, kind: 'new_wish', ...mark(w.created_at), message: askedByName(userId, w.id) ? `${nameOf(w.user_id)} 想約你：${w.text}` : `${nameOf(w.user_id)}：${w.text}`, wish: poolView(userId, w) });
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

/** Plans the Agent did not find in the user's calendar and the user has not been asked about yet. Each plan is returned once, ever. */
export function askAboutMissing(userId: string, ids: string[], now: number) {
  return plansFor(userId, now).filter((p) => ids.includes(p.proposal_id)
    && db.prepare('UPDATE proposal_members SET missing_asked = 1 WHERE proposal_id = ? AND user_id = ? AND missing_asked = 0').run(p.proposal_id, userId).changes);
}
