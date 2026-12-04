// Run before the home page can consume a recovery hash as an ordinary sign-in.
(() => {
  if (typeof location === 'undefined' || typeof window === 'undefined') return;
  const hash = new URLSearchParams(location.hash.slice(1));
  const query = new URLSearchParams(location.search);
  const callbackError = hash.has('error') || hash.has('error_code');
  const recovery = hash.get('type') === 'recovery' || query.has('recovery');
  if ((!recovery && !callbackError) || /^\/conta(?:\/|\/index\.html)?$/.test(location.pathname)) return;
  window.CJ7RecoveryRedirecting = true;
  // Keep credentials in the fragment, never in a query, storage or logs.
  location.replace(`/conta?recovery=1${location.hash}`);
})();
