// Smoke check: node check.mjs <base-url> <key>
import assert from 'node:assert';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const [base = 'http://localhost:3000', key = 'test'] = process.argv.slice(2);
assert.equal((await fetch(`${base}/mcp`, { method: 'POST' })).status, 401);
const c = new Client({ name: 'check', version: '0' });
await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${key}` } } }));
const { tools } = await c.listTools();
assert.deepEqual(tools.map((t) => t.name), ['get_pending_proposals']);
const r = await c.callTool({ name: 'get_pending_proposals', arguments: {} });
assert.match(r.structuredContent.proposals[0].proposal_id, /^spike-\d{10}$/);
const calls = await (await fetch(`${base}/calls`, { headers: { 'x-api-key': key } })).json();
assert.ok(calls.some((x) => x.rpc === 'tools/call:get_pending_proposals'));
console.log("OK", r.structuredContent.proposals[0].proposal_id);
await c.close();
