import assert from 'node:assert/strict';
import { CARD_SIZE, shareModel, shareText, drawShareCard, canvasJpegToPdf } from '../modules/fantasy-share.js';
const players = Array.from({length:5},(_,i) => ({player_key:`test-${i}`,nickname:`Teste ${i}`,real_team:'Time fictício',price:12,is_captain:i===0}));
const state = {current_round:{number:1,status:'ABERTA',deadline:'2026-10-18T21:30:00Z'},team:{username:'ensaio',balance:40,roster_value:60},roster:players,players};
assert.deepEqual(CARD_SIZE,{width:1080,height:1350});
const draft = shareModel(state,'2026-10-12T12:00:00Z');
assert.equal(draft.official,false); assert.match(shareText(draft),/Capitão 2x/); assert.match(shareText(draft),/Gerada em/);
assert.match(shareText(draft), /Pastola · CINCO AO MESMO TEMPO · EDIÇÃO CJ7/);
assert.doesNotMatch(shareText(draft), /CJ League/i);
assert.throws(() => shareModel({...state,roster:players.slice(1)}), /cinco/);
assert.throws(() => shareModel({...state,current_round:{...state.current_round,status:'FECHADA'}}), /cinco/);
assert.throws(() => shareModel({...state,server_now:'2026-10-18T21:30:00Z'}), /cinco/);
const official = shareModel({...state,current_round:{...state.current_round,status:'FECHADA'},snapshot:{players,balance:25,roster_value:75},roster:[],players:[]});
assert.equal(official.rosterValue,75); assert.equal(official.players.length,5); assert.equal(official.official,true);
assert.doesNotMatch(shareText(official),/Gerada em/);
globalThis.document={fonts:{ready:Promise.resolve()}};
globalThis.Image=class { set src(_) { this.naturalWidth=150; this.naturalHeight=200; this.onload?.(); } };
const filledTexts = [];
const imageDraws=[];
const canvas={getContext:() => ({fillRect(){},fillText(text){ filledTexts.push(text); },drawImage(...args){imageDraws.push(args);}}),setAttribute(){},toBlob:callback => callback(new Blob(['test-only'],{type:'image/png'}))};
const blob=await drawShareCard(canvas,official);
assert.equal(canvas.width,1080); assert.equal(canvas.height,1350); assert.equal(blob.type,'image/png');
assert.ok(filledTexts.includes('Pastola'));
assert.ok(filledTexts.includes('CINCO AO MESMO TEMPO'));
assert.ok(filledTexts.includes('EDIÇÃO CJ7'));
assert.ok(!filledTexts.some(t => /CJ League/i.test(t)));
const portraitDraws=imageDraws.filter(args=>args.length===9);
assert.equal(portraitDraws.length,5);
for (const call of portraitDraws) assert.deepEqual(call.slice(1,5),[0,11,150,150]);
const pdfBytes = canvasJpegToPdf('aGVsbG8=');
const pdfStr = new TextDecoder().decode(pdfBytes);
assert.ok(pdfStr.includes('Copa Junge'));
assert.ok(!/CJ League/i.test(pdfStr));

// Test downloadCard and downloadPdf filename formatting
const origURL = globalThis.URL;
const downloads = [];
const createdUrls = [];
globalThis.URL = {
  createObjectURL: () => { createdUrls.push(true); return 'blob:test'; },
  revokeObjectURL: () => {}
};
globalThis.document = {
  body: { append: () => {} },
  createElement: (tag) => {
    if (tag === 'a') {
      const anchor = {
        click: () => { downloads.push(anchor.download); },
        remove: () => {}
      };
      return anchor;
    }
    return {};
  }
};
const { downloadCard, downloadPdf } = await import('../modules/fantasy-share.js');
await downloadCard(blob, draft);
downloadPdf(blob, draft);
assert.equal(downloads[0], 'pastola-cj7-rodada-1-ensaio.png');
assert.equal(downloads[1], 'pastola-cj7-rodada-1-ensaio.pdf');
await downloadCard(blob, 3, 'Meu Time!');
downloadPdf(blob, 3, 'Meu Time!');
assert.equal(downloads[2], 'pastola-cj7-rodada-3-meu-time.png');
assert.equal(downloads[3], 'pastola-cj7-rodada-3-meu-time.pdf');

// Test CJ7 real athlete photos in shareModel
import CJ7PlayerPhotos from '../modules/cj7-player-photos.js';
globalThis.CJ7PlayerPhotos = CJ7PlayerPhotos;
const realPlayers = [
  { player_key: 'rhandreco', nickname: 'rhandreco', real_team: 'NATUS VINTCHERE', price: 10, is_captain: true },
  { player_key: 'jungee-', nickname: 'jungee-', real_team: 'SEMXOCAH', price: 10 },
  { player_key: 'cissuu', nickname: 'cissuu', real_team: 'GNUS GLADIATORS', price: 10 },
  { player_key: 'leo1800', nickname: 'leo1800', real_team: 'LUMINOIA', price: 10 },
  { player_key: '_hotz', nickname: '_hotz', real_team: 'PINA', price: 10 }
];
const realState = { current_round: { number: 1, status: 'ABERTA', deadline: '2026-10-18T21:30:00Z' }, team: { username: 'ensaio', balance: 40, roster_value: 60 }, roster: realPlayers, players: realPlayers };
const realModel = shareModel(realState);
assert.ok(realModel.players[0].avatar.includes('/assets/players/cj7-user-photos/'));
assert.ok(realModel.players[1].avatar.includes('/assets/players/cj7-user-photos/'));
assert.ok(realModel.players[2].avatar.includes('/assets/players/cj7-user-photos/'));
assert.ok(realModel.players[3].avatar.includes('/assets/players/cj7-user-photos/'));
assert.ok(realModel.players[4].avatar.includes('/assets/players/cj7-user-photos/'));

delete globalThis.document; delete globalThis.Image; globalThis.URL = origURL; delete globalThis.CJ7PlayerPhotos;
console.log('PASS: card exige escalação válida; após lock usa snapshot, formato e texto completos sem menções a CJ League.');
