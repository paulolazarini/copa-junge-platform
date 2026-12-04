const allowedMethods = 'POST, OPTIONS';
const allowedHeaders = 'authorization, apikey, content-type, x-client-info';

const ALLOWED_ORIGIN_REGEX = /^https:\/\/((www\.)?copajunge\.games|simulador-cj7(-[a-z0-9]+)?\.vercel\.app|localhost(:[0-9]+)?)$/i;

function originIsAllowed(origin: string) {
  if (!origin) return true;
  if (ALLOWED_ORIGIN_REGEX.test(origin)) return true;
  try {
    const url = new URL(origin);
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch { return false; }
}

function cors(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin || 'https://simulador-cj7.vercel.app',
    'Access-Control-Allow-Headers': allowedHeaders,
    'Access-Control-Allow-Methods': allowedMethods,
    'Vary': 'Origin',
  };
}

function reply(origin: string, body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: cors(origin) });
}

function steamPath(value: unknown) {
  if (typeof value !== 'string' || value.length > 300) return null;
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { return null; }
  if (!['steamcommunity.com', 'www.steamcommunity.com'].includes(url.hostname.toLowerCase()) || url.username || url.password || url.port) return null;
  const match = url.pathname.match(/^\/(id|profiles)\/([^/]+)\/?$/i);
  if (!match) return null;
  let identifier: string;
  try { identifier = decodeURIComponent(match[2]); } catch { return null; }
  const kind = match[1].toLowerCase();
  if (kind === 'profiles' ? !/^\d{17}$/.test(identifier) : !/^[a-z0-9_-]{2,64}$/i.test(identifier)) return null;
  return { kind, identifier };
}

function xmlValue(xml: string, tag: string) {
  const match = xml.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, 'i'));
  return match?.[1]
    .replace(/^\s*<!\[CDATA\[/, '')
    .replace(/\]\]>\s*$/, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .trim() || '';
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin') || '';
  if (!originIsAllowed(origin)) return reply('', { error: 'origin_not_allowed' }, 403);
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors(origin) });
  if (request.method !== 'POST') return reply(origin, { error: 'method_not_allowed' }, 405);

  const authorization = request.headers.get('Authorization');
  const apiKey = request.headers.get('apikey');
  const projectUrl = Deno.env.get('SUPABASE_URL');
  if (!authorization || !apiKey || !projectUrl) return reply(origin, { error: 'unauthorized' }, 401);

  try {
    const authResponse = await fetch(`${projectUrl}/auth/v1/user`, {
      headers: { Authorization: authorization, apikey: apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (!authResponse.ok) return reply(origin, { error: 'unauthorized' }, 401);

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 4096) return reply(origin, { error: 'invalid_profile_url' }, 400);
    const body = await request.text();
    if (body.length > 4096) return reply(origin, { error: 'invalid_profile_url' }, 400);
    let input: Record<string, unknown>;
    try { input = JSON.parse(body); } catch { return reply(origin, { error: 'invalid_profile_url' }, 400); }
    const profile = steamPath(input?.steam_url);
    if (!profile) return reply(origin, { error: 'invalid_profile_url' }, 400);

    const steamUrl = new URL(`https://steamcommunity.com/${profile.kind}/${encodeURIComponent(profile.identifier)}/`);
    steamUrl.searchParams.set('xml', '1');
    const steamResponse = await fetch(steamUrl, { signal: AbortSignal.timeout(10000) });
    if (!steamResponse.ok) return reply(origin, { error: 'steam_profile_unavailable' }, 502);
    const xml = await steamResponse.text();
    const steamId = xmlValue(xml, 'steamID64');
    const avatarUrl = xmlValue(xml, 'avatarFull');
    let avatar: URL;
    try { avatar = new URL(avatarUrl); } catch { return reply(origin, { error: 'steam_avatar_unavailable' }, 422); }
    if (!/^\d{17}$/.test(steamId) || avatar.protocol !== 'https:' || avatar.username || avatar.password || !avatar.hostname.endsWith('.steamstatic.com')) {
      return reply(origin, { error: 'steam_avatar_unavailable' }, 422);
    }

    return reply(origin, {
      steam_id: steamId,
      avatar_url: avatar.href,
      profile_url: `https://steamcommunity.com/profiles/${steamId}`,
    });
  } catch {
    return reply(origin, { error: 'steam_profile_unavailable' }, 502);
  }
});
