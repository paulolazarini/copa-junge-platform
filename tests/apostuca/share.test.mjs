import test from 'node:test';import assert from 'node:assert/strict';
import {proposalUrl,proposalShareText,publicShareTerm,whatsappDraftUrl} from '../../modules/apostuca-share.mjs';
const id='30000000-0000-4000-8000-000000000001',deadline='2099-01-01T12:00:00Z';
const term={id:'original',kind:'free',statement:'Equipe Alfa vence a final',criterion:'Conferir o placar público',closes_at:deadline,contract_version:'pastries-fixed-quantities-v5',taker_due:'2',creator_due:'6'};
const base={id,kind:'free',state:'open',creator:{username:'alfa',public_id:'demo-a'},taker:null,match:{title:'Alfa × Beta',closes_at:deadline},original_term_id:'original',agreed_term_id:null,terms:[term,{...term,id:'private',statement:'SEGREDO PRIVADO',creator_due:'999'}]};
test('share selects only original or agreed public terms, never private latest version',()=>{
 assert.equal(publicShareTerm(base),term);const text=proposalShareText(base);assert.ok(text.includes('@alfa, 2 Pastucas'));assert.ok(text.includes('Quem aceitar, 6 Pastucas'));assert.ok(!text.includes('SEGREDO'));assert.ok(!text.includes('999'));assert.throws(()=>proposalShareText({...base,terms:[base.terms[1]]}),/públicos/);
 const agreed={...term,id:'agreed',statement:'NOVO ACORDO PÚBLICO',taker_due:'3',creator_due:'9'};const p={...base,state:'accepted',agreed_term_id:'agreed',taker:{username:'beta'},terms:[...base.terms,agreed]};assert.ok(proposalShareText(p).includes('NOVO ACORDO PÚBLICO'));assert.ok(proposalShareText(p).includes('@beta, 9 Pastucas'));assert.ok(proposalShareText(p).includes('Sem novos aceites'));
});
test('both odds orientations preserve quantity-open semantics and exclusive status',()=>{
 for(const side of ['creator','taker']){const p={...base,invitation:{invitee:{username:'convidado'}},terms:[{...term,contract_version:'pastries-open-odds-v4',base:null,odds:'1.5',multiplier_side:side,taker_due:null,creator_due:null}]},text=proposalShareText(p);assert.ok(text.includes(`multiplicador para @${side==='creator'?'alfa':'convidado'}`));assert.ok(text.includes('Quantidade em aberto'));assert.ok(text.includes('Participação exclusiva de @convidado'));assert.ok(!text.includes('null Pastucas'));}
 for(const state of ['cancelled','expired'])assert.ok(proposalShareText({...base,state}).includes('Sem novos aceites'));assert.ok(proposalShareText({...base,invitation:{invitee:{username:'beta'},declined_at:deadline}}).includes('Convite recusado'));
});
test('canonical link has no private tab/session fields and WhatsApp has only encoded user-chosen text',()=>{
 const link=proposalUrl(id);assert.equal(link,`https://www.copajunge.games/apostuca?season=COPA_JUNGE_7&proposal=${id}`);assert.throws(()=>proposalUrl('javascript:bad'));
 const text='Alfa & Beta? #CJ\nMensagem editada '+link,url=new URL(whatsappDraftUrl(text));assert.equal(url.origin,'https://wa.me');assert.equal(url.searchParams.get('text'),text);assert.deepEqual([...url.searchParams.keys()],['text']);assert.throws(()=>whatsappDraftUrl(''));assert.throws(()=>whatsappDraftUrl('x'.repeat(4001)));
});

// PostgreSQL preserves scale in legacy/v4 numerics. Strip only zero decimals.
test('legacy and accepted odds share exact integers with retained numeric scale',()=>{
 const p={...base,state:'accepted',agreed_term_id:'original',taker:{username:'beta'},terms:[{...term,contract_version:'pastries-no-deposit-v3',taker_due:null,base:'2',creator_due:'3.000'}]};
 const text=proposalShareText(p);assert.ok(text.includes('@alfa, 2 Pastucas'));assert.ok(text.includes('@beta, 3 Pastucas'));assert.ok(text.includes('Estado: Termos acordados'));
 for(const bad of ['3.1','0.0','1000001.0'])assert.throws(()=>proposalShareText({...p,terms:[{...p.terms[0],creator_due:bad}]}),/Quantidades/);
});
