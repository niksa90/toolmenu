// A well-behaved server on the official SDK. Serves 2026-07-28 via serveStdio,
// or only the 2025 protocol when LEGACY=1. LOGGING=1 advertises the logging capability.
import { StdioServerTransport, serveStdio } from '@modelcontextprotocol/server/stdio';
import { build } from './forms.mjs';

const make = () => build({ logging: !!process.env.LOGGING });
if (process.env.LEGACY) {
  await make().connect(new StdioServerTransport());
} else {
  serveStdio(make);
}
