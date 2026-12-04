import test from 'node:test';
import assert from 'node:assert/strict';
import {notificationPresentation} from '../../modules/portal-notification-model.mjs';
const id='10000000-0000-4000-8000-000000000001';
test('result notices are visible with trusted proposal links for local and global inboxes',()=>{
 for(const kind of ['result_proposed','result_disputed','result_confirmed','result_adjudicated'])for(const global of [false,true]){
  const item={id,kind,proposal_id:id,created_at:'2026-10-19T12:00:00Z',url:'https://evil.invalid',...(global?{source:'apostuca',key:`apostuca:${id}`}:{})};
  const shown=notificationPresentation(item);assert.ok(shown?.label);assert.match(shown.label,/resultado/i);
  assert.equal(shown.href,`/apostuca?area=mine&season=COPA_JUNGE_7&proposal=${id}`);
  assert.equal(shown.key,global?`apostuca:${id}`:id);
  assert.equal(notificationPresentation({...item,proposal_id:'<script>'}),null);
 }
});
