import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { config } from './config.ts';
import { authenticate } from './auth.ts';
import { registerTools } from './tools.ts';
import { handleWeb } from './web.ts';
import { handleOAuth, resourceMetadataUrl } from './oauth.ts';
import { tick } from './engine.ts';

const MAX_BODY = 1_000_000;

async function readJson(req: http.IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('body too large'), { status: 413 });
    chunks.push(c);
  }
  const raw = Buffer.concat(chunks).toString();
  return raw ? JSON.parse(raw) : undefined;
}

function send(res: http.ServerResponse, status: number, body = '') {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(body);
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    try {
      if (url.pathname === '/healthz') return send(res, 200, '{"ok":true}');
      if (url.pathname !== '/mcp') return (await handleOAuth(req, res, url)) || (await handleWeb(req, res, url)) || send(res, 404);

      const user = authenticate(req, url);
      if (!user) {
        // Points OAuth-capable clients at our authorization server (MCP auth spec).
        res.setHeader('www-authenticate', `Bearer resource_metadata="${resourceMetadataUrl()}"`);
        return send(res, 401, '{"error":"unauthorized"}');
      }

      const body = req.method === 'POST' ? await readJson(req) : undefined;
      // Stateless: fresh server + transport per request, so any instance can serve any request.
      const server = new McpServer({ name: 'hangout-coordinator', version: '0.1.0' });
      registerTools(server, user);
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { transport.close(); server.close(); });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (e) {
      const status = (e as { status?: number }).status ?? (e instanceof SyntaxError ? 400 : 500);
      if (status === 500) console.error(e);
      if (!res.headersSent) send(res, status);
    }
  })
  .listen(config.port, () => console.log(`listening on ${config.port}`));

// ponytail: in-process timer, so only one instance may run. Gate it behind an env flag when scaling out.
setInterval(() => {
  try { tick(Date.now()); } catch (e) { console.error('tick failed', e); }
}, config.tickSeconds * 1000);
