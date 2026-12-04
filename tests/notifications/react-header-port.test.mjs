// Porta React do sino (src/components/portal/PortalNotifications.tsx): paridade estática com o legado.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const src=readFileSync(new URL('../../src/components/portal/PortalNotifications.tsx',import.meta.url),'utf8');
const header=readFileSync(new URL('../../src/components/portal/PortalHeader.tsx',import.meta.url),'utf8');
const legacy=readFileSync(new URL('../../modules/apostuca-notifications.mjs',import.meta.url),'utf8');
test('usa o mesmo cliente RPC, poller e modelo de apresentação do legado',()=>{
 assert.match(src,/services\/portal-notifications\.js/);assert.match(src,/apostuca-notification-poller\.mjs/);assert.match(src,/portal-notification-model\.mjs/);
 assert.match(src,/notificationRead\(key, read\)/);assert.match(src,/\.notifications\(last\.created_at, itemKey\(last\)\)/);
});
test('header monta o sino antes do chip da conta e deslogado pede login',()=>{
 assert.ok(header.indexOf('<PortalNotifications')>0&&header.indexOf('<PortalNotifications')<header.indexOf('<PortalAccountChip\n'));
 assert.match(header,/cj7:auth-request/);assert.match(src,/if \(!signedIn \|\| !identity\(\)\) \{ onLoginRequest\(\); return; \}/);
});
test('todos os tipos do legado têm ícone Icons8 Fluency local',()=>{
 const kinds=[...legacy.matchAll(/(\w+):'[\w-]+'/g)].map(m=>m[1]).filter(k=>!['context','icon'].includes(k));
 assert.ok(kinds.includes('result_adjudicated'));
 for(const k of kinds)assert.match(src,new RegExp(`${k}: '`),k);
 for(const name of new Set([...src.matchAll(/(?:icon: |name=")'?([\w-]+)/g)].map(m=>m[1]).concat([...src.matchAll(/: '([\w-]+)'(?=[,\s}])/g)].map(m=>m[1]))))
  if(/^[a-z-]+$/.test(name)&&!['open','read','loading','ready','error','Apostuca'].includes(name)&&existsSync(new URL(`../../assets/icons8/${name}.png`,import.meta.url))===false&&['bell','clipboard','goal','conference','chat','checked-checkbox','time-machine','trophy','sword','shield'].includes(name))assert.fail(`ícone ausente: ${name}`);
 for(const n of ['bell','clipboard','goal','conference','chat','checked-checkbox','time-machine','trophy','sword','shield'])assert.ok(existsSync(new URL(`../../assets/icons8/${n}.png`,import.meta.url)),n);
});
