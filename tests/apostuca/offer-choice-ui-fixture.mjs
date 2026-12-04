// UI-only loopback fixture: static synthetic state + captured requests. No database
// or simulated backend transitions. Transactional behavior is covered separately.
import http from 'node:http';
import {writeFileSync,rmSync} from 'node:fs';
const port=4358,config=new URL('../../apostuca/config.local.json',import.meta.url),commands=[],lookups=[];
const avatarTest=process.env.APOSTUCA_AVATAR_TEST==='1',shareTest=process.env.APOSTUCA_SHARE_TEST==='1',lookupTest=process.env.APOSTUCA_PUBLIC_LOOKUP_TEST==='1';
const avatarItems=[['teste_foto','https://avatars.steamstatic.com/fef49e7fa7e1997310d705b2a6158ff8dc1cdfeb_medium.jpg'],['sem_foto',null],['url_invalida','javascript:alert(1)'],['foto_quebrada','https://avatars.steamstatic.com/synthetic-broken.png']].map(([username,avatar],i)=>({id:`10000000-0000-4000-8000-00000000000${i+2}`,username,avatar,email:'must-not-render@example.invalid'}));
const user=i=>({username:i===1?'teste_alfa':'teste_beta',avatar:null});
const closes=new Date(Date.now()+3600000).toISOString(),created=new Date(Date.now()-60000).toISOString();
const ids=['30000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000003'];
const terms=ids.map((id,i)=>({id:id.replace('30000000','40000000'),kind:'free',contract_version:i===2?'pastries-fixed-quantities-v5':'pastries-open-odds-v4',pricing_mode:i===2?'fixed':'odds',statement:'Equipe Alfa vence o confronto sintético entre amigos',criterion:'Conferir somente a fonte sintética; inconclusivo não define vencedor.',closes_at:closes,context_note:'QA de interface',author:user(1),creator_authored:true,parent_term_id:null,recipient:null,base:null,odds:i===2?null:'1.5',multiplier_side:i===2?null:i===1?'creator':'taker',taker_due:i===2?'2':null,creator_due:i===2?'6':null,decision:null}));
const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:4357');res.setHeader('Access-Control-Allow-Headers','Content-Type,apikey,Authorization');res.setHeader('Access-Control-Allow-Methods','POST,GET,OPTIONS');res.setHeader('Content-Type','application/json');
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}let body='';for await(const chunk of req)body+=chunk;
 const isCreator=req.headers.authorization==='Bearer synthetic-1';
 if(avatarTest&&req.url==='/rest/v1/rpc/apostuca_invite_users'){res.end(JSON.stringify({items:avatarItems}));return;}
 if(req.url==='/test/lookups'){res.end(JSON.stringify(lookups));return;}
 if(req.url==='/rest/v1/rpc/apostuca_public_proposal'){const {p_id}=JSON.parse(body);lookups.push({p_id});const historical='abcdefab-0000-4000-8000-000000000009',term={...terms[2],id:'40000000-0000-4000-8000-000000000009',closes_at:new Date(Date.now()-86400000).toISOString()};res.end(JSON.stringify({enabled:true,server_now:new Date().toISOString(),proposal:lookupTest&&p_id===historical?{id:historical,kind:'free',match:{closes_at:term.closes_at,starts_at:null},state:'expired',creator:user(1),taker:null,invitation:{invitee:user(2),declined_at:null},is_creator:false,is_taker:false,is_invitee:false,mine:false,public_only:true,original_term_id:term.id,agreed_term_id:null,created_at:'1999-12-01T12:00:00Z',terms:[term],events:[]}:null}));return;}
 if(req.url==='/test/commands'){res.end(JSON.stringify(commands));return;}
 if(req.url==='/rest/v1/rpc/apostuca_command'){commands.push(JSON.parse(body));res.end(JSON.stringify({synthetic_ui_capture:true}));return;}
 const archivedTerm={...terms[2],id:'40000000-0000-4000-8000-000000000008',closes_at:'2000-01-01T12:00:00Z'};
 const ownedArchived={id:'abcdefab-0000-4000-8000-000000000008',kind:'free',match:{closes_at:archivedTerm.closes_at,starts_at:null},state:'expired',creator:user(1),taker:null,is_creator:true,is_taker:false,mine:true,original_term_id:archivedTerm.id,agreed_term_id:null,created_at:'1999-12-01T12:00:00Z',terms:[archivedTerm],events:[]};
 if(req.url==='/rest/v1/rpc/apostuca_state'){res.end(JSON.stringify({enabled:true,...(avatarTest?{features:{exclusive_invites:true}}:{}),server_now:new Date().toISOString(),matches:[],proposals:ids.map((id,i)=>({id,kind:'free',match:{closes_at:closes,starts_at:null},state:'open',creator:user(1),taker:null,...(shareTest&&i===2?{invitation:{invitee:user(2),declined_at:null},is_invitee:false}:{}),is_creator:isCreator,is_taker:false,mine:isCreator,original_term_id:terms[i].id,agreed_term_id:null,created_at:created,accepted_at:null,terms:[{...terms[i],is_author:isCreator,is_recipient:false}],events:[]})).concat(lookupTest&&isCreator?[ownedArchived]:[])}));return;}
 res.end(JSON.stringify({unread_count:0,items:[]}));
});
writeFileSync(config,JSON.stringify({url:`http://127.0.0.1:${port}`,publishableKey:'synthetic-public-local'}));server.listen(port,'127.0.0.1',()=>console.log('Synthetic UI capture only on loopback; no PostgreSQL or production access.'));
function close(){server.close();rmSync(config,{force:true});process.exit(0);}process.on('SIGINT',close);process.on('SIGTERM',close);
