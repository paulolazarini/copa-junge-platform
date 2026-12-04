// Existing public directory route, keyed by the verified Steam identity.
export function statsPlayerHref(player) {
  const id=String(player.id);
  if(!/^\d{17}$/.test(id))throw new Error('Expected confirmed SteamID64 for CJ7 profile');
  return `/player?${new URLSearchParams({id,edition:'cj7',season:'COPA_JUNGE_7'})}`;
}
