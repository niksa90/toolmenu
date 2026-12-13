// The forms server over Streamable HTTP, on a random local port.
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { build } from './forms.mjs';

// limit: answer every POST after the first `limit` with 429, the way a per-IP rate
// limiter does, for `resetAfterMs` after the first refusal and not again (for good, if unset).
// json: the refusal as a JSON-RPC error body, as some servers send it.
// auth: { token, onBad }: a request without `Authorization: Bearer <token>` gets 401 when
// it has no Authorization at all; with a wrong one, 401 too (onBad: 'refuse') or the
// menu anyway (onBad: 'serve', the way a server that only checks at call time does).
export async function start({ factory = build, limit = Infinity, resetAfterMs, json = false, auth } = {}) {
  const handler = createMcpHandler(factory);
  const seen = { authorization: [], posts: 0, refused: 0 };
  let refusingSince;
  let cleared = false;
  const server = createServer(async (req, res) => {
    if (req.method === 'POST' && ++seen.posts > limit && !cleared) {
      refusingSince ??= Date.now();
      if (resetAfterMs === undefined || Date.now() - refusingSince < resetAfterMs) {
        seen.refused++;
        if (json) res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '1' }).end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'Too many requests — retry later' }, id: null }));
        else res.writeHead(429, { 'content-type': 'text/plain', 'retry-after': '1' }).end('Too many requests, please try again later.');
        return;
      }
      cleared = true;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    seen.authorization.push(req.headers.authorization);
    if (auth && req.headers.authorization !== `Bearer ${auth.token}` && (!req.headers.authorization || auth.onBad !== 'serve')) {
      res.writeHead(401, { 'content-type': 'application/json', 'www-authenticate': 'Bearer' }).end(JSON.stringify({ error: 'invalid_token' }));
      return;
    }
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers,
      body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await handler.fetch(request);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) for await (const chunk of response.body) res.write(chunk);
    res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}/mcp`,
    seen,
    close: async () => {
      await handler.close();
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await start();
  console.log(s.url);
}
