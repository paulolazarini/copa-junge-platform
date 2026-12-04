# Painel de notificações — implementação e QA concluídos

Base atual: origin/main 5cbb54c60e8a5a03131c420b7e3fd88cac85d3e3; branch codex/notification-panel-ui. Rebase sem conflitos preservou a migração publicada de projeção de usernames e sua evidência. Sem publicação; revisão independente concluída e limpa após correção do P2 de altura reduzida. Ver INDEPENDENT-REVIEW.md.

## Resultado

O painel global agrupa ícone Lucide por evento existente, origem, mensagem original, estado de leitura e data. Mensagens brancas com maior peso substituem links sublinhados pequenos. Fundo neutro, peso tipográfico, ponto e rótulo explícito distinguem avisos não lidos sem depender de cor. A ação de leitura é discreta, com alvo mínimo de 44px e nome acessível que inclui a mensagem. Contador tem números tabulares, texto branco sobre ação laranja canônica e contagem interna legível; explicação de polling fica no rodapé. A lista rola dentro do painel limitado à viewport, preservando título e rodapé. Carregamento inicial usa aria-busy sem vazio prematuro. Erros preservam dados e usam recuperação automática existente.

## Causa visual observada

A captura local `screenshots/before-1280.png` foi aberta e inspecionada: título, explicação de atualização, mensagem, data e botão pareciam blocos desconectados. O link da mensagem era pequeno e sublinhado; botões e divisores tinham peso desproporcional. Faltava identificação visual de origem e o contador competia com resumo longo.

A referência Library libfile_444ea35e57988191ae8f2a5d55769b24 foi lida (texto e metadados 846×596); download dos pixels pelo helper oficial falhou, inclusive após acesso de rede autorizado. Não foi inspecionada visualmente e não é fonte das conclusões acima.

## Validação concluída

- 55 testes Node passaram, sem skips/falhas: cliente/links privados, polling/contas trocadas, sessão, logout, recuperação de senha, metadados de cadastro, auth do diretório, contexto competitivo, menus, edições e grafo Fantasy. Log em tests.txt. A nova main difere da base desses testes somente em migração/evidência, sem frontend/Auth.
- Runner completo `node tests/notifications/panel-browser.mjs`: PASS. Evidência em browser-evidence.json. Viewports 320/390/768/1280 sem overflow documental, painel com margem >=12px e dentro da altura disponível, avatar e sino separados, controles visíveis >=44×44. As quatro capturas `after-*` foram abertas e aceitas.
- Tab do sino ao primeiro link, Escape fecha painel e devolve foco ao sino, Enter reabre; menus de conta e notificações são mutuamente exclusivos. Marcar lida/não lida realizou exatamente duas escritas interceptadas no fixture.
- Lista extensa: 31 elementos (30 novos portal + convite Apostuca anterior retido pelo merge existente), altura visível 494px, conteúdo 5394px, scrollTop=100; painel termina em 788px numa viewport de 800px. Poll estável mantém os mesmos nós DOM.
- Vazio, carregando, erro e recuperação automática sem recarregar: PASS. Capturas `empty-320`, `loading-320`, `error-320` abertas e aceitas.
- Regressão DOM existente de `tests/apostuca/notifications-ui-regressions.mjs`: PASS, usando uma cópia temporária com somente a origem local 4517→4537 e destino da evidência adaptados. Cobriu troca de conta antes de resolver cliente sem escrita, destruição descartando navegação tardia, marcação lida/não lida em item antigo, falha sem atualização otimista, burst durante paginação, descarte de página velha e recuperação de cursor. Evidência legacy-ui-regressions.json.
- Axe em cada largura: zero violações, uma verificação incompleta de contraste dos links. Cálculo dos tokens sólidos: branco/card 16,23:1; secundário/card 6,39:1; secundário/superfície 7,28:1; branco/laranja de ação 4,54:1 (static-evidence.json). Revisão visual das capturas confirma os textos sobre as superfícies esperadas; não equivale a certificar toda a página.
- Grafo Fantasy regenerado canonicamente; digest 190fd28cc6a447ec, `node scripts/prepare-fantasy-entry.mjs --check` passou. Diff entre snapshots contém somente modules/apostuca-notifications.mjs e modules/portal-notifications.js; Auth e recuperação são byte-idênticos. Assets anteriores preservados.
- `git diff --check` e sintaxe dos fixtures passaram.

## Privacidade e escopo

Nenhuma API externa, conta real, notificação real, aposta, email ou SQL foi acessado para QA. Fixture intercepta chamadas e aplica CSP connect-src self; sessão synthetic-fixture, navegador isolado, domínio permitido 127.0.0.1. Árvore original preservada.

Não foram alterados SQL, Auth, RLS, grants, credenciais, portal-header.js, regras de eventos, labels originais, filtro de destinatários, RPCs, URLs internas, callbacks de abertura/leitura ou poller. Fontes alterados: styles/portal-notifications.css, modules/portal-notifications.js, modules/apostuca-notifications.mjs; fantasy/index.html e modules/fantasy-assets/190fd28cc6a447ec são gerados.

## Histórico de falhas e autorização

Houve uma negativa de auto-review ao repetir `node tests/notifications/panel-browser.mjs`: "The user authorized only one repetition after new material evidence, and this is another retry after prior QA executions already ran and failed." Essa chamada não executou. A parent depois autorizou retomada do runner corrigido. Nenhuma negativa foi contornada por outra rota.

As falhas de geometria/hover durante resize e a expectativa 30 vs 31 eram falhas técnicas do runner, não negativas de acesso. Foram diagnosticadas e corrigidas sem alterar regras do produto. A parent esclareceu que correções técnicas locais podiam continuar; a execução final passou. RUNNER-DIFF.md registra os ajustes; resume-evidence.json conserva o checkpoint anterior.

## Revisão independente e limitações

- Revisão independente concluída pelo agente notification_review, distinto do implementador. P2 corrigido com fallback de rolagem em alturas <=480px; runner completo passou incluindo 768×240 e foco no último botão. Nenhum achado aberto. Ver INDEPENDENT-REVIEW.md.
- Inspeção visual do anexo Library continua indisponível; o componente local e as capturas finais foram inspecionados.
- Liberação da parent antes de push/deploy. Sem publicação nesta tarefa.

## Reprodução sintética

Na raiz da cópia isolada:

```sh
node tests/notifications/panel-fixture.mjs
```

Em outro terminal:

```sh
node tests/notifications/panel-browser.mjs
```

O runner usa apenas http://127.0.0.1:4537/qa e salva evidências em docs/notification-panel-ui. O fixture contém o header real extraído de index.html e importa portal-header.js, com interceptação sintética instalada antes dos módulos.
