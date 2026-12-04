const text = bytes => new TextDecoder('utf-8', {fatal: true}).decode(bytes);
const ascii = bytes => String.fromCharCode(...bytes);
const starts = (bytes, signature) => signature.every((value, index) => bytes[index] === value);
const u32be = (bytes, offset) => bytes[offset] * 0x1000000 + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3];
const u32le = (bytes, offset) => bytes[offset] + (bytes[offset + 1] << 8) + (bytes[offset + 2] << 16) + bytes[offset + 3] * 0x1000000;

// shortcut: container checks reject truncation but do not decode media or scan malware; upgrade only if that threat model is required.

function validPng(bytes) {
  if (bytes.length < 45 || u32be(bytes, 8) !== 13 || ascii(bytes.slice(12, 16)) !== 'IHDR'
    || !u32be(bytes, 16) || !u32be(bytes, 20)) return false;
  let offset = 8;
  let imageData = false;
  for (let chunks = 0; chunks < 10000 && offset + 12 <= bytes.length; chunks++) {
    const size = u32be(bytes, offset);
    const end = offset + 12 + size;
    if (end > bytes.length) return false;
    const type = ascii(bytes.slice(offset + 4, offset + 8));
    if (type === 'IDAT' && size) imageData = true;
    if (type === 'IEND') return size === 0 && imageData && end === bytes.length;
    offset = end;
  }
  return false;
}

function validBmp(bytes) {
  if (bytes.length < 54 || u32le(bytes, 14) < 40) return false;
  const fileSize = u32le(bytes, 2), pixelOffset = u32le(bytes, 10);
  return fileSize >= 54 && fileSize <= bytes.length && pixelOffset >= 54 && pixelOffset < fileSize
    && u32le(bytes, 18) > 0 && u32le(bytes, 22) > 0;
}

function validPdf(bytes) {
  return bytes.length >= 16 && starts(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])
    && ascii(bytes.slice(Math.max(0, bytes.length - 1024))).includes('%%EOF');
}

function validMp4(bytes) {
  if (bytes.length < 24 || ascii(bytes.slice(4, 8)) !== 'ftyp') return false;
  const ftypSize = u32be(bytes, 0);
  if (ftypSize < 16 || ftypSize > bytes.length) return false;
  let hasPayloadBox = false;
  for (let offset = ftypSize; offset + 8 <= bytes.length;) {
    const size = u32be(bytes, offset);
    if (size < 8 || offset + size > bytes.length) return false;
    const type = ascii(bytes.slice(offset + 4, offset + 8));
    if ((type === 'mdat' || type === 'moov') && size > 8) hasPayloadBox = true;
    offset += size;
  }
  return hasPayloadBox;
}

function ebmlVint(bytes, offset, id = false) {
  if (offset >= bytes.length || !bytes[offset]) return null;
  const first = bytes[offset];
  let marker = 0x80, length = 1;
  while (length <= (id ? 4 : 8) && !(first & marker)) { marker >>= 1; length++; }
  if (length > (id ? 4 : 8) || offset + length > bytes.length) return null;
  const leading = id ? first : first & (marker - 1);
  let value = leading;
  for (let index = 1; index < length; index++) value = value * 256 + bytes[offset + index];
  const unknown = !id && leading === marker - 1
    && bytes.slice(offset + 1, offset + length).every(byte => byte === 0xff);
  return {length, value, unknown};
}

function ebmlElement(bytes, offset, limit) {
  const id = ebmlVint(bytes, offset, true);
  if (!id) return null;
  const size = ebmlVint(bytes, offset + id.length);
  if (!size) return null;
  const start = offset + id.length + size.length;
  const end = size.unknown ? limit : start + size.value;
  if (end > limit || end < start) return null;
  return {id: id.value, size: size.value, unknown: size.unknown, start, end};
}

function containsWebmBlock(bytes, cluster) {
  for (let offset = cluster.start, count = 0; offset < cluster.end && count < 10000; count++) {
    const child = ebmlElement(bytes, offset, cluster.end);
    if (!child || child.unknown || child.end <= offset) return false;
    if (child.id === 0xa3 && child.size >= 4) return true;
    if (child.id === 0xa0) {
      for (let blockOffset = child.start, blockCount = 0; blockOffset < child.end && blockCount < 10000; blockCount++) {
        const block = ebmlElement(bytes, blockOffset, child.end);
        if (!block || block.unknown || block.end <= blockOffset) return false;
        if (block.id === 0xa1 && block.size >= 4) return true;
        blockOffset = block.end;
      }
    }
    offset = child.end;
  }
  return false;
}

function validWebm(bytes) {
  if (bytes.length > 10_000_000) return false;
  const header = ebmlElement(bytes, 0, Math.min(bytes.length, 4096));
  if (!header || header.id !== 0x1a45dfa3 || header.unknown) return false;
  let webmDocType = false;
  let offset = header.start, count = 0;
  for (; offset < header.end && count < 128; count++) {
    const child = ebmlElement(bytes, offset, header.end);
    if (!child || child.unknown || child.end <= offset) return false;
    if (child.id === 0x4282 && ascii(bytes.slice(child.start, child.end)) === 'webm') webmDocType = true;
    offset = child.end;
  }
  if (offset !== header.end || !webmDocType) return false;
  const segment = ebmlElement(bytes, header.end, bytes.length);
  if (!segment || segment.id !== 0x18538067 || segment.start >= segment.end) return false;
  const scanEnd = Math.min(segment.end, segment.start + 10_000_000);
  for (let offset = segment.start, count = 0; offset < scanEnd && count < 10000; count++) {
    const child = ebmlElement(bytes, offset, scanEnd);
    if (!child || child.end <= offset) return false;
    if (child.id === 0x1f43b675 && child.size > 0 && containsWebmBlock(bytes, child)) return true;
    if (child.unknown) return false;
    offset = child.end;
  }
  return false;
}

function xmlMiscOnly(source) {
  let rest = source;
  while (rest) {
    const whitespace = rest.match(/^\s+/);
    if (whitespace) { rest = rest.slice(whitespace[0].length); continue; }
    if (rest.startsWith('<!--')) {
      const end = rest.indexOf('-->');
      if (end < 4 || rest.slice(4, end).includes('--')) return false;
      rest = rest.slice(end + 3);
      continue;
    }
    if (rest.startsWith('<?')) {
      const end = rest.indexOf('?>');
      if (end < 2) return false;
      rest = rest.slice(end + 2);
      continue;
    }
    return false;
  }
  return true;
}

function xmlMarkupEnd(source, start) {
  let quote = '';
  for (let index = start + 1; index < source.length; index++) {
    const char = source[index];
    if (quote) { if (char === quote) quote = ''; }
    else if (char === '"' || char === "'") quote = char;
    else if (char === '<') return -1;
    else if (char === '>') return index;
  }
  return -1;
}

function validSvg(source) {
  const leading = /^\uFEFF?\s*/.exec(source.slice(0, 4096));
  let start = leading[0].length;
  if (/^<\?xml(?=\s)/i.test(source.slice(start))) {
    const end = source.indexOf('?>', start + 5);
    if (end < 0 || end + 2 > 4096) return false;
    start = end + 2 + /^\s*/.exec(source.slice(end + 2, 4096))[0].length;
  }
  if (!/^<svg(?=[\s/>])/i.test(source.slice(start, 4096))) return false;
  const end = xmlMarkupEnd(source, start);
  if (end < 0 || end + 1 > 4096) return false;
  const openTag = source.slice(start, end + 1);
  const tail = source.slice(end + 1);
  if (/\/\s*>$/.test(openTag)) return xmlMiscOnly(tail);
  for (let cursor = 0; cursor < tail.length;) {
    const start = tail.indexOf('<', cursor);
    if (start < 0) return false;
    if (tail.startsWith('<!--', start)) {
      const end = tail.indexOf('-->', start + 4);
      if (end < 0 || tail.slice(start + 4, end).includes('--')) return false;
      cursor = end + 3;
      continue;
    }
    if (tail.startsWith('<![CDATA[', start)) {
      const end = tail.indexOf(']]>', start + 9);
      if (end < 0) return false;
      cursor = end + 3;
      continue;
    }
    if (tail.startsWith('<?', start)) {
      const end = tail.indexOf('?>', start + 2);
      if (end < 0) return false;
      cursor = end + 2;
      continue;
    }
    if (tail.startsWith('<!', start)) return false;
    const end = xmlMarkupEnd(tail, start);
    if (end < 0) return false;
    if (/^<\/svg\s*>$/i.test(tail.slice(start, end + 1))) return xmlMiscOnly(tail.slice(end + 1));
    cursor = end + 1;
  }
  return false;
}

export function detectSupportContent(bytes, declaredMime) {
  if (!(bytes instanceof Uint8Array) || !bytes.length) return false;
  let actual = '';
  if (starts(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) && validPng(bytes)) actual = 'image/png';
  else if (starts(bytes, [0xff, 0xd8, 0xff]) && bytes.length >= 16 && starts(bytes.slice(-2), [0xff, 0xd9])
    && bytes.some((byte, index) => byte === 0xff && bytes[index + 1] === 0xda)) actual = 'image/jpeg';
  else if (starts(bytes, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61
    && bytes.length >= 14 && bytes[6] + bytes[7] > 0 && bytes[8] + bytes[9] > 0 && bytes.at(-1) === 0x3b) actual = 'image/gif';
  else if (starts(bytes, [0x42, 0x4d]) && validBmp(bytes)) actual = 'image/bmp';
  else if (starts(bytes, [0, 0, 1, 0]) && bytes.length >= 22 && (bytes[4] + bytes[5] * 256) > 0
    && u32le(bytes, 14) > 0 && u32le(bytes, 18) >= 22 && u32le(bytes, 18) + u32le(bytes, 14) <= bytes.length) actual = 'image/x-icon';
  else if ((starts(bytes, [0x49, 0x49, 0x2a, 0]) || starts(bytes, [0x4d, 0x4d, 0, 0x2a])) && bytes.length >= 14
    && ((bytes[0] === 0x49 && u32le(bytes, 4) >= 8 && u32le(bytes, 4) + 2 <= bytes.length)
      || (bytes[0] === 0x4d && u32be(bytes, 4) >= 8 && u32be(bytes, 4) + 2 <= bytes.length))) actual = 'image/tiff';
  else if (bytes.length >= 20 && ascii(bytes.slice(0, 4)) === 'RIFF' && ascii(bytes.slice(8, 12)) === 'WEBP'
    && u32le(bytes, 4) + 8 <= bytes.length && u32le(bytes, 16) > 0 && u32le(bytes, 16) + 20 <= u32le(bytes, 4) + 8) actual = 'image/webp';
  else if (bytes.length >= 24 && ascii(bytes.slice(4, 8)) === 'ftyp') {
    const brands = [ascii(bytes.slice(8, 12))];
    for (let offset = 16; offset + 4 <= Math.min(bytes.length, 64); offset += 4) brands.push(ascii(bytes.slice(offset, offset + 4)));
    if (validMp4(bytes)) {
      if (brands.some(brand => ['avif', 'avis'].includes(brand))) actual = 'image/avif';
      else if (brands.some(brand => ['heic', 'heix', 'hevc', 'hevx'].includes(brand))) actual = 'image/heic';
      else if (brands.some(brand => ['mif1', 'msf1'].includes(brand))) actual = 'image/heif';
      else if (brands.includes('qt  ')) actual = 'video/quicktime';
      else if (brands.some(brand => ['isom', 'iso2', 'iso3', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'dash', 'M4V '].includes(brand))) actual = 'video/mp4';
    }
  }
  if (!actual && starts(bytes, [0x1a, 0x45, 0xdf, 0xa3]) && validWebm(bytes)) actual = 'video/webm';
  if (!actual && declaredMime === 'application/pdf' && validPdf(bytes)) actual = 'application/pdf';
  if (!actual && declaredMime === 'text/plain') {
    try { if (!bytes.includes(0)) { text(bytes); actual = 'text/plain'; } } catch {}
  }
  if (!actual && declaredMime === 'image/svg+xml') {
    try {
      const source = text(bytes);
      if (validSvg(source)) actual = 'image/svg+xml';
    } catch {}
  }
  return actual === declaredMime;
}
