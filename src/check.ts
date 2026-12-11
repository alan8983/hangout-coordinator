// Smoke check against a running server: npm run check -- <base-url> <api-key>
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const [base, key] = process.argv.slice(2);
if (!base || !key) throw new Error('usage: npm run check -- <base-url> <api-key>');

assert.equal((await fetch(`${base}/mcp`, { method: 'POST' })).status, 401, 'no key must be rejected');
assert.equal((await fetch(`${base}/mcp`, { method: 'POST', headers: { authorization: 'Bearer wrong' } })).status, 401, 'bad key must be rejected');

const client = new Client({ name: 'check', version: '0' });
await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
  requestInit: { headers: { authorization: `Bearer ${key}` } },
}));
const { tools } = await client.listTools();
assert.ok(tools.some((t) => t.name === 'get_my_circles'));
const r = await client.callTool({ name: 'get_my_circles', arguments: {} });
assert.ok(Array.isArray((r.structuredContent as { circles: unknown[] }).circles));
await client.close();
console.log('OK', tools.map((t) => t.name).join(', '));
