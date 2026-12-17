import { failure, Fault, parse } from './core.js';

async function authorized(header, token) {
  if (!header.startsWith('Bearer ') || header.length > 263) return false;
  const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a,b] = await Promise.all([digest(header.slice(7)), digest(token)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function handle(request, env, run) {
  const headers = new Headers({
    'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Origin',
    'Referrer-Policy': 'no-referrer'
  });
  const reply = (data, status) => Response.json({ schemaVersion: 1, ...data }, { status, headers });
  try {
    const origin = request.headers.get('Origin');
    if (origin && origin !== env.ALLOWED_ORIGIN) throw new Fault('ORIGIN', 403);
    if (origin) headers.set('Access-Control-Allow-Origin', origin);
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Headers','Authorization');
      headers.set('Access-Control-Allow-Methods','GET, OPTIONS');
      headers.set('Access-Control-Max-Age','600');
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== 'GET') throw new Fault('METHOD',405);
    if (!/^[!-~]{32,256}$/.test(env.APP_ACCESS_TOKEN || '')) throw new Fault('TOKEN_SETUP', 503);
    if (!await authorized(request.headers.get('Authorization') || '', env.APP_ACCESS_TOKEN))
      throw new Fault('AUTH', 401);
    if (request.url.length > 640) throw new Fault('PARAMETERS');
    const args = parse(new URL(request.url));
    const result = await run(args);
    if (result.error) {
      if (result.error.retryAfter) headers.set('Retry-After', result.error.retryAfter);
      return reply({ error: result.error }, result.status);
    }
    return reply({ data: result.data }, 200);
  } catch (e) {
    return reply({ error: failure(e) }, e instanceof Fault ? e.status : 500);
  }
}
