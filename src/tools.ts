import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { config } from './config.ts';
import { db } from './db.ts';
import type { User } from './auth.ts';

const reply = (data: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  structuredContent: data,
});

export function registerTools(server: McpServer, user: User) {
  server.registerTool(
    'get_my_circles',
    {
      title: '我的圈子',
      description: 'Read-only. Lists the circles the user belongs to and whether each has started matching. Never reveals members or member counts.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      const rows = db.prepare(`
        SELECT c.name, (SELECT COUNT(*) FROM memberships m2 WHERE m2.circle_id = c.id) AS n
        FROM circles c JOIN memberships m ON m.circle_id = c.id
        WHERE m.user_id = ?`).all(user.id) as { name: string; n: number }[];
      // The count stays server-side; only a boolean leaves.
      return reply({
        circles: rows.map((r) => ({ name: r.name, matching_started: r.n >= config.minCircleSize })),
      });
    },
  );
}
