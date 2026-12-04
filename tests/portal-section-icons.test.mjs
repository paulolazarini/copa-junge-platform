import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {PORTAL_SECTION_ICONS} from '../modules/portal-header.js';
test('community, teams, Pickems, Pastola, Apostuca, Rifas and Stats have different semantic icons',()=>{
 assert.equal(new Set(Object.values(PORTAL_SECTION_ICONS)).size,7);
 assert.deepEqual(PORTAL_SECTION_ICONS,{community:'messages-square',times:'shield',pickem:'target',stats:'chart-column',pastola:'/assets/icons/pastola-cartola.png',apostuca:'/assets/icons/pastuca-vs-pastuca.png',rifas:'ticket'});
 const sprite=readFileSync('assets/icons/lucide.svg','utf8');
 for(const name of Object.values(PORTAL_SECTION_ICONS).filter(x=>!x.startsWith('/')&&x!=='ticket'))assert.ok(sprite.includes(`id="cj-icon-${name}"`));
 assert.ok(existsSync('assets/pastuca.png'));
 for(const f of ['pastola-cartola.png','pastola-cartola@2x.png','pastola-cartola@3x.png','pastuca-vs-pastuca.png','pastuca-vs-pastuca@2x.png','pastuca-vs-pastuca@3x.png'])assert.ok(existsSync(`assets/icons/${f}`));
 assert.ok(existsSync('assets/icons/icons8/ticket.png'));
});
