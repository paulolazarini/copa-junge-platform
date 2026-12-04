import test from 'node:test';
import assert from 'node:assert/strict';
import {cardModel,buildPayload,filterProposals,negotiationTaker,duesModel,listTitle,APOSTUCA_FIXED_VERSION,APOSTUCA_OPEN_VERSION} from '../src/lib/apostuca/model.mjs';

const now=Date.parse('2026-10-20T12:00:00Z');
const future='2026-10-25T12:00:00Z';
const fixed={id:'t1',contract_version:APOSTUCA_FIXED_VERSION,kind:'match',creator_outcome:'A vence',taker_outcome:'B vence',taker_due:'3',creator_due:'5',closes_at:future};
const openOdds={id:'t1',contract_version:APOSTUCA_OPEN_VERSION,kind:'match',creator_outcome:'A vence',taker_outcome:'B vence',odds:'2',multiplier_side:'creator',base:null,closes_at:future};
const prop=(over={})=>({id:'p1',state:'open',kind:'match',original_term_id:'t1',terms:[fixed],creator:{username:'ana'},match:{title:'A x B',closes_at:future},events:[],...over});

test('ações de cartão seguem o legado (criador, visitante, odds abertas, convite)',()=>{
  assert.deepEqual(cardModel(prop({is_creator:true}),{now,result:null}).actions.map(a=>a.label),['Cancelar proposta']);
  assert.deepEqual(cardModel(prop(),{now,result:null}).actions.map(a=>a.action),['accept','counter']);
  assert.deepEqual(cardModel(prop({terms:[openOdds]}),{now,result:null}).actions.map(a=>[a.action,a.offerMode]),[['offer','proposal'],['offer','counter']]);
  assert.deepEqual(cardModel(prop({is_invitee:true,invitation:{invitee:{username:'bia'}}}),{now,result:null}).actions.map(a=>a.action),['accept','counter','decline_invite']);
  assert.deepEqual(cardModel(prop({invitation:{invitee:{username:'bia'}}}),{now,result:null}).actions,[]);
  assert.equal(cardModel(prop({match:{title:'x',closes_at:'2026-10-01T00:00:00Z'}}),{now,result:null}).statusLabel,'Prazo encerrado');
  assert.deepEqual(cardModel(prop({state:'accepted',is_taker:true,taker:{username:'c'}}),{now,result:null}).actions.map(a=>a.label),['Cancelar acordo']);
  assert.equal(cardModel(prop({state:'accepted',taker:{username:'c'}}),{now,result:{status:'final',outcome:'draw'}}).statusLabel,'Empate · sem vencedor');
});

test('dues e taker labels',()=>{
  const d=duesModel(fixed,'@ana','Quem aceitar');
  assert.deepEqual(d.rows.map(r=>r.amount),['3 pastucas','5 pastucas']);
  assert.equal(duesModel(openOdds,'@ana','x').rows[0].amount,'Quantidade ofertada × 2');
  assert.equal(negotiationTaker(prop({is_creator:true}),fixed,null),'Quem aceitar');
  assert.equal(negotiationTaker(prop(),fixed,{email:'zeca@x.com'}),'Você (@zeca)');
});

test('payloads de apostuca_command idênticos ao legado',()=>{
  assert.deepEqual(buildPayload(null,{kind:'match',pricing_mode:'fixed',taker_quantity:'3',creator_quantity:'5',creator_outcome:'A vence',taker_outcome:'B vence',match_id:'m1'},{action:'create',invitee:{id:'u9'}},now),
    {taker_quantity:'3',creator_quantity:'5',contract_version:APOSTUCA_FIXED_VERSION,creator_outcome:'A vence',taker_outcome:'B vence',invitee_id:'u9',kind:'match',match_id:'m1',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true});
  assert.deepEqual(buildPayload(prop({terms:[openOdds]}),{base:'10'},{action:'offer',t:openOdds,offerMode:'proposal'},now),{proposal_id:'p1',base:'10',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true});
  assert.deepEqual(buildPayload(prop(),{reason:'  mudei  '},{action:'cancel',t:fixed},now),{proposal_id:'p1',reason:'mudei',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true});
  assert.deepEqual(buildPayload(prop(),{},{action:'accept',t:fixed},now),{proposal_id:'p1',term_id:'t1',fictional_rules_version:'fictional-points-v1',fictional_rules_confirmed:true});
  assert.throws(()=>buildPayload(null,{kind:'match',pricing_mode:'fixed',taker_quantity:'3',creator_quantity:'5',creator_outcome:'A',taker_outcome:'A'},{action:'create'},now),/distintos/);
});

test('filtro por área',()=>{
  const ps=[prop(),prop({id:'p2',state:'accepted',mine:true}),prop({id:'p3',state:'cancelled'})];
  const r=()=>null;
  assert.deepEqual(filterProposals(ps,'open',{now,resultFor:r}).map(p=>p.id),['p1']);
  assert.deepEqual(filterProposals(ps,'accepted',{now,resultFor:r}).map(p=>p.id),['p2']);
  assert.deepEqual(filterProposals(ps,'cancelled',{now,resultFor:r}).map(p=>p.id),['p3']);
  assert.deepEqual(filterProposals(ps,'mine',{now,resultFor:r}).map(p=>p.id),['p2']);
  assert.equal(listTitle('open'),'À espera de um desafiante');
});
