import { failure, Fault, parse } from './core.js';

async function authorized(header, token) {
  if (!header.startsWith('Bearer ') || header.length > 263) return false;
  const digest = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a,b] = await Promise.all([digest(header.slice(7)), digest(token)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// A scoped, expiring credential signed with the personal secret. The raw
// access token is never placed in a cookie or sent back to the client.
const cookieName = '__Host-stock-session';
const lifetime = 30 * 24 * 60 * 60;
const cookieAttrs = 'Path=/; Secure; HttpOnly; SameSite=None; Partitioned';
const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
const unhex = value => Uint8Array.from(value.match(/../g),x => parseInt(x,16));
const signingKey = token => crypto.subtle.importKey('raw',encoder.encode(token),
  { name:'HMAC',hash:'SHA-256' },false,['sign','verify']);
const payload = (origin,value) => encoder.encode('stock-session-v1:' + origin + ':' + value);

async function newCookie(token,origin) {
  const expiry = Math.floor(Date.now()/1000) + lifetime;
  const value = expiry + '.' + crypto.randomUUID();
  const signature = hex(await crypto.subtle.sign('HMAC',await signingKey(token),payload(origin,value)));
  return cookieName + '=' + value + '.' + signature + '; Max-Age=' + lifetime + '; ' + cookieAttrs;
}
async function cookieAuthorized(request,token,origin) {
  // Cookies are accepted only from the exact configured frontend origin.
  if (!origin) return false;
  const raw = (request.headers.get('Cookie') || '').split(';').map(s => s.trim())
    .find(s => s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  if (!raw || !/^\d{10}\.[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(raw)) return false;
  const [expires,nonce,signature] = raw.split('.');
  const current = Math.floor(Date.now()/1000);
  if (+expires <= current || +expires > current + lifetime) return false;
  return crypto.subtle.verify('HMAC',await signingKey(token),unhex(signature),payload(origin,expires+'.'+nonce));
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
    if (origin) {
      headers.set('Access-Control-Allow-Origin', origin);
      headers.set('Access-Control-Allow-Credentials','true');
    }
    if (request.method === 'OPTIONS') {
      headers.set('Access-Control-Allow-Headers','Authorization');
      headers.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');
      headers.set('Access-Control-Max-Age','600');
      return new Response(null, { status: 204, headers });
    }
    if (request.url.length > 640) throw new Fault('PARAMETERS');
    const url = new URL(request.url);
    const isSession = url.pathname === '/v1/session';
    const isLogout = url.pathname === '/v1/logout';
    if (request.method !== 'GET' && !(request.method === 'POST' && (isSession || isLogout)))
      throw new Fault('METHOD',405);
    if ((isSession || isLogout) && (!origin || url.searchParams.size)) throw new Fault('ORIGIN',403);
    if (isLogout && request.method === 'POST') {
      headers.append('Set-Cookie',cookieName+'=; Max-Age=0; '+cookieAttrs);
      return reply({ data:true },200);
    }
    if (!/^[!-~]{32,256}$/.test(env.APP_ACCESS_TOKEN || '')) throw new Fault('TOKEN_SETUP', 503);
    const auth = request.headers.get('Authorization') || '';
    // An explicitly provided bearer credential must be valid; never silently
    // substitute an old session if a new token was entered incorrectly.
    const bearer = await authorized(auth, env.APP_ACCESS_TOKEN);
    if (isSession && request.method === 'POST') {
      if (!bearer) throw new Fault('AUTH',401);
      headers.append('Set-Cookie',await newCookie(env.APP_ACCESS_TOKEN,origin));
      return reply({ data:true },200);
    }
    if (!bearer && (auth || !await cookieAuthorized(request,env.APP_ACCESS_TOKEN,origin)))
      throw new Fault('AUTH', 401);
    if (isSession) return reply({ data:true },200);
    const args = parse(url);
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

