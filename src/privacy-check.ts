// Alpha step 6: privacy check against a real DB (read-only use of the engine's output functions).
// On the VM: set -a; . ~/hangout-data/env; set +a; npm run privacy-check
// Replays what every user would get from get_updates / list_my_plans / get_wish_pool right now and checks:
//  - no score, skip, member, seed, quota or count data leaves;
//  - a proposal before confirmation names nobody but the wish owner (and nobody at all for mealtime proposals);
//  - the pool only holds wishes from friends;
//  - time tables still hold only coarse slots (no calendar content can be stored), and nothing in the past.
import { db } from './db.ts';
import { areFriends, getWish, plansFor, poolFor, updatesFor } from './engine.ts';

const now = Date.now();
const FORBIDDEN = ['seed', 'score', 'hidden', 'user_id', 'member', 'withdrawn', 'skip"', '"n":', 'counts_quota', 'very_free'];
const users = db.prepare('SELECT id, display_name FROM users').all() as { id: string; display_name: string }[];
const problems: string[] = [];
let checked = 0;

const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name).join(',');
for (const [t, want] of [
  ['busy', 'user_id,date,slot'],
  ['templates', 'user_id,weekday,slot'],
  ['very_free', 'user_id,date,slot,circle_ids,created_at'],
]) {
  if (cols(t) !== want) problems.push(`${t} has unexpected columns: ${cols(t)}`);
}
const today = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
const oldBusy = (db.prepare('SELECT COUNT(*) AS n FROM busy WHERE date < ?').get(today) as { n: number }).n;
if (oldBusy) problems.push(`busy still holds ${oldBusy} past rows`);
const oldVf = (db.prepare('SELECT COUNT(*) AS n FROM very_free WHERE date < ?').get(today) as { n: number }).n;
if (oldVf) problems.push(`very_free still holds ${oldVf} past rows`);

for (const u of users) {
  const who = u.id.slice(0, 8);
  const items: { kind?: unknown; proposal?: any; text: string }[] = [
    ...updatesFor(u.id, now).map((x) => ({ kind: x.kind, proposal: x.proposal, text: JSON.stringify(x) })),
    ...plansFor(u.id, now).map((x) => ({ kind: 'plan', proposal: x, text: JSON.stringify(x) })),
  ];
  for (const it of items) {
    checked++;
    for (const w of FORBIDDEN) if (it.text.includes(w)) problems.push(`user ${who}: output contains "${w}"`);
    if (it.proposal && it.proposal.status !== 'confirmed') {
      for (const o of users) {
        if (o.id !== u.id && o.display_name.length >= 2 && o.display_name !== it.proposal.wish_of && it.text.includes(o.display_name)) {
          problems.push(`user ${who}: another user's name in a ${it.proposal.status} proposal`);
        }
      }
    }
  }
  for (const w of poolFor(u.id)) {
    checked++;
    const owner = getWish(String(w.wish_id))?.user_id; // nicknames aren't unique
    if (!owner || !areFriends(u.id, owner)) problems.push(`user ${who}: pool holds a wish from a non-friend`);
  }
}

console.log(`${users.length} users, ${checked} outputs checked`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('PRIVACY OK');
