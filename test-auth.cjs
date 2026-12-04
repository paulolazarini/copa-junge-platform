// Teste das novas funcionalidades de Auth, Drafts por Usuário
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

console.log('====================================================');
console.log('   CJ7 — VALIDAÇÃO AUTH, USER DRAFTS      ');
console.log('====================================================');

// 1. Validando migração SQL
console.log('1. [TEST] Validando migração SQL (supabase/migrate-auth-and-user-drafts.sql)...');
const sql = fs.readFileSync(path.join(__dirname, 'supabase', 'migrate-auth-and-user-drafts.sql'), 'utf8');
assert.ok(sql.includes('user_id uuid references auth.users(id)'), 'Coluna user_id presente na migração');
assert.ok(sql.includes('cj7_stats(p_mode text default \'pr\', p_user_id uuid default null)'), 'Função cj7_stats com filtro opcional por usuário');
console.log('   ✓ Migração SQL validada com sucesso.');

// 2. Validando index.html (Simulador, Auth e Tendências)
console.log('2. [TEST] Validando integração no Simulador Oficial (index.html)...');
const indexHtml = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

assert.ok(fs.readFileSync(path.join(__dirname, 'modules', 'auth-modal.js'), 'utf8').includes('id="auth-dialog"'), 'Dialog compartilhado de autenticação presente');
assert.ok(indexHtml.includes('id="scope-user-btn"'), 'Botão Minha Conta presente nas tendências');
assert.ok(indexHtml.includes('id="scope-community-btn"'), 'Botão Comunidade Geral presente nas tendências');
assert.ok(indexHtml.includes('bodyPayload.user_id = currentAuthUser.id'), 'user_id vinculado ao draft salvo quando logado');
assert.ok(indexHtml.includes('rpcBody.p_user_id = currentAuthUser.id'), 'p_user_id enviado nas estatísticas de usuário');
console.log('   ✓ Simulador Oficial validado com sucesso.');
