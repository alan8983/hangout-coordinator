// Operator commands (run on the VM):
//   npm run add-user -- "Name"   new user with no circle (e.g. the reviewer test account)
//   npm run rekey -- "Name"      lost key: issue a new one; the old key and every connected Agent's token stop working
import { createUser, issueKey } from './auth.ts';
import { db } from './db.ts';

const [cmd, name] = process.argv.slice(2);
if (cmd === 'add-user' && name) {
  const user = createUser(name);
  console.log(JSON.stringify({ user_id: user.id, api_key: issueKey(user.id) }));
} else if (cmd === 'rekey' && name) {
  const rows = db.prepare('SELECT id FROM users WHERE display_name = ?').all(name) as { id: string }[];
  if (rows.length !== 1) {
    console.error(`${rows.length} users named "${name}"; need exactly 1`);
    process.exit(1);
  }
  console.log(JSON.stringify({ user_id: rows[0].id, api_key: issueKey(rows[0].id) }));
} else {
  console.error('usage: npm run add-user -- "<name>"  |  npm run rekey -- "<name>"');
  process.exit(1);
}
