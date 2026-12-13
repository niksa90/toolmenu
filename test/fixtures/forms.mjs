// The well-behaved forms server, shared by the stdio and HTTP fixtures.
import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod';

// logging: advertise the logging capability (deprecated in 2026-07-28).
export function build({ logging = false } = {}) {
  const server = new McpServer({ name: 'forms-fixture', version: '1.2.3' }, { capabilities: { tools: { listChanged: true }, ...(logging ? { logging: {} } : {}) } });
  const text = (t) => ({ content: [{ type: 'text', text: t }] });
  server.registerTool(
    'search_forms',
    { description: 'Search forms by title. Returns form_id for each match.', inputSchema: { query: z.string() }, annotations: { readOnlyHint: true } },
    async () => text('[]'),
  );
  server.registerTool(
    'get_form',
    { description: 'Get one form by form_id.', inputSchema: { form_id: z.string() }, annotations: { readOnlyHint: true } },
    async () => text('{}'),
  );
  server.registerTool(
    'delete_form',
    {
      description: 'Delete a form. Use dry_run first to see what would be deleted.',
      inputSchema: { form_id: z.string(), dry_run: z.boolean().optional() },
      annotations: { readOnlyHint: false, destructiveHint: true },
    },
    async () => text('ok'),
  );
  return server;
}
