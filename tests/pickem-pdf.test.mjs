import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMultiPagePdf } from '../modules/pickem-pdf.js';
import { emptyPickem, CJ7_GROUP_MATCHES } from '../modules/pickem-core.mjs';

test('buildMultiPagePdf constructs valid multi-page PDF-1.4 binary', async () => {
  const dummyJpeg = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0xFF, 0xD9]);
  const pages = [
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
    { width: 1240, height: 1754, jpegBuffer: dummyJpeg },
  ];

  const blob = buildMultiPagePdf(pages);
  assert.equal(blob.type, 'application/pdf');
  const buffer = Buffer.from(await blob.arrayBuffer());
  const text = buffer.toString('utf-8');

  assert.ok(text.startsWith('%PDF-1.4'));
  assert.ok(text.includes('/Count 6'));
  assert.ok(text.includes('/Type /Catalog'));
  assert.ok(text.includes('/Type /Pages'));
  assert.ok(text.includes('%%EOF'));
  assert.ok(text.includes('xref'));
  assert.ok(text.includes('trailer'));
  // Check that all 6 page objects exist: 3, 6, 9, 12, 15, 18
  for (let i = 0; i < 6; i++) {
    const pageId = 3 + (i * 3);
    assert.ok(text.includes(`${pageId} 0 obj\n<< /Type /Page`));
  }
});

function createMockCanvas() {
  const operations = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect: (...args) => operations.push(['fillRect', ...args]),
    fillText: (...args) => operations.push(['fillText', ...args]),
    strokeRect: (...args) => operations.push(['strokeRect', ...args]),
    beginPath: () => operations.push(['beginPath']),
    closePath: () => operations.push(['closePath']),
    moveTo: (...args) => operations.push(['moveTo', ...args]),
    lineTo: (...args) => operations.push(['lineTo', ...args]),
    arc: (...args) => operations.push(['arc', ...args]),
    arcTo: (...args) => operations.push(['arcTo', ...args]),
    fill: () => operations.push(['fill']),
    stroke: () => operations.push(['stroke']),
    save: () => operations.push(['save']),
    restore: () => operations.push(['restore']),
    clip: () => operations.push(['clip']),
    drawImage: (...args) => operations.push(['drawImage', ...args]),
    measureText: text => ({ width: text.length * 10 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  return {
    width: 0,
    height: 0,
    getContext: () => ctx,
    operations,
  };
}

test('renderGroupSummaryPage renders all 6 team rows and KPI blocks', async () => {
  const { renderGroupSummaryPage } = await import('../modules/pickem-pdf.js');
  const canvas = createMockCanvas();
  const picks = emptyPickem();
  // Set some picks: 2 wins, 1 draw, etc.
  picks.group['r1-1'] = 'imb4';
  picks.group['r1-2'] = 'draw';
  picks.group['r1-3'] = 'daftzera';

  renderGroupSummaryPage(canvas, picks, 'testuser', 6);
  assert.equal(canvas.width, 1240);
  assert.equal(canvas.height, 1754);
  assert.ok(canvas.operations.length > 50);

  const texts = canvas.operations.filter(op => op[0] === 'fillText').map(op => op[1]);
  assert.ok(!texts.some(t => /MEU PICK/i.test(String(t))));
  assert.ok(texts.some(t => String(t).includes('CLASSIFICAÇÃO PROJETADA')));
  assert.ok(texts.some(t => String(t).includes('@testuser')));
  assert.ok(texts.some(t => String(t).includes('COPA JUNGE 7 · PICK’EM OFICIAL')));
  assert.ok(!texts.some(t => /CJ League/i.test(String(t))));
  // Verify team names are rendered
  assert.ok(texts.some(t => String(t).includes('SEMXOCAH')));
  assert.ok(texts.some(t => String(t).includes('REFLUXO')));
  assert.ok(texts.some(t => String(t).includes('NATUS VINTCHERE')));
});

test('renderGroupRoundPage renders individual decision sessions for each round 1..5', async () => {
  const { renderGroupRoundPage } = await import('../modules/pickem-pdf.js');
  const picks = emptyPickem();
  for (const match of CJ7_GROUP_MATCHES) picks.group[match.id] = match.home;
  picks.group['r1-1'] = 'imb4';
  picks.group['r1-2'] = 'draw';
  picks.group['r1-3'] = 'daftzera';

  for (let r = 1; r <= 5; r++) {
    const canvas = createMockCanvas();
    renderGroupRoundPage(canvas, r, picks, 'testuser', 6);
    assert.equal(canvas.width, 1240);
    assert.equal(canvas.height, 1754);
    assert.ok(canvas.operations.length > 50);

    const texts = canvas.operations.filter(op => op[0] === 'fillText').map(op => op[1]);
    assert.ok(texts.some(t => String(t).includes(`RODADA 0${r}`)));
    assert.ok(texts.some(t => String(t).includes('CONFRONTO 01')));
    assert.ok(texts.some(t => String(t).includes('CONFRONTO 02')));
    assert.ok(texts.some(t => String(t).includes('CONFRONTO 03')));
    assert.ok(texts.some(t => String(t).includes('VITÓRIA POR 2–0 VALE 2 PONTOS')));
    assert.ok(texts.some(t => String(t).includes('+2 PONTOS NA TABELA')));
    assert.ok(!texts.some(t => String(t).includes('VALE 3 PONTOS') || String(t).includes('+3 PONTOS')));
    assert.ok(!texts.some(t => /CJ League/i.test(String(t))));
  }
});

test('renderPlayoffsPdfPage renders canonical bracket tree, final, champion and sponsors in clean aspect ratio', async () => {
  const { renderPlayoffsPdfPage } = await import('../modules/pickem-pdf.js');
  const canvas = createMockCanvas();
  const picks = emptyPickem();
  picks.playoffs.semifinal1 = 'jubalecsttv';
  picks.playoffs.semifinal2 = 'iagolas';
  picks.playoffs.champion = 'jubalecsttv';

  const seeds = ['jubalecsttv', 'iagolas', 'imb4', 'daftzera'];
  renderPlayoffsPdfPage(canvas, picks, seeds, 'testuser', 1);

  assert.equal(canvas.width, 1920);
  assert.equal(canvas.height, 780);
  const texts = canvas.operations.filter(op => op[0] === 'fillText').map(op => op[1]);
  assert.ok(texts.some(t => String(t).includes('COPA JUNGE 7')));
  assert.ok(texts.some(t => String(t).includes('SEMIFINAIS (MD3)')));
  assert.ok(texts.some(t => String(t).includes('GRANDE FINAL (MD3)')));
  assert.ok(texts.some(t => String(t).includes('CAMPEÃO DA CJ7')));
  assert.ok(texts.some(t => String(t).includes('GRANDE CAMPEÃO')));
  assert.ok(texts.some(t => String(t).includes('PATROCINADORES OFICIAIS')));
  assert.ok(texts.some(t => String(t).includes('NATUS VINTCHERE')));
  assert.ok(!texts.some(t => /CJ League/i.test(String(t))));
});

