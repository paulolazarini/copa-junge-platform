import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import zlib from 'node:zlib';

test('assets/pastuca.png exists and has transparent alpha background', () => {
  assert.ok(existsSync('assets/pastuca.png'), 'assets/pastuca.png must exist');
  const buf = readFileSync('assets/pastuca.png');
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'Must be valid PNG');

  // Parse IHDR
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.ok(width > 0 && width <= 400, `Expected cropped width, got ${width}`);
  assert.ok(height > 0 && height <= 300, `Expected cropped height, got ${height}`);

  // Extract and decompress IDAT
  let pos = 8;
  const idatChunks = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    if (type === 'IDAT') {
      idatChunks.push(buf.subarray(pos + 8, pos + 8 + len));
    }
    pos += 12 + len;
  }
  const decompressed = zlib.inflateSync(Buffer.concat(idatChunks));
  const stride = 1 + width * 4;
  // Corner pixels must be transparent (alpha = 0)
  const topLeftAlpha = decompressed[4]; // byte 4 is alpha of (0,0) with filter 0
  assert.equal(topLeftAlpha, 0, 'Top-left corner must be transparent');

  const topRightAlpha = decompressed[stride - 1];
  assert.equal(topRightAlpha, 0, 'Top-right corner must be transparent');
});

test('design-system.css explicitly resets background and mask for .portal-pastuca-icon', () => {
  const css = readFileSync('styles/design-system.css', 'utf8');
  assert.ok(css.includes('.portal-pastuca-icon'));
  assert.ok(css.includes('background-color:transparent !important'));
  assert.ok(css.includes('mask:none !important'));
});
