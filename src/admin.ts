// Operator commands (run on the VM):
//   npm run add-user -- "Name"   new user with no circle (e.g. the reviewer test account)
//   npm run rekey -- "Name"      lost key: issue a new one; the old key and every connected Agent's token stop working
//   npm run rekey -- <user_id>   same, by account id — use this if a duplicate nickname makes the name ambiguous
import { createUser, issueKey } from './auth.ts';
import { db } from './db.ts';

const [cmd, name] = process.argv.slice(2);
if (cmd === 'add-user' && name) {
  const user = createUser(name);
  console.log(JSON.stringify({ user_id: user.id, api_key: issueKey(user.id) }));
} else if (cmd === 'rekey' && name) {
  // Match by id OR nickname: an attacker who registers a second account with the victim's nickname could otherwise
  // make the name ambiguous and block an emergency rekey (DoS). Passing the user_id is always unambiguous.
  const rows = db.prepare('SELECT id FROM users WHERE id = ? OR display_name = ?').all(name, name) as { id: string }[];
  if (rows.length !== 1) {
    console.error(`${rows.length} users matching "${name}"; need exactly 1 — pass the user_id to disambiguate`);
    process.exit(1);
  }
  console.log(JSON.stringify({ user_id: rows[0].id, api_key: issueKey(rows[0].id) }));
} else {
  console.error('usage: npm run add-user -- "<name>"  |  npm run rekey -- "<name>"');
  process.exit(1);
}
