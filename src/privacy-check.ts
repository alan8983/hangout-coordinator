// Alpha step 6: privacy check against a real DB (read-only use of the engine's output functions).
// On the VM: set -a; . ~/hangout-data/env; set +a; npm run privacy-check
// Replays what every user would get from get_updates / list_my_plans / browse_options right now and checks:
//  - no seed, score, skip, member or count data leaves;
//  - nobody else's name appears in anything that is not a confirmed plan they are going to;
//  - the availability table still holds only coarse slots (no calendar content can be stored).
import { db } from './db.ts';
import { browse, plansFor, updatesFor } from './engine.ts';

const now = Date.now();
const FORBIDDEN = ['seed', 'score', 'hidden', 'user_id', 'member', 'count', 'withdrawn', 'skip"', '"n":'];
const users = db.prepare('SELECT id, display_name FROM users').all() as { id: string; display_name: string }[];
const problems: string[] = [];
let checked = 0;

const cols = (db.prepare('PRAGMA table_info(availability)').all() as { name: string }[]).map((c) => c.name).join(',');
if (cols !== 'user_id,date,slot,level') problems.push(`availability has unexpected columns: ${cols}`);

for (const u of users) {
  const others = users.filter((o) => o.id !== u.id && o.display_name.length >= 2).map((o) => o.display_name);
  const items: { status?: unknown; text: string }[] = [
    ...updatesFor(u.id, now).map((x) => ({ status: x.proposal.status, text: JSON.stringify(x) })),
    ...plansFor(u.id, now).map((x) => ({ status: x.status, text: JSON.stringify(x) })),
    ...browse(u.id, now).map((x) => ({ text: JSON.stringify(x) })),
  ];
  for (const it of items) {
    checked++;
    const who = u.id.slice(0, 8);
    for (const w of FORBIDDEN) if (it.text.includes(w)) problems.push(`user ${who}: output contains "${w}"`);
    if (it.status !== 'confirmed') {
      for (const n of others) if (it.text.includes(n)) problems.push(`user ${who}: another user's name in a ${it.status ?? 'browse'} item`);
    }
  }
}

console.log(`${users.length} users, ${checked} outputs checked`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
console.log('PRIVACY OK');
