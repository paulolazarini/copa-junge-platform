const STEAM_COMMUNITY_HOSTS = new Set(['steamcommunity.com', 'www.steamcommunity.com']);

export function normalizeCopaJungeUsername(value) {
  const username = String(value ?? '').normalize('NFC').trim();
  if (!/^[\p{L}\p{N}_.-]{2,24}$/u.test(username)) throw new Error('copa-username');
  return username;
}

export function normalizeSteamUsername(value) {
  const name = String(value ?? '').normalize('NFC').trim();
  if (!name) return '';
  if ([...name].length > 64 || /[\u0000-\u001f\u007f]/u.test(name)) throw new Error('steam-username');
  return name;
}

export function normalizeSteamProfileUrl(value) {
  const input = String(value ?? '').trim();
  if (!input) return '';
  if (/^[a-z][a-z\d+.-]*:/i.test(input) && !/^https?:\/\//i.test(input)) throw new Error('steam-url');
  const candidate = /^https?:\/\//i.test(input)
    ? input
    : input.startsWith('//') ? `https:${input}` : `https://${input}`;

  let url;
  try { url = new URL(candidate); } catch { throw new Error('steam-url'); }
  if (!['http:', 'https:'].includes(url.protocol)
    || !STEAM_COMMUNITY_HOSTS.has(url.hostname.toLowerCase())
    || url.username || url.password || url.port) throw new Error('steam-url');

  const match = url.pathname.match(/^\/(id|profiles)\/([^/]+)\/?$/i);
  if (!match) throw new Error('steam-url');
  const kind = match[1].toLowerCase();
  let identifier;
  try { identifier = decodeURIComponent(match[2]); } catch { throw new Error('steam-url'); }
  const valid = kind === 'profiles' ? /^\d{17}$/.test(identifier) : /^[a-z0-9_-]{2,64}$/i.test(identifier);
  if (!valid) throw new Error('steam-url');
  return `https://steamcommunity.com/${kind}/${encodeURIComponent(identifier)}`;
}

export function createSteamSignupMetadata(username, profileUrl) {
  const steamUsername = normalizeSteamUsername(username);
  const steamProfileUrl = normalizeSteamProfileUrl(profileUrl);
  return {
    ...(steamUsername ? { steam_username: steamUsername } : {}),
    ...(steamProfileUrl ? { steam_profile_url: steamProfileUrl } : {}),
  };
}

export function createAuthSignupMetadata(username, steamUsername, profileUrl) {
  return {
    username: normalizeCopaJungeUsername(username),
    ...createSteamSignupMetadata(steamUsername, profileUrl),
  };
}
