/**
 * tests/validate-admin.mjs
 * Teste de validação para o Painel Administrativo de Backoffice (admin.html)
 */

import fs from 'node:fs';
import path from 'node:path';
import { api } from '../services/api.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function runTests() {
  console.log('🚀 Iniciando Validação do Painel Admin (admin.html & services/api.js)...\n');

  // 1. Validação de Estrutura de Arquivo e Continuidade Visual
  console.log('📋 Validando Estrutura e Continuidade Visual de admin.html...');
  const htmlPath = path.resolve('admin.html');
  assert(fs.existsSync(htmlPath), 'Arquivo admin.html existe na raiz do projeto');

  const htmlContent = fs.readFileSync(htmlPath, 'utf-8');
  assert(htmlContent.includes('styles/design-system.css'), 'Inclui styles/design-system.css');
  assert(htmlContent.includes('styles/dashboard.css'), 'Inclui styles/dashboard.css');
  assert(htmlContent.includes('class="portal-header"'), 'Possui header canônico unificado .portal-header');
  assert(htmlContent.includes('portal-brand'), 'Possui branding oficial CJ League');
  assert(htmlContent.includes('portal-nav'), 'Possui navegação global unificada');

  // 2. Validação dos Componentes de Interface
  console.log('\n🔒 Validando Elementos de Autenticação e Gestão de Potes...');
  assert(htmlContent.includes('admin-auth-gate'), 'Contém Gate de Autenticação protegido por token');
  assert(htmlContent.includes('admin-panel-content'), 'Contém container principal do painel administrativo');
  assert(htmlContent.includes('handleUpdatePot'), 'Contém handler para alteração dinâmica de potes');
  assert(htmlContent.includes('manageAdminPlayer'), 'Consome api.manageAdminPlayer');
  assert(htmlContent.includes('getHiddenMatches'), 'Consome api.getHiddenMatches');
  assert(htmlContent.includes('pote-1') && htmlContent.includes('pote-5'), 'Suporta cores e classes dos potes 1 a 5');

  // 3. Validação dos Contratos da API Consumidos pelo Painel Admin
  console.log('\n⚙️ Testando Fluxos de Dados Administrativos via api client...');
  
  // 3.1 Consulta de Atletas com Token Bearer
  const adminPlayers = await api.getAdminPlayers({ token: 'CJ2026' });
  assert(Array.isArray(adminPlayers.players) && adminPlayers.players.length > 0, 'getAdminPlayers retorna lista de atletas com token');

  // 3.2 Alteração Dinâmica de Pote (updatePot)
  const updateRes = await api.manageAdminPlayer({
    action: 'updatePot',
    nickname: 'daftzera',
    pot: 2
  }, { token: 'CJ2026' });
  assert(updateRes.success === true, 'manageAdminPlayer com action=updatePot executa com sucesso');
  const daft = updateRes.players.find(p => p.nickname === 'daftzera');
  assert(daft && daft.pot === 2, 'Pote de daftzera alterado para 2 no retorno da API');

  // 3.3 Adição de Atleta (add)
  const addRes = await api.manageAdminPlayer({
    action: 'add',
    nickname: 'TestAdminPlayer',
    pot: 4,
    rating: 1.15
  }, { token: 'CJ2026' });
  assert(addRes.success === true, 'manageAdminPlayer com action=add adiciona novo jogador');
  const added = addRes.players.find(p => p.nickname === 'TestAdminPlayer');
  assert(added && added.pot === 4, 'Jogador TestAdminPlayer inserido com pote 4');

  // 3.4 Remoção de Atleta (remove)
  const removeRes = await api.manageAdminPlayer({
    action: 'remove',
    nickname: 'TestAdminPlayer'
  }, { token: 'CJ2026' });
  assert(removeRes.success === true, 'manageAdminPlayer com action=remove remove jogador');
  const remaining = removeRes.players.find(p => p.nickname === 'TestAdminPlayer');
  assert(!remaining, 'TestAdminPlayer removido com sucesso');

  // 3.5 Consulta de Partidas Ocultadas
  const hiddenMatches = await api.getHiddenMatches({ token: 'CJ2026' });
  assert(Array.isArray(hiddenMatches.hiddenMatches), 'getHiddenMatches retorna array para tabela de governança');

  console.log('\n----------------------------------------');
  console.log(`Relatório Final de Validação Admin: ${passed} passaram, ${failed} falharam.`);
  console.log('----------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Erro na validação do admin:', err);
  process.exit(1);
});
