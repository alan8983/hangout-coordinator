// MCP tools. Privacy rules (SCOPE.md) enforced here:
// - nothing returns circle members, member counts, or other users' data;
// - availability accepts only {date, slot, level}: no calendar content can be stored;
// - every read/write is scoped to the calling user.
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { config, SLOTS } from './config.ts';
import { db } from './db.ts';
import type { User } from './auth.ts';
import { daysBetween, isDate, taipeiDate } from './time.ts';
import { browse, plansFor, respond, startOption, updatesFor, viewFor, withdraw } from './engine.ts';

const ok = (data: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  structuredContent: data,
});
const fail = (message: string) => ({ content: [{ type: 'text' as const, text: message }], isError: true });

const slotNames = Object.keys(SLOTS) as [keyof typeof SLOTS, ...(keyof typeof SLOTS)[]];
const SLOT_HELP =
  'Slots (Asia/Taipei): breakfast 07-09, morning 09-12, lunch 12-14, afternoon 14-18, dinner 18-21, night 21-24, late_night 00-07.';
const date = z.string().refine(isDate, 'must be a real date, YYYY-MM-DD');

type WishRow = { id: string; text: string; place: string | null; min_people: number; max_people: number; level: string; circle: string | null };
const wishView = (w: WishRow) => ({ ...w, circle: w.circle ?? 'all my circles' });

function inCircle(userId: string, circleId: string): boolean {
  return !!db.prepare('SELECT 1 FROM memberships WHERE user_id = ? AND circle_id = ?').get(userId, circleId);
}

export function registerTools(server: McpServer, user: User) {
  server.registerTool(
    'create_circle',
    {
      title: '建立圈子',
      description: 'Write. Creates a circle (a group of friends) and returns an invite link to paste into the existing group chat. The user joins it automatically. Matching starts once enough people have joined.',
      inputSchema: { name: z.string().trim().min(1).max(30) },
    },
    async ({ name }) => {
      const id = randomUUID();
      const token = randomBytes(12).toString('base64url');
      db.prepare('INSERT INTO circles (id, name, invite_token) VALUES (?, ?, ?)').run(id, name, token);
      db.prepare('INSERT INTO memberships (circle_id, user_id) VALUES (?, ?)').run(id, user.id);
      return ok({ circle_id: id, name, invite_url: `${config.publicUrl}/join/${token}` });
    },
  );

  server.registerTool(
    'join_circle',
    {
      title: '加入圈子',
      description: 'Write. Joins a circle from an invite link or invite code a friend shared. Returns only the circle name.',
      inputSchema: { invite: z.string().trim().min(1).max(300) },
    },
    async ({ invite }) => {
      const token = invite.match(/([\w-]{16})\/?$/)?.[1];
      const circle = token && (db.prepare('SELECT id, name FROM circles WHERE invite_token = ?').get(token) as { id: string; name: string } | undefined);
      if (!circle) return fail('invite not found; ask your friend for the link again');
      db.prepare('INSERT OR IGNORE INTO memberships (circle_id, user_id) VALUES (?, ?)').run(circle.id, user.id);
      return ok({ joined: circle.name });
    },
  );

  server.registerTool(
    'get_my_circles',
    {
      title: '我的圈子',
      description: 'Read-only. Lists the circles the user belongs to and whether each has started matching. If matching has not started, tell the user the circle is still waiting for people to join. Never reveals members or member counts.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const rows = db.prepare(`
        SELECT c.id, c.name, (SELECT COUNT(*) FROM memberships m2 WHERE m2.circle_id = c.id) AS n
        FROM circles c JOIN memberships m ON m.circle_id = c.id
        WHERE m.user_id = ? ORDER BY c.created_at`).all(user.id) as { id: string; name: string; n: number }[];
      // The count stays server-side; only a boolean leaves.
      return ok({
        circles: rows.map((r) => ({ circle_id: r.id, name: r.name, matching_started: r.n >= config.minCircleSize })),
      });
    },
  );

  server.registerTool(
    'set_anchors',
    {
      title: '設定據點',
      description: 'Write. Saves the user\'s 2-3 home bases used to pick meeting areas: home (required), work, and one optional frequent place. District or MRT station level is enough; do not send exact addresses. Weekday breakfast-afternoon uses work, dinner onward and weekends use home. Replaces previous anchors.',
      inputSchema: {
        home: z.string().trim().min(1).max(50),
        work: z.string().trim().min(1).max(50).optional(),
        other: z.string().trim().min(1).max(50).optional(),
      },
    },
    async (anchors) => {
      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM anchors WHERE user_id = ?').run(user.id);
        const ins = db.prepare('INSERT INTO anchors (user_id, kind, label) VALUES (?, ?, ?)');
        for (const [kind, label] of Object.entries(anchors)) if (label) ins.run(user.id, kind, label);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return ok({ anchors });
    },
  );

  server.registerTool(
    'upload_availability',
    {
      title: '上傳空檔',
      description: `Write. Replaces the user's free time slots for the dates from..to (inclusive, at most ${config.leadMaxDays + 1} days, starting today or later). Read the user's calendar yourself and send ONLY coarse free slots: a slot with any calendar event is busy, so leave it out. Never send event titles, places or attendees. Free slots default to level "passive" (could make it work); use "active" only when the user said they are very free and want plans. ${SLOT_HELP}`,
      inputSchema: {
        from: date,
        to: date,
        slots: z.array(z.object({ date, slot: z.enum(slotNames), level: z.enum(['active', 'passive']) }).strict()).max(200),
      },
    },
    async ({ from, to, slots }) => {
      const today = taipeiDate();
      if (from < today) return fail(`from must be today (${today}) or later`);
      if (daysBetween(from, to) < 0 || daysBetween(today, to) > config.leadMaxDays) return fail(`need from <= to <= ${config.leadMaxDays} days from today`);
      const outside = slots.find((s) => s.date < from || s.date > to);
      if (outside) return fail(`slot date ${outside.date} is outside ${from}..${to}`);

      db.exec('BEGIN');
      try {
        db.prepare('DELETE FROM availability WHERE user_id = ? AND date BETWEEN ? AND ?').run(user.id, from, to);
        const ins = db.prepare('INSERT OR REPLACE INTO availability (user_id, date, slot, level) VALUES (?, ?, ?, ?)');
        for (const s of slots) ins.run(user.id, s.date, s.slot, s.level);
        db.exec('COMMIT');
      } catch (e) { db.exec('ROLLBACK'); throw e; }
      return ok({ from, to, free_slots_saved: slots.length });
    },
  );

  server.registerTool(
    'add_wish',
    {
      title: '登記願望',
      description: 'Write. Registers something the user wants to do (a movie, a restaurant, an activity) with anyone from their circle. Infer min/max people from the activity and confirm with the user. level "active" = eager, may trigger proposals to others; "passive" = happy to go if it comes up. Open to all the user\'s circles unless circle_id (from get_my_circles) is given. Do not name specific people: picking who to invite is not supported.',
      inputSchema: {
        text: z.string().trim().min(1).max(200),
        place: z.string().trim().min(1).max(100).optional(),
        min_people: z.number().int().min(2).max(20),
        max_people: z.number().int().min(2).max(20),
        level: z.enum(['active', 'passive']),
        circle_id: z.string().optional(),
      },
    },
    async (w) => {
      if (w.min_people > w.max_people) return fail('min_people must be <= max_people');
      if (w.circle_id && !inCircle(user.id, w.circle_id)) return fail('unknown circle_id; use get_my_circles');
      const id = randomUUID();
      db.prepare(`INSERT INTO wishes (id, user_id, circle_id, text, place, min_people, max_people, level)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(id, user.id, w.circle_id ?? null, w.text, w.place ?? null, w.min_people, w.max_people, w.level);
      return ok({ wish: wishView(myWishes(user.id, id)[0]) });
    },
  );

  server.registerTool(
    'list_my_wishes',
    {
      title: '我的願望',
      description: 'Read-only. Lists the user\'s own active wishes. To change one, remove it and add it again.',
      annotations: { readOnlyHint: true },
    },
    async () => ok({ wishes: myWishes(user.id).map(wishView) }),
  );

  server.registerTool(
    'remove_wish',
    {
      title: '刪除願望',
      description: 'Write. Removes one of the user\'s own wishes.',
      inputSchema: { wish_id: z.string() },
    },
    async ({ wish_id }) => {
      const r = db.prepare('UPDATE wishes SET active = 0 WHERE id = ? AND user_id = ? AND active = 1').run(wish_id, user.id);
      return r.changes ? ok({ removed: wish_id }) : fail('no such wish; use list_my_wishes');
    },
  );

  registerProposalTools(server, user);
}

function registerProposalTools(server: McpServer, user: User) {
  server.registerTool(
    'get_updates',
    {
      title: '檢查新消息',
      description: 'Read-only. Call this from the hourly scheduled task. Returns recent updates for the user (new proposals, confirmed plans, plans that did not work out), each with a stable update_id. Notify the user only about update_ids you have not shown them before, using the message text as written. For a proposal, ask whether they want to go or skip. For kind "confirmed", write a PRIVATE event in the user\'s own calendar with no guests (if one already exists for that proposal_id, update it). When a message says to delete the calendar event, delete the private event you wrote for that proposal_id.',
      annotations: { readOnlyHint: true },
    },
    async () => ok({ updates: updatesFor(user.id, Date.now()) }),
  );

  server.registerTool(
    'respond_to_proposal',
    {
      title: '回覆提案',
      description: 'Write. Records the user\'s answer to a proposal: "join" (I want to go) or "skip". There is no decline: skipping is treated the same as not replying and nobody is told. The user can change their answer until the proposal closes. Nobody sees any head count before the plan is confirmed.',
      inputSchema: { proposal_id: z.string(), answer: z.enum(['join', 'skip']) },
    },
    async ({ proposal_id, answer }) => {
      const err = respond(user.id, proposal_id, answer, Date.now());
      return err ? fail(err) : ok({ proposal: viewFor(user.id, proposal_id, Date.now())! });
    },
  );

  server.registerTool(
    'list_my_plans',
    {
      title: '我的行程',
      description: 'Read-only. Lists upcoming confirmed plans the user is going to, with who else is going. Use it to find the proposal_id when the user says they cannot make a plan (e.g. "週五去不了").',
      annotations: { readOnlyHint: true },
    },
    async () => ok({ plans: plansFor(user.id, Date.now()) }),
  );

  server.registerTool(
    'withdraw_from_plan',
    {
      title: '退出行程',
      description: 'Write. Takes the user out of a confirmed plan. The user does not need to explain: the others are only told the head count changed, and the system tries to fill the spot or suggest something else. Confirm which plan with the user first, then delete the private calendar event you wrote for it.',
      inputSchema: { proposal_id: z.string() },
    },
    async ({ proposal_id }) => {
      const err = withdraw(user.id, proposal_id, Date.now());
      return err ? fail(err) : ok({ withdrawn: proposal_id, next: 'Delete the private calendar event for this plan.' });
    },
  );

  server.registerTool(
    'browse_options',
    {
      title: '最近有什麼可以約',
      description: 'Read-only. Use when the user asks something like "anything I could do with friends soon?". Lists up to 5 possible plans that fit the user\'s free time. Nothing is sent to anyone until the user picks one with start_option.',
      annotations: { readOnlyHint: true },
    },
    async () => ok({ options: browse(user.id, Date.now()) }),
  );

  server.registerTool(
    'start_option',
    {
      title: '發起選項',
      description: 'Write. Turns an option from browse_options into a proposal sent to people in the circle who are free. Nobody is told who started it; the user also receives the same proposal and should answer it.',
      inputSchema: { option_id: z.string() },
    },
    async ({ option_id }) => {
      const r = startOption(user.id, option_id, Date.now());
      return r.error ? fail(r.error) : ok({ proposal: viewFor(user.id, r.proposal_id!, Date.now())! });
    },
  );
}

function myWishes(userId: string, onlyId?: string): WishRow[] {
  return db.prepare(`
    SELECT w.id, w.text, w.place, w.min_people, w.max_people, w.level, c.name AS circle
    FROM wishes w LEFT JOIN circles c ON c.id = w.circle_id
    WHERE w.user_id = ? AND w.active = 1 AND (? IS NULL OR w.id = ?)
    ORDER BY w.created_at`).all(userId, onlyId ?? null, onlyId ?? null) as WishRow[];
}
