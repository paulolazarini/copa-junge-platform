// The URL is the only source of view preference; no stored choice overrides it.
export function statsViewFromUrl(input) {
  return new URL(input, 'https://www.copajunge.games').searchParams.get('view') === 'table' ? 'table' : 'team';
}

export function statsViewUrl(input, view) {
  const url = new URL(input, 'https://www.copajunge.games');
  url.searchParams.set('view', view === 'table' ? 'table' : 'teams');
  return `${url.pathname}${url.search}${url.hash}`;
}
