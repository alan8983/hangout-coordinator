// Spike: minimal fake MCP endpoint to test Muse custom connector + hourly scheduled pull.
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

const API_KEY = process.env.API_KEY;
if (!API_KEY) throw new Error('API_KEY env var required');
const PORT = process.env.PORT || 3000;

// ponytail: in-memory call log, resets on redeploy; fine for a spike.
const calls = [];

// Muse docs don't say how the key is sent, so accept all three and record which one was used.
function authMethod(req, url) {
  if (req.headers.authorization === `Bearer ${API_KEY}`) return 'bearer';
  if (req.headers['x-api-key'] === API_KEY) return 'x-api-key';
  if (url.searchParams.get('key') === API_KEY) return 'query';
  return null;
}

// A new proposal id every hour (Taipei time), so each hourly pull sees "new" content.
function fakeProposal() {
  const now = new Date();
  const tpe = new Date(now.getTime() + 8 * 3600e3);
  const hourKey = tpe.toISOString().slice(0, 13).replace(/[-T]/g, '');
  return {
    proposal_id: `spike-${hourKey}`,
    activity: '看《沙丘：第三部》',
    slot: '週五 晚餐後（19:30）',
    place: '信義威秀',
    status: 'pending',
    reply_options: ['我要去', '略過'],
    reply_deadline: '推出後 24 小時',
    note: '這是技術測試用的假提案，不是真的邀約。',
    generated_at: now.toISOString(),
  };
}

function buildServer() {
  const server = new McpServer({ name: 'hangout-coordinator-spike', version: '0.0.1' });
  server.registerTool(
    'get_pending_proposals',
    {
      title: '取得待回覆的聚會提案',
      description:
        'Read-only. Returns hangout proposals waiting for the user\'s reply. Each proposal has a proposal_id; a proposal_id the user has not seen before is new and should be shown to the user.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const result = { proposals: [fakeProposal()] };
      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result,
      };
    },
  );
  return server;
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString();
  return raw ? JSON.parse(raw) : undefined;
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    try {
      if (url.pathname === '/') return res.end('ok');

      const auth = authMethod(req, url);
      if (!auth) {
        console.log(JSON.stringify({ t: new Date().toISOString(), path: url.pathname, auth: 'REJECTED', ua: req.headers['user-agent'] }));
        res.writeHead(401, { 'content-type': 'application/json' });
        return res.end('{"error":"unauthorized"}');
      }

      // Call history for checking whether the hourly schedule actually fires.
      if (url.pathname === '/calls') {
        res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify(calls, null, 2));
      }

      if (url.pathname !== '/mcp') { res.writeHead(404); return res.end(); }

      const body = req.method === 'POST' ? await readBody(req) : undefined;
      const entry = {
        t: new Date().toISOString(),
        method: req.method,
        rpc: [body].flat().filter(Boolean).map((m) => m.method + (m.params?.name ? `:${m.params.name}` : '')).join(','),
        auth,
        ua: req.headers['user-agent'],
        protocol: [body].flat().find((m) => m?.method === 'initialize')?.params?.protocolVersion,
      };
      calls.push(entry);
      if (calls.length > 2000) calls.shift();
      console.log(JSON.stringify(entry));

      // Stateless: fresh server + transport per request.
      const server = buildServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { transport.close(); server.close(); });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) { res.writeHead(500); res.end(); }
    }
  })
  .listen(PORT, () => console.log(`listening on ${PORT}`));
