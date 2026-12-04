# Central global de notificações: contrato e integração serializada

Ampliação da entrega Apostuca `9894459133c9adf5538eadce774ae3ffd3fcbe50`, sobre V2 `69c485b`. Este commit é incremental; não contém o menu de conta nem altera `modules/portal-header.js`, `services/auth-session.js`, `styles/dashboard.css` ou HTMLs de Scout. A outra frente é dona do menu de conta `4756b141d6732321a280d383b8e8a22528cd79c5`, base `5ee568c`; não integrar a branch inteira sem reconciliar as bases.

O parent informou a aplicação bem-sucedida da V4 às 18:46 UTC e coordena V2 → Pastola → central + menu. Essa informação foi usada somente para ordenar o plano. Esta frente não executou SQL remoto, push, publicação, flags, e-mail ou WhatsApp. Nenhuma aposta real foi criada, aceita, cancelada ou liquidada em QA.

## Contrato exato com o menu de conta

Fonte inspecionada somente leitura: `docs/account-avatar-menu.md` do commit `4756b1`.

O header cria `#portal-notifications-slot`, irmão imediatamente anterior ao avatar dentro de `.portal-utilities`. O componente possui o conteúdo do slot, acesso autenticado, contador, estados de erro/carregamento e painel. O slot e o botão são independentes do toggle da conta. O sino usa `cj-icon-bell`, SVG oficial do mesmo commit Lucide já fixado pelo projeto; sprite regenerado pelo script canônico.

Após `syncAccountNavigation()` ter criado o slot, integrar no header:

```js
import {initPortalNotifications} from './portal-notifications.js';
// Dentro da inicialização browser do header, depois de syncAccountNavigation():
const notifications = initPortalNotifications();
```

A montagem é idempotente por slot. Se o header substituir o nó do slot, chamar `notifications.destroy()` antes e montar de novo. Não montar o mesmo componente em vários slots do mesmo documento.

API opcional para integração/testes:

```js
initPortalNotifications({
  slot: document.getElementById('portal-notifications-slot'),
  // O evento compartilhado já fecha o menu; callback adicional normalmente desnecessário:
  closeAccountMenu: () => {},
});
// Retorno: {refresh(), close({restoreFocus:false}), destroy()}
```

Antes de abrir, o sino emite exatamente:

```js
window.dispatchEvent(new CustomEvent('cj7:portal-panel-open', {
  detail: {id: 'portal-notifications-panel'},
}));
```

O header do menu de conta já escuta esse evento. O sino escuta o mesmo evento e fecha quando `detail.id` for outro, inclusive `portal-account-panel`; fechar não reemite o evento. Escape pertence ao sino enquanto ele estiver aberto: listener em captura fecha o painel, impede que o mesmo Escape feche também a navegação mobile e devolve foco ao sino quando aplicável. Tab segue links e botões nativos; clique/foco fora fecha. Não há focus trap.

O CSS do componente é carregado uma única vez por `initPortalNotifications`, em `/styles/portal-notifications.css`. O botão tem 44×44px, posição estável e contador 99+ somente visual; seu nome acessível contém o número exato. Painel responsivo respeita respiro mínimo de 12px e altura disponível. Usa tokens existentes e Lucide local.

Visitante: slot oculto, caixa esvaziada e nenhuma RPC de notificações. Logado: botão visível, contador consultado; painel inicialmente fechado. Logout/troca de conta: caixa e contador limpos imediatamente, painel fechado e respostas antigas descartadas. Erro de rede: estado confirmado preservado, mensagem acessível e backoff; marcação de leitura só muda após confirmação do banco.

A caixa local Apostuca anterior fica como fallback até integrar o sino. `cj7:portal-notifications-ready` desmonta o fallback; se o sino já existir quando Apostuca iniciar, o fallback nem é montado. Não há duas caixas/pollers ativos após integrar. `cj7:notifications-updated` permite à rota atualizar propostas quando não há diálogo, foco ou histórico aberto. Links de Apostuca preservam `season=COPA_JUNGE_7`, `area=mine` e a proposta, com foco/expansão ao chegar. Links públicos vão para Pastola e Pick'ems CJ7; a tela de Pick'ems já escolhe playoffs automaticamente depois da publicação oficial dos classificados.

## Dependências SQL e ordem

1. Release V4 Apostuca recuperado pelo parent (já comunicado como aplicado); não substituir/reaplicar o SQL de recuperação por arquivos desta branch.
2. Integrar a primeira entrega de notificações (`9894459`) e aplicar, quando o parent sinalizar, `supabase/migrate-apostuca-notifications.sql`. Ela depende de `legacy_command`, `terms.recipient_id` e dos eventos V4. Sem backfill ou alteração de flags.
3. Confirmar no alvo os schemas existentes Pastola e Pick'ems em duas etapas: `public.fantasy_rounds`, `public.fantasy_seasons` e `public.cj7_pickem_settings(playoff_seeds,playoff_pick_deadline)`. As migrações de Ranking/valorização Pastola pertencem à sua frente; esta entrega não altera cálculo, preços ou abertura de rodada.
4. Aplicar, como operação separada aprovada pelo parent, `supabase/migrate-portal-notifications.sql`. Guard exige tabela de notificações Apostuca e as fontes oficiais. Migração transacional, sem backfill, sem cron, sem mudar flags e sem RPC de abertura administrativa exposta a novos usuários.
5. Integrar o commit incremental da central e reconciliar os cinco arquivos do commit de menu de conta `4756b1` com a versão atual após V2/Pastola. Acrescentar a montagem do sino ao header conforme acima. Não restaurar o header antigo desta branch sobre o novo.
6. Repetir testes de conta/Auth/nav e QA do header final após a resolução de conflitos. Fazer smoke remoto somente leitura com contas autorizadas, conferir grants/advisors e confirmar RPCs antes de publicar. QA de ações comerciais permanece sintético.

Os dois arquivos SQL são standalone, seguindo os upgrades existentes do Apostuca. Não registrar a migração como aplicada sem executar/verificar no alvo. A CLI Supabase não está instalada neste ambiente; nenhum histórico remoto foi tocado. O producer central aborta a transição se sua gravação falhar, preservando atomicidade; isso precisa ser observado no rollout. Para recuar UI, preservar eventos/estados de leitura. Remover dados, backfill ou mudar semântica de reapertura exige mudança separada.

## Eventos e fonte de verdade

| Tipo | Transição oficial observada | Chave deduplicada | Destino |
|---|---|---|---|
| Mercado Pastola | `fantasy_private.admin('open',...)` atualiza `fantasy_rounds.status` para `ABERTA`; trigger AFTER confere deadline futuro, temporada CJ7, ausência de recálculo e rodada corrente | `fantasy:CJ7:round:N:market-open` | `/fantasy?season=COPA_JUNGE_7` |
| Pick'ems playoffs | `cj7_private.cj7_pickem_publish_seeds_core` publica quatro classificados oficiais distintos em `cj7_pickem_settings`, ainda antes do deadline; trigger AFTER observa indisponível → disponível | `pickem:COPA_JUNGE_7:playoffs:open` | `/?tab=pickem&season=COPA_JUNGE_7` |
| Oferta/contraproposta/aceite/cancelamento | Eventos transacionais V4 já validados, destinatários privados da entrega anterior | `apostuca:UUID_DO_AVISO`; unicidade evento/destinatário anterior | Proposta específica `/apostuca` |

Datas são usadas apenas para validar disponibilidade no momento da transição real, nunca para inventar um evento ao carregar página. Consultar a caixa não gera abertura nem fecha/homologa rodada. A central **não chama** `fantasy_state`, `fantasy_lock`, `fantasy_admin` ou publisher de seeds para observar estado.

Cada temporada/rodada/fase tem um único aviso de abertura; replays, retries, reagendamentos e fechamento/reabertura da mesma chave não criam spam. Não há aviso retroativo para mercados já abertos antes de instalar o trigger. Mensagens dizem “foi aberto”, porque o evento permanece no histórico mesmo depois do fechamento. Somente CJ7 é suportada pelos contratos atuais; novas temporadas precisam de produtores/chaves e links explícitos.

Eventos públicos são armazenados uma vez em `portal_private.notification_events`, acessíveis a usuários autenticados não anônimos. `notification_reads(user_id,event_id)` mantém leitura independente por conta; um usuário novo vê o histórico de eventos registrados, sem fanout de linhas por usuário. Não há conteúdo de propostas privadas nesse armazenamento público.

`public.portal_notifications` une eventos públicos e os avisos Apostuca que o RLS permite ao usuário atual. Funções de leitura são SECURITY INVOKER, cursor composto `(created_at,key)`, 30 itens e contador exato. `public.portal_notification_read` aceita somente chave `portal:uuid` ou `apostuca:uuid`, sem parâmetro de destinatário. RLS impede leitura/marcação de avisos privados alheios ou alteração de ownership; o feed JSON não contém email, autor, destinatários, odds, quantidades ou termos. `portal_private` não precisa ser exposto pelo Data API.

Polling reaproveita o mecanismo validado: 15s + jitter, backoff 30/60/120s + jitter, pausa com aba oculta, retomada online/visibilidade, single flight e epochs de conta/página. Destroy invalida também leituras e paginações pendentes; uma leitura iniciada antes de trocar conta não pode escrever na conta substituta, inclusive depois de retry 401. Não há push fora do site, service worker, envio de e-mail ou WhatsApp.

## Testes e evidências

- `tests/notifications/database.test.mjs`: PostgreSQL 16 descartável; usa comandos Pastola oficiais e corpo oficial do publisher Pick'em. **Somente na fixture**, o cutoff futuro do publisher foi movido para 2000 para testar abertura sem alterar o relógio do Mac; a migração/produtor entregue não muda datas ou validação do publisher. Identidades e ofertas são sintéticas. Concorrência de admin open, idempotência, rollback, deadlines, grants/RLS, leitura por usuário, merge privado e cursor com timestamp empatado.
- `tests/notifications/client-model.test.mjs`: RPCs permitidas, links gerados a partir de fontes conhecidas, local-QA bloqueia remoto mesmo com allowRemote e retry 401 não muda a conta de uma operação.
- `docs/notifications/tests.txt`: consolidado de regressões junto com Apostuca/Auth/Pick'em/nav.
- `tests/notifications/browser.mjs` / `browser-evidence.json`: chegada pública por polling sem reload, avisos privados entre rotas `/`, `/player`, `/scout`, `/apostuca`, marcação persistente, logout e teclado. Slot inicial injetado somente no DOM de QA; não é modificação do header.
- `tests/notifications/account-contract-browser.mjs` / `account-contract-evidence.json`: cópias temporárias somente leitura de header/Auth/CSS do commit `4756b1` em nossa própria worktree, removidas ao terminar. Sino real no slot reservado antes do avatar, fechamento bidirecional com o menu, Escape antes da navegação mobile, logout pelo menu e screenshots 320/390/768/1280. Zero overflow, alvos 44px e zero violações Axe. O auditor deixou um item de contraste incompleto ao escanear toda a barra; não é certificação geral de acessibilidade. A caixa isolada na primeira bateria teve zero incompletos.
- `tests/apostuca/notifications-ui-regressions.mjs`: mock DOM sem API; leitura de item antigo, burst durante paginação, cursor, falha sem leitura otimista, desmontagem com resposta tardia e troca de conta antes de resolver cliente. Resultado em `docs/apostuca/notification-ui-regressions.json`.
- Revisão independente: sem P0–P2 pendentes depois da correção do teardown. Registro em `REVISAO.md`.

Scripts browser exigem servidor 4517 e fixture global 4518 iniciados separadamente, sessão `portal-notifications-20261019` limitada a loopback. `browser.mjs` espera fixture fresca para observar primeira abertura; `account-contract-browser.mjs` usa os eventos sintéticos existentes. Não executar os dois simultaneamente na mesma sessão.

## Pendências reservadas ao parent

- Aplicar as duas migrações de notificações somente após sinal explícito e conferir o alvo.
- Integrar/reconciliar o menu de conta e a chamada de montagem no header final, após V2/Pastola.
- Repetir smoke/QA do conjunto integrado e publicar serialmente. Até lá, o sino é um componente entregue e validado localmente, não uma funcionalidade declarada ativa em produção.

E-mail permanece apenas na prévia local desativada da entrega anterior. A permissão do provedor para o conteúdo Apostuca continua separada; SMTP/Auth, Resend, credenciais e WhatsApp não foram modificados.
