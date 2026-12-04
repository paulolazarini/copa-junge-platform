import assert from 'node:assert/strict';
import test from 'node:test';
import nextConfig from '../next.config.ts';

const expected = new Map([
  ['/rifas/:path*', '/rifas'],
  ['/fantasy/:path*', '/fantasy'],
  ['/times/:path*', '/times'],
  ['/scout/:path*', '/scout'],
  ['/player/:path*', '/player'],
  ['/suporte/:path*', '/suporte'],
  ['/conta/:path*', '/conta'],
  ['/ranking-oficial/:path*', '/ranking-oficial'],
  ['/wrapped/:path*', '/wrapped'],
  ['/admin/:path*', '/admin'],
  ['/historico/:path*', '/historico'],
  ['/match/:path*', '/match'],
  ['/v/:path*', '/v'],
  ['/confronto', '/times'],
  ['/confronto/:path*', '/times'],
  ['/enquete', '/v'],
  ['/enquete/:path*', '/v'],
  ['/polls', '/v'],
  ['/polls/:path*', '/v'],
]);

test('Next local resolve todos os aliases frontend públicos sem capturar APIs', async () => {
  assert.equal(typeof nextConfig.rewrites, 'function');
  const rewrites = await nextConfig.rewrites();
  assert.deepEqual(new Map(rewrites.map(({ source, destination }) => [source, destination])), expected);
  assert.equal(rewrites.some(({ source }) => source.startsWith('/api/')), false);
});
