// Browser QA only: before any route modules, force the canonical client to this loopback fixture.
if(['127.0.0.1','localhost','[::1]'].includes(location.hostname))globalThis.CJ7SupabaseConfig={url:'http://127.0.0.1:4518',publishableKey:'synthetic-public-local'};
