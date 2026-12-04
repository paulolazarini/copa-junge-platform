import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  SUPPORT_MAX_FILE_BYTES, SUPPORT_MAX_FILES, normalizeCreatePayload, normalizeDescription,
  normalizePageUrl, ticketReferenceFromId, validateFileDescriptor,
} from '../modules/support-validation.mjs';
import {detectSupportContent} from '../modules/support-content-detect.mjs';
import {createSupportTicketHandler} from '../supabase/functions/support-ticket/handler.mjs';
import {createSupportCleanupHandler} from '../supabase/functions/support-cleanup/index.mjs';
import {resolveSupportAdmin, supportAdminHeaders} from '../supabase/functions/_shared/support-admin.mjs';
import {supportRequest} from '../services/support.js';

test('support form and receipt respect root hidden state and error links have a text separator', () => {
  const css = readFileSync(new URL('../styles/support.css', import.meta.url), 'utf8');
  const page = readFileSync(new URL('../suporte/index.html', import.meta.url), 'utf8');
  const client = readFileSync(new URL('../modules/support.js', import.meta.url), 'utf8');
  assert.match(css, /\.support-form\[hidden\][^{]*\{\s*display:\s*none;/);
  assert.match(css, /\.support-success\[hidden\][^{]*\{\s*display:\s*none;/);
  assert.match(page, /id="support-success"[^>]*\shidden(?:\s|>)/);
  assert.match(client, /form\.hidden = true;\s*success\.hidden = false;/);
  assert.match(client, /success\.hidden = true;\s*form\.hidden = false;/);
  assert.match(client, /errorBox\.append\(document\.createTextNode\(' '\), link\)/);
  assert.match(client, /selectedFiles\.find\(item => item\.slotId === details\.slotId\)/);
  assert.match(client, /Math\.ceil\(details\.retryAfter\)/);
});

test('description limits count Unicode code points after trimming', () => {
  assert.equal(normalizeDescription('😀'.repeat(10)).ok, true);
  assert.equal(normalizeDescription('😀'.repeat(9)).code, 'description_too_short');
  assert.equal(normalizeDescription('😀'.repeat(5000)).ok, true);
  assert.equal(normalizeDescription('😀'.repeat(5001)).code, 'description_too_long');
});

test('manifest accepts zero to five files and rejects the sixth or over-limit size', () => {
  const files = Array.from({length: SUPPORT_MAX_FILES}, (_, index) => ({name: `img-${index}.png`, mime: 'image/png', size: SUPPORT_MAX_FILE_BYTES}));
  assert.equal(normalizeCreatePayload({description: 'Problema relatado', page_url: 'https://copajunge.games/suporte', files: []}).ok, true);
  assert.equal(normalizeCreatePayload({description: 'Problema relatado', page_url: 'https://copajunge.games/suporte', files}).ok, true);
  assert.equal(normalizeCreatePayload({description: 'Problema relatado', page_url: 'https://copajunge.games/suporte', files: [...files, files[0]]}).code, 'too_many_files');
  assert.equal(validateFileDescriptor({name: 'grande.png', mime: 'image/png', size: SUPPORT_MAX_FILE_BYTES + 1}).code, 'file_too_large');
});

test('email and page URL normalize safely', () => {
  assert.deepEqual(normalizeCreatePayload({description: 'Relato válido', contact_email: '  ', page_url: 'https://copajunge.games/suporte'}).ok, true);
  assert.equal(normalizeCreatePayload({description: 'Relato válido', contact_email: 'a@b.com\r\nCc:x', page_url: 'https://copajunge.games/suporte'}).code, 'invalid_contact_email');
  assert.equal(normalizePageUrl('https://copajunge.games/suporte?token=private').code, 'invalid_page_url');
  assert.equal(normalizePageUrl('javascript:alert(1)').ok, false);
});

test('content detector accepts matching signatures and rejects MIME disguises', () => {
  const validPng = new Uint8Array(readFileSync(new URL('../assets/awards/bagre-champion-trophy.png', import.meta.url)));
  const pngHeader = Uint8Array.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
  assert.equal(detectSupportContent(validPng, 'image/png'), true);
  assert.equal(detectSupportContent(pngHeader, 'image/png'), false);
  assert.equal(detectSupportContent(pngHeader, 'image/jpeg'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('%PDF-1.7'), 'application/pdf'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), 'image/svg+xml'), true);
  assert.equal(detectSupportContent(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" data-note=">"/>'), 'image/svg+xml'), true);
  assert.equal(detectSupportContent(new TextEncoder().encode('<!doctype html><html>'), 'image/svg+xml'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg">'), 'image/svg+xml'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><!-- </svg>'), 'image/svg+xml'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[</svg>'), 'image/svg+xml'), false);
  assert.equal(detectSupportContent(new TextEncoder().encode('texto válido'), 'text/plain'), true);
  const validWebm = new Uint8Array(readFileSync(new URL('./fixtures/support/valid.webm', import.meta.url)));
  const truncatedWebm = Uint8Array.from([0x1a,0x45,0xdf,0xa3,0x42,0x82,0x84,0x77,0x65,0x62,0x6d]);
  assert.equal(detectSupportContent(validWebm, 'video/webm'), true);
  assert.equal(detectSupportContent(truncatedWebm, 'video/webm'), false);
  assert.equal(detectSupportContent(Uint8Array.from([0x42,0x4d]), 'image/bmp'), false);
  assert.equal(detectSupportContent(Uint8Array.from([0,0,0,16,0x66,0x74,0x79,0x70,0x69,0x73,0x6f,0x6d,0,0,0,0,0,0,0,8,0x6d,0x64,0x61,0x74]), 'video/mp4'), false);
});

test('cumulative R2-R4 detector and Edge verify matrix preserves formats and SVG lexical cases', async () => {
  const encoder = new TextEncoder();
  const encode = value => encoder.encode(value);
  const fixture = name => new Uint8Array(readFileSync(new URL(`./fixtures/support/${name}`, import.meta.url)));
  const validWebm = fixture('valid.webm');
  const wrongDocType = validWebm.slice();
  const doctypeOffset = Buffer.from(wrongDocType).indexOf('webm');
  assert.ok(doctypeOffset > 0);
  wrongDocType[doctypeOffset] = 0x58;
  const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8"?>';
  const cases = [
    {bytes:Uint8Array.from([0x1a,0x45,0xdf,0xa3,0x42,0x82,0x84,0x77,0x65,0x62,0x6d]),mime:'video/webm',status:422},
    {bytes:validWebm,mime:'video/webm',status:200},
    {bytes:fixture('alternate-stream-vp8.webm'),mime:'video/webm',status:200},
    {bytes:wrongDocType,mime:'video/webm',status:422},
    {bytes:validWebm.slice(0,5),mime:'video/webm',status:422},
    {bytes:fixture('valid.png'),mime:'image/png',status:200},
    {bytes:fixture('valid.jpg'),mime:'image/jpeg',status:200},
    {bytes:fixture('valid.gif'),mime:'image/gif',status:200},
    {bytes:fixture('valid.bmp'),mime:'image/bmp',status:200},
    {bytes:fixture('valid.mp4'),mime:'video/mp4',status:200},
    {bytes:fixture('valid.mov'),mime:'video/quicktime',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg><!-- valid -->'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"/> <!-- safe --> <?target data?>'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg">'),mime:'image/svg+xml',status:422},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"/><html/>'),mime:'image/svg+xml',status:422},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><!-- </svg>'),mime:'image/svg+xml',status:422},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[</svg>'),mime:'image/svg+xml',status:422},
    {bytes:fixture('quoted-delimiter.svg'),mime:'image/svg+xml',status:200},
    {bytes:Uint8Array.from([0xff,0xfe,0x3c,0x73,0x76,0x67,0x2f,0x3e]),mime:'image/svg+xml',status:422},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><!-- </svg> --></svg>'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><![CDATA[</svg>]]></svg>'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg"><?target </svg>?></svg>'),mime:'image/svg+xml',status:200},
    {bytes:encode('<svg xmlns="http://www.w3.org/2000/svg" data-note=">/>'),mime:'image/svg+xml',status:422},
    {bytes:fixture('xml-declaration.svg'),mime:'image/svg+xml',status:200},
    {bytes:encode(`${xmlDeclaration}<svg xmlns="http://www.w3.org/2000/svg">`),mime:'image/svg+xml',status:422},
  ];
  for (const [index,scenario] of cases.entries()) {
    const id = '01234567-89ab-4def-8123-456789abcdef';
    const slotId = '11234567-89ab-4def-8123-456789abcdef';
    let marked = false;
    const handler = createSupportTicketHandler({
      env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-key',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
      fetch: async (url, init = {}) => {
        const parsed = new URL(url);
        if (parsed.pathname.endsWith('/support_get_submission')) return Response.json({ok:true,state:'open',id,user_id:null,slots:[{id:slotId,size:scenario.bytes.length,mime:scenario.mime,verified:false}]});
        if (parsed.pathname.includes('/object/info/')) return Response.json({size:scenario.bytes.length,content_type:scenario.mime,version:'fixture-version'});
        if (parsed.pathname.includes('/object/authenticated/')) return new Response(scenario.bytes,{headers:{'Content-Type':scenario.mime}});
        if (parsed.pathname.endsWith('/support_mark_attachment_verified')) { marked = true; return Response.json({ok:true}); }
        throw new Error(`unexpected ${parsed.pathname}`);
      },
    });
    const result = await handler(new Request('https://edge.test',{method:'POST',headers:{Origin:'https://www.copajunge.games',apikey:'public-key','X-Support-Token':'a'.repeat(43),'Content-Type':'application/json'},body:JSON.stringify({action:'verify',submission_id:id,slot_id:slotId})}));
    assert.equal(result.status,scenario.status,`case ${index}`);
    assert.equal(detectSupportContent(scenario.bytes,scenario.mime),scenario.status === 200,`detector case ${index}`);
    assert.equal(marked,scenario.status === 200,`mark RPC case ${index}`);
    if (scenario.status === 422) assert.equal((await result.json()).code,'invalid_file_content');
  }
});

test('reference exposes only the short ticket identifier', () => {
  assert.equal(ticketReferenceFromId('01234567-89ab-cdef-0123-456789abcdef'), 'CJ-0123456789AB');
  assert.equal(ticketReferenceFromId('not-a-uuid'), null);
});

test('Edge handler rejects forged fields and oversized streamed JSON before database access', async () => {
  let calls = 0;
  const handler = createSupportTicketHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co', SUPABASE_ANON_KEY:'public-key', SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
    fetch: async () => { calls++; return Response.json({ok:true}); },
  });
  const headers = {Origin:'https://www.copajunge.games', apikey:'public-key', 'X-Support-Token':'a'.repeat(43), 'Content-Type':'application/json'};
  const forged = await handler(new Request('https://edge.test', {method:'POST', headers, body:JSON.stringify({action:'create',description:'Relato válido',page_url:'https://copajunge.games/suporte',user_id:'forged'})}));
  assert.equal(forged.status, 400);
  const oversized = await handler(new Request('https://edge.test', {method:'POST', headers, body:JSON.stringify({action:'create',description:'x'.repeat(70000)})}));
  assert.equal(oversized.status, 413);
  assert.equal(calls, 0);
});

test('Edge handler completes an anonymous text-only ticket with no client identity fields', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const calls = [];
  const handler = createSupportTicketHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co', SUPABASE_ANON_KEY:'public-key', SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
    fetch: async (url, init = {}) => {
      const action = new URL(url).pathname.split('/').at(-1);
      calls.push({action, body: init.body ? JSON.parse(init.body) : null});
      if (action === 'support_reserve_submission') return Response.json({ok:true,state:'open',id,slots:[]});
      if (action === 'support_get_submission') return Response.json({ok:true,state:'open',id,user_id:null,slots:[]});
      if (action === 'support_complete_submission') return Response.json({ok:true,id,reference:'CJ-0123456789AB'});
      throw new Error('unexpected request');
    },
  });
  const headers = {Origin:'https://www.copajunge.games', apikey:'public-key', 'X-Support-Token':'a'.repeat(43), 'Content-Type':'application/json'};
  const create = await handler(new Request('https://edge.test', {method:'POST', headers, body:JSON.stringify({action:'create',description:'Relato de exemplo',page_url:'https://www.copajunge.games/suporte',files:[]})}));
  const reservation = await create.json();
  assert.equal(create.status, 200);
  assert.equal(reservation.slots.length, 0);
  const complete = await handler(new Request('https://edge.test', {method:'POST', headers, body:JSON.stringify({action:'complete',submission_id:id})}));
  assert.equal(complete.status, 200);
  assert.deepEqual(await complete.json(), {ticket_id:id,reference:'CJ-0123456789AB'});
  assert.equal(calls.length, 3);
  assert.equal(Object.hasOwn(calls[0].body, 'p_user_id'), true);
  assert.equal(calls[0].body.p_user_id, null);
});

test('cleanup endpoint requires its dedicated secret and runs only the fixed cleanup query', async () => {
  let requests = 0;
  const handler = createSupportCleanupHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co', SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'}), SUPPORT_CLEANUP_KEY:'a-random-cleanup-key'}[key]),
    fetch: async url => {
      requests++;
      if (String(url).includes('support_submissions?')) return Response.json([]);
      return new Response(null, {status: 204});
    },
    now: () => new Date('2026-10-20T00:00:00Z'),
  });
  const denied = await handler(new Request('https://edge.test', {method:'POST'}));
  assert.equal(denied.status, 401);
  assert.equal(requests, 0);
  const accepted = await handler(new Request('https://edge.test', {method:'POST', headers:{'x-support-cleanup-key':'a-random-cleanup-key'}}));
  assert.equal(accepted.status, 200);
  assert.equal(requests, 3);
});

test('REST upload signer accepts only its official URL/token contract and a same-origin reserved path', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const slotId = '11234567-89ab-4def-8123-456789abcdef';
  const validPng = new Uint8Array(readFileSync(new URL('../assets/awards/bagre-champion-trophy.png', import.meta.url)));
  const headers = {Origin:'https://www.copajunge.games', apikey:'sb_publishable_fixture', 'X-Support-Token':'a'.repeat(43), 'Content-Type':'application/json'};
  const body = JSON.stringify({action:'create',description:'Relato com arquivo',page_url:'https://www.copajunge.games/suporte',files:[{name:'evidencia.png',mime:'image/png',size:validPng.length}]});
  const cases = [
    {url:`/object/upload/sign/support-evidence/${id}/${slotId}?token=fixture-token`, token:'fixture-token', expected:true},
    {url:`https://attacker.invalid/object/upload/sign/support-evidence/${id}/${slotId}?token=fixture-token`, token:'fixture-token'},
    {url:`/object/upload/sign/support-evidence/${id}/other?token=fixture-token`, token:'fixture-token'},
    {url:`/object/upload/sign/support-evidence/${id}/${slotId}?token=wrong`, token:'fixture-token'},
    {signedURL:`/object/upload/sign/support-evidence/${id}/${slotId}?token=fixture-token`, token:'fixture-token'},
  ];
  for (const contract of cases) {
    const calls = [];
    const handler = createSupportTicketHandler({
      env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'legacy-anon',SUPABASE_PUBLISHABLE_KEYS:JSON.stringify({default:'sb_publishable_fixture'}),SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
      fetch: async (url, init = {}) => {
        calls.push({url:String(url),init});
        if (String(url).includes('/rpc/support_reserve_submission')) return Response.json({ok:true,state:'open',id,slots:[{id:slotId,verified:false,size:validPng.length,mime:'image/png'}]});
        if (String(url).includes('/object/upload/sign/')) return Response.json(contract);
        throw new Error('unexpected fetch');
      },
    });
    const result = await handler(new Request('https://edge.test', {method:'POST',headers,body}));
    if (contract.expected) {
      assert.equal(result.status,200);
      const reservation = await result.json();
      assert.match(reservation.slots[0].upload_url, /^https:\/\/project\.supabase\.co\/storage\/v1\/object\/upload\/sign\/support-evidence\//);
      assert.equal(new URL(reservation.slots[0].upload_url).searchParams.get('token'),'fixture-token');
      const signerCall = calls.find(call => call.url.includes('/object/upload/sign/'));
      assert.equal(signerCall.init.headers['x-upsert'],undefined);
      assert.equal(signerCall.init.body,'{}');
    } else {
      assert.equal(result.status,503);
      assert.equal((await result.json()).code,'support_unavailable');
    }
  }
});

test('REST info content_type, size and version survive verify and complete contracts', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const slotId = '11234567-89ab-4def-8123-456789abcdef';
  const bytes = new Uint8Array(readFileSync(new URL('../assets/awards/bagre-champion-trophy.png', import.meta.url)));
  const headers = {Origin:'https://www.copajunge.games',apikey:'public-key','X-Support-Token':'a'.repeat(43),'Content-Type':'application/json'};
  for (const action of ['verify','complete']) {
    const calls = [];
    const handler = createSupportTicketHandler({
      env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-key',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
      fetch: async (url, init = {}) => {
        const parsed = new URL(url);
        const name = parsed.pathname.split('/').at(-1);
        calls.push({parsed,init});
        if (name === 'support_get_submission') return Response.json({ok:true,state:'open',id,user_id:null,slots:[{id:slotId,size:bytes.length,mime:'image/png',verified:action==='complete',...(action==='complete'?{version:'rest-version-1'}:{})}]});
        if (parsed.pathname.includes('/object/info/')) return Response.json({size:bytes.length,content_type:'image/png',version:'rest-version-1',metadata:{mimetype:'application/pdf'}});
        if (parsed.pathname.includes('/object/authenticated/')) return new Response(bytes,{headers:{'Content-Type':'image/png'}});
        if (name === 'support_mark_attachment_verified') return Response.json({ok:true});
        if (name === 'support_complete_submission') return Response.json({ok:true,id,reference:'CJ-0123456789AB'});
        throw new Error(`unexpected ${parsed.pathname}`);
      },
    });
    const payload = action === 'verify' ? {action,submission_id:id,slot_id:slotId} : {action,submission_id:id};
    const result = await handler(new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify(payload)}));
    assert.equal(result.status,200);
    if (action === 'verify') assert.equal(JSON.parse(calls.find(call => call.parsed.pathname.endsWith('/support_mark_attachment_verified')).init.body).p_version,'rest-version-1');
    else assert.equal((await result.json()).reference,'CJ-0123456789AB');
  }
});

test('transient REST info errors remain unavailable instead of masquerading as a missing file', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const slotId = '11234567-89ab-4def-8123-456789abcdef';
  let downloaded = false;
  const handler = createSupportTicketHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-key',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
    fetch: async url => {
      const parsed = new URL(url);
      if (parsed.pathname.endsWith('/support_get_submission')) return Response.json({ok:true,state:'open',id,user_id:null,slots:[{id:slotId,size:100,mime:'image/png',verified:false}]});
      if (parsed.pathname.includes('/object/info/')) return new Response(null,{status:503});
      if (parsed.pathname.includes('/object/authenticated/')) downloaded = true;
      throw new Error(`unexpected ${parsed.pathname}`);
    },
  });
  const result = await handler(new Request('https://edge.test',{method:'POST',headers:{Origin:'https://www.copajunge.games',apikey:'public-key','X-Support-Token':'a'.repeat(43),'Content-Type':'application/json'},body:JSON.stringify({action:'verify',submission_id:id,slot_id:slotId})}));
  assert.equal(result.status,503);
  assert.equal((await result.json()).code,'support_unavailable');
  assert.equal(downloaded,false);
});

test('public and administrative key dictionaries coexist; only legacy service JWT uses Bearer', () => {
  const config = resolveSupportAdmin(name => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture',secondary:'sb_secret_other'})}[name]));
  assert.equal(config.adminKey.value,'sb_secret_fixture');
  assert.deepEqual(supportAdminHeaders(config),{apikey:'sb_secret_fixture'});
  const jwt = `header.${Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')}.signature`;
  const legacy = resolveSupportAdmin(name => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_SERVICE_ROLE_KEY:jwt}[name]));
  assert.deepEqual(supportAdminHeaders(legacy),{apikey:jwt,Authorization:`Bearer ${jwt}`});
});

test('support client refuses opaque secret keys and synthetic service-role JWT before network I/O', async () => {
  const serviceRole = `header.${Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')}.signature`;
  for (const key of ['sb_secret_synthetic',serviceRole]) {
    let requests = 0;
    await assert.rejects(supportRequest('create',{},'a'.repeat(43),{
      config:{url:'https://project.supabase.co',publishableKey:key},fetch:async()=>{requests++;return new Response('{}');},
    }),error=>error.code==='support_unavailable');
    assert.equal(requests,0);
  }
  for (const key of ['sb_publishable_synthetic',`header.${Buffer.from(JSON.stringify({role:'anon'})).toString('base64url')}.signature`]) {
    await assert.rejects(supportRequest('create',{},'a'.repeat(43),{
      config:{url:'https://project.supabase.co',publishableKey:key},fetch:async()=>new Response('{}',{status:400}),
    }),error=>error.code==='support_request_failed');
  }
});

test('completed submission retries preserve principal refusals for user, other user and visitor', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const owner = '21234567-89ab-4def-8123-456789abcdef';
  const other = '31234567-89ab-4def-8123-456789abcdef';
  const jwt = userId => `header.${Buffer.from(JSON.stringify({sub:userId,role:'authenticated'})).toString('base64url')}.signature`;
  for (const scenario of [{kind:'owner',user:owner,status:200},{kind:'other',user:other,status:403},{kind:'visitor',user:null,status:403}]) {
    const headers = {Origin:'https://www.copajunge.games',apikey:'public-key','X-Support-Token':'a'.repeat(43),'Content-Type':'application/json'};
    if (scenario.user) headers.Authorization = `Bearer ${jwt(scenario.user)}`;
    const handler = createSupportTicketHandler({
      env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-key',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
      fetch: async (url) => {
        const parsed = new URL(url);
        if (parsed.pathname === '/auth/v1/user') return Response.json({id:scenario.user});
        if (parsed.pathname.endsWith('/support_get_submission')) return Response.json({ok:true,state:'completed',id,user_id:owner});
        if (parsed.pathname.endsWith('/support_complete_submission')) return scenario.user === owner
          ? Response.json({ok:true,id,reference:'CJ-0123456789AB'})
          : Response.json({ok:false,status:403,code:'principal_changed'});
        throw new Error(`unexpected ${parsed.pathname}`);
      },
    });
    const result = await handler(new Request('https://edge.test',{method:'POST',headers,body:JSON.stringify({action:'complete',submission_id:id})}));
    assert.equal(result.status,scenario.status,scenario.kind);
    if (scenario.status === 403) assert.deepEqual(await result.json(),{code:'principal_changed',message:'Não foi possível concluir o envio. Tente novamente.'});
  }
});

test('cleanup keeps the cleaning inventory when deletion cannot be confirmed, including concurrent retries', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const slots = [{id:'11234567-89ab-4def-8123-456789abcdef'}];
  const row = {id,state:'cleaning',slots};
  const patches = [];
  const handler = createSupportCleanupHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'}),SUPPORT_CLEANUP_KEY:'a-random-cleanup-key'}[key]),
    fetch: async (url, init = {}) => {
      const target = String(url);
      if (target.includes('support_submissions?state=in.')) return Response.json([row]);
      if (target.includes('support_tickets?')) return Response.json([]);
      if (init.method === 'DELETE' && target.includes('/object/support-evidence')) return new Response(null,{status:200});
      if (target.includes('/object/info/')) return new Response(null,{status:429});
      if (init.method === 'PATCH') { patches.push({url:target,body:JSON.parse(init.body)}); return Response.json([row]); }
      return new Response(null,{status:204});
    },
    now: () => new Date('2026-10-20T00:00:00Z'),
  });
  await Promise.all(Array.from({length:2},()=>handler(new Request('https://edge.test',{method:'POST',headers:{'x-support-cleanup-key':'a-random-cleanup-key'}}))));
  assert.equal(row.state,'cleaning');
  assert.deepEqual(row.slots,slots);
  assert.equal(patches.some(patch => patch.body.state === 'expired' || patch.body.slots?.length === 0),false);
});

test('cleanup preserves all paths on transient info responses and partial deletion', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const inventory = [
    {id:'11234567-89ab-4def-8123-456789abcdef'},
    {id:'21234567-89ab-4def-8123-456789abcdef'},
  ];
  for (const statuses of [[401,401],[429,429],[503,503],[404,200]]) {
    const row = {id,state:'cleaning',slots:inventory};
    const patches = [];
    let infoIndex = 0;
    const handler = createSupportCleanupHandler({
      env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'}),SUPPORT_CLEANUP_KEY:'a-random-cleanup-key'}[key]),
      fetch: async (url, init = {}) => {
        const target = String(url);
        if (target.includes('support_submissions?state=in.')) return Response.json([row]);
        if (target.includes('support_tickets?')) return Response.json([]);
        if (init.method === 'DELETE' && target.includes('/object/support-evidence')) return new Response(null,{status:200});
        if (target.includes('/object/info/')) return new Response(null,{status:statuses[infoIndex++]});
        if (init.method === 'PATCH') { patches.push(JSON.parse(init.body)); return Response.json([row]); }
        return new Response(null,{status:204});
      },
      now: () => new Date('2026-10-20T00:00:00Z'),
    });
    const result = await handler(new Request('https://edge.test',{method:'POST',headers:{'x-support-cleanup-key':'a-random-cleanup-key'}}));
    assert.equal(result.status,200);
    assert.equal(row.state,'cleaning');
    assert.deepEqual(row.slots,inventory);
    assert.equal(patches.some(patch => patch.state === 'expired' || patch.slots?.length === 0),false);
  }
});

test('public errors stay at the root and the service retains field, slot and retry details', async () => {
  const id = '01234567-89ab-4def-8123-456789abcdef';
  const handler = createSupportTicketHandler({
    env: key => ({SUPABASE_URL:'https://project.supabase.co',SUPABASE_ANON_KEY:'public-key',SUPABASE_SECRET_KEYS:JSON.stringify({default:'sb_secret_fixture'})}[key]),
    fetch: async url => new URL(url).pathname.endsWith('/support_get_submission')
      ? Response.json({ok:false,status:410,code:'expired',message:'Envio expirado.',field:'files',slot_id:'11234567-89ab-4def-8123-456789abcdef',retry_after:23})
      : (()=>{throw new Error('unexpected fetch');})(),
  });
  const response = await handler(new Request('https://edge.test',{method:'POST',headers:{Origin:'https://www.copajunge.games',apikey:'public-key','X-Support-Token':'a'.repeat(43),'Content-Type':'application/json'},body:JSON.stringify({action:'verify',submission_id:id,slot_id:'11234567-89ab-4def-8123-456789abcdef'})}));
  const body = await response.json();
  assert.equal(response.status,410);
  assert.deepEqual(body,{code:'expired',message:'Envio expirado.',field:'files',slot_id:'11234567-89ab-4def-8123-456789abcdef',retry_after:23});
  assert.equal(response.headers.get('Retry-After'),'23');

  await assert.rejects(supportRequest('complete',{submission_id:id},'a'.repeat(43),{
    config:{url:'https://project.supabase.co',publishableKey:'sb_publishable_fixture'},
    fetch:async()=>new Response(JSON.stringify({code:'principal_changed',message:'A conta mudou. Reinicie.',field:'files',slot_id:'11234567-89ab-4def-8123-456789abcdef',retry_after:17}),{status:403}),
  }),error=>error.code==='principal_changed'&&error.field==='files'&&error.slotId==='11234567-89ab-4def-8123-456789abcdef'&&error.retryAfter===17);
});
