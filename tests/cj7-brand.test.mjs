import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const hub=require('../modules/cj7-hub.js');
test('official CJ7 logo and trophy are restricted to the explicit edition',()=>{
 const node={innerHTML:'',querySelector:()=>({addEventListener(){},setAttribute(){}}),querySelectorAll:()=>[]};
 hub.renderInto(node,'COPA_JUNGE_7',{type:'tournament',status:'upcoming'});
 assert.match(node.innerHTML,/\/assets\/brand\/cj7\/logo-dark.png/);
 assert.match(node.innerHTML,/Troféu oficial da Copa Junge 7/);
 assert.match(node.innerHTML,/O troféu em disputa/);
 hub.renderInto(node,'COPA_JUNGE_6',{type:'tournament',status:'finished'});
 assert.doesNotMatch(node.innerHTML,/\/assets\/brand\/cj7\//);
});
