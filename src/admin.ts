// Manual user creation for tests and Alpha bootstrapping: npm run add-user -- "Name"
import { createUser, issueKey } from './auth.ts';

const [cmd, name] = process.argv.slice(2);
if (cmd !== 'add-user' || !name) {
  console.error('usage: npm run add-user -- "<display name>"');
  process.exit(1);
}
const user = createUser(name);
console.log(JSON.stringify({ user_id: user.id, api_key: issueKey(user.id) }));
