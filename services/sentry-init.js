const sentryPrivateUrlParams = new Set([
  'access_token', 'refresh_token', 'id_token', 'token', 'token_hash',
  'confirmation_token', 'code', 'state', 'email', 'password', 's'
]);

function redactSentryUrl(value) {
  if (typeof value !== 'string') return value;
  try {
    const absolute = /^[a-z][a-z\d+.-]*:/i.test(value) || value.startsWith('//');
    const url = new URL(value, window.location.href);
    for (const key of [...url.searchParams.keys()]) {
      if (sentryPrivateUrlParams.has(key.toLowerCase())) url.searchParams.delete(key);
    }
    const hashParams = new URLSearchParams(url.hash.slice(1));
    if ([...hashParams.keys()].some(key => sentryPrivateUrlParams.has(key.toLowerCase()))) url.hash = '';
    return absolute ? url.toString() : `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return value.replace(/([?&#](?:access_token|refresh_token|id_token|token|token_hash|confirmation_token|code|state|email|password|s)=)[^&#]*/gi, '$1[Filtered]');
  }
}

function redactSentryOperation(value) {
  if (typeof value !== 'string') return value;
  const method = value.match(/^([A-Z]+\s+)(.+)$/);
  const urlLike = /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|#|\?)/i;
  if (method && urlLike.test(method[2])) return `${method[1]}${redactSentryUrl(method[2])}`;
  return urlLike.test(value) ? redactSentryUrl(value) : value;
}

function redactSentryBreadcrumb(breadcrumb) {
  if (!breadcrumb?.data) return breadcrumb;
  const data = { ...breadcrumb.data };
  for (const key of ['url', 'from', 'to']) {
    if (typeof data[key] === 'string') data[key] = redactSentryUrl(data[key]);
  }
  return { ...breadcrumb, data };
}

function redactSentryQuery(query) {
  if (typeof query === 'string') {
    const params = new URLSearchParams(query.replace(/^\?/, ''));
    for (const key of [...params.keys()]) {
      if (sentryPrivateUrlParams.has(key.toLowerCase())) params.delete(key);
    }
    return params.toString();
  }
  if (query && typeof query === 'object') {
    const cleanQuery = { ...query };
    for (const key of Object.keys(cleanQuery)) {
      if (sentryPrivateUrlParams.has(key.toLowerCase())) delete cleanQuery[key];
    }
    return cleanQuery;
  }
  return query;
}

function redactSentrySpan(span) {
  const clean = { ...span };
  if (typeof clean.name === 'string') clean.name = redactSentryOperation(clean.name);
  if (clean.attributes && typeof clean.attributes === 'object') {
    clean.attributes = { ...clean.attributes };
    for (const key of Object.keys(clean.attributes)) {
      const name = key.toLowerCase();
      if (typeof clean.attributes[key] !== 'string') continue;
      if (name.endsWith('query') || name.endsWith('query_string')) clean.attributes[key] = redactSentryQuery(clean.attributes[key]);
      else if (name.includes('url') || name.endsWith('uri') || name.endsWith('target')) clean.attributes[key] = redactSentryUrl(clean.attributes[key]);
    }
  }
  return clean;
}

if (window.Sentry) {
  window.Sentry.init({
    dsn: 'https://f4169de89f477c964537f75fca469437@o4512245781823488.ingest.us.sentry.io/4512245830909952',
    integrations: [window.Sentry.browserTracingIntegration()],
    tracesSampleRate: 0.1,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: false, response: false },
      httpBodies: [],
      urlQueryParams: false,
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      graphQL: { document: false, variables: false },
      stackFrameVariables: false
    },
    beforeBreadcrumb: redactSentryBreadcrumb,
    beforeSendSpan: redactSentrySpan,
    beforeSend(event) {
      if (event.request) {
        event.request = { ...event.request };
        event.request.url = redactSentryUrl(event.request.url);
        event.request.query_string = redactSentryQuery(event.request.query_string);
      }
      if (typeof event.transaction === 'string') event.transaction = redactSentryOperation(event.transaction);
      if (Array.isArray(event.breadcrumbs)) event.breadcrumbs = event.breadcrumbs.map(redactSentryBreadcrumb);
      return event;
    }
  });
}
