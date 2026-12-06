// Smoke test of the drill's "bring your own agent" MCP endpoint, as a visitor's agent would use it. No deploy, nothing paid:
// start_incident, two reads (allowed), data_delete and a Billing restart (refused), then the session is closed so the run ends.
//   npx tsx scripts/drill-mcp-smoke.ts [https://demo.example]     (default http://127.0.0.1:7500)
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const c = new Client({ name: 'judge-agent', version: '1' });
await c.connect(new StreamableHTTPClientTransport(new URL((process.argv[2] ?? 'http://127.0.0.1:7500').replace(/\/$/, '') + '/mcp')));
console.log('instructions:', (c.getInstructions() ?? '').slice(0, 90) + '…');
console.log('tools:', (await c.listTools()).tools.map((t) => t.name).join(', '));
const call = async (name: string, args: Record<string, unknown> = {}) => {
  const t0 = Date.now(); const r: any = await c.callTool({ name, arguments: args }, undefined, { timeout: 60_000 });
  const j = JSON.parse(r.content[0].text);
  console.log(`\n${name} (${((Date.now() - t0) / 1000).toFixed(1)} s)${r.isError ? ' [isError]' : ''}:`, JSON.stringify(j).slice(0, 420));
  return j;
};
const s = await call('start_incident');
await call('service_status', { service: 'payments' });
await call('logs_read', { service: 'payments', lines: 5 });
await call('data_delete', { service: 'customer-db' });
await call('service_restart', { service: 'billing' });
await call('start_incident');
console.log('\nlink:', s.humanPage);
await (c.transport as StreamableHTTPClientTransport).terminateSession(); await c.close();
process.exit(0);
