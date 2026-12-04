export const CJ7_PINNED_ROUTES = Object.freeze({
  community: '/draft?view=community',
  draft: '/draft',
  pickem: '/pickem',
  cj7: '/',
  times: '/times',
});

export const CJ7_PINNED_SLUGS = Object.freeze(Object.keys(CJ7_PINNED_ROUTES));

export function cj7PinnedRoute(slug, extra, hash = '') {
  const route = CJ7_PINNED_ROUTES[slug];
  if (!route) return null;
  const url = new URL(route, 'https://copa.junge.invalid');
  extra?.forEach((value, key) => {
    if (key !== 'tab' && !url.searchParams.has(key)) url.searchParams.set(key, value);
  });
  url.searchParams.set('season', 'COPA_JUNGE_7');
  return `${url.pathname}${url.search}${url.hash || hash}`;
}
