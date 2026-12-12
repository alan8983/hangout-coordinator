// Alpha step 6: privacy check against a real DB (read-only use of the engine's output functions).
// On the VM: set -a; . ~/hangout-data/env; set +a; npm run privacy-check
// Replays what every user would get from get_updates / list_my_plans right now and checks:
//  - no seed, score, skip, member or count data leaves;
//  - nobody else's name appears in anything that is not a confirmed plan they are going to;
//  - time tables still hold only coarse slots (no calendar content can be stored), and nothing in the past.
import { db } from './db.ts';
import { plansFor, updatesFor } from './engine.ts';

const now = Date.now();
const FORBIDDEN = ['seed', 'score', 'hidden', 'user_id', 'member', 'count', 'withdrawn', 'skip"', '"n":'];
const users = db.prepare('SELECT id, display_name FROM users').all() as { id: string; display_name: string }[];
const problems: string[] = [];
let checked = 0;

const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name).join(',');
for (const [t, want] of [['busy', 'user_id,date,slot'], ['very_free', 'user_id,date,slot'], ['templates', 'user_id,weekday,slot']]) {
  if (cols(t) !== want) problems.push(`${t} has unexpected columns: ${cols(t)}`);
}
const today = new Date(now + 8 * 3600e3).toISOString().slice(0, 10);
for (const t of ['busy', 'very_free']) {
  const old = (db.prepare(`SELECT COUNT(*) AS n FROM ${t} WHERE date < ?`).get(today) as { n: number }).n;
  if (old) problems.push(`${t} still holds ${old} past rows`);
}

for (const u of users) {
  const others = users.filter((o) => o.id !== u.id && o.display_name.length >= 2).map((o) => o.display_name);
  const items: { status?: unknown; text: string }[] = [
    ...updatesFor(u.id, now).map((x) => ({ status: x.proposal.status, text: JSON.stringify(x) })),
    ...plansFor(u.id, now).map((x) => ({ status: x.status, text: JSON.stringify(x) })),
  ];
  for (const it of items) {
    checked++;
    const who = u.id.slice(0, 8);
    for (const w of FORBIDDEN) if (it.text.includes(w)) problems.push(`user ${who}: output contains "${w}"`);
    if (it.status !== 'confirmed') {
      for (const n of others) if (it.text.includes(n)) problems.push(`user ${who}: another user's name in a ${it.status} item`);
    }
  }
}

console.log(`${users.length} users, ${checked} outputs checked`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('PRIVACY OK');
