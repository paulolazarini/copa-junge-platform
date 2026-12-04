# Menu de conta por avatar

O header compartilhado monta o menu em `#user-nav-chip`: avatar de 32px dentro de botão de 44px, fallback de inicial, nome/e-mail da própria sessão somente no painel, Minha conta (`/conta`) e Sair. Visitantes preservam Entrar e o fluxo de autenticação existente. O nó legado `#user-nav-email` permanece oculto para compatibilidade com controladores de rota.

A montagem é idempotente. Atualizações de sessão alteram somente a identidade e visibilidade; não emitem eventos de autenticação nem reinstalam listeners. Trocar conta/encerrar sessão fecha o painel, limpa identidade e foto anteriores e restaura foco quando necessário. Escape fecha primeiro o painel ativo; Tab continua usando controles HTML nativos. Setas/Home/End navegam entre as duas ações. Clique fora fecha; quando o foco estava dentro do painel, retorna ao avatar.

`signOutSession` em `services/auth-session.js` limpa a sessão e emite `cj7:session-ended`/`cj7:account-updated` imediatamente, usando os handlers existentes das páginas para invalidar estado em memória. Envia o endpoint de logout com `scope=local`, preservando outros dispositivos. Se a rede falhar, a sessão local continua encerrada e o retorno informa `revoked:false`; não se afirma revogação remota. O resultado atrasado nunca limpa um login substituto. Dados e acordos não são removidos.

## Contrato com notificações

- Montar no `#portal-notifications-slot`, irmão imediatamente anterior ao avatar em `.portal-utilities`; o slot vazio é oculto. O módulo de notificações é dono de conteúdo, contador, loading, erro, permissões e visibilidade autenticada. Nenhuma dessas funções é simulada pelo menu de conta.
- Botão do sino e avatar devem permanecer controles independentes, com alvos de pelo menos 44px, rótulos acessíveis e foco visível.
- Antes de abrir qualquer painel global, emitir `window.dispatchEvent(new CustomEvent('cj7:portal-panel-open', {detail:{id: ID_DO_PAINEL}}))`.
- O header emite esse evento ao abrir seus menus e fecha menus cujo `aria-controls` difere do ID recebido. Notificações devem ouvir o mesmo evento e fechar seu painel quando o ID recebido for outro (incluindo `portal-account-panel`). Não reemitir o evento ao fechar, evitando recursão.
- Escape/clique fora e retorno de foco do sino pertencem ao módulo de notificações. A integração deve verificar exclusão mútua e retorno de foco nos dois sentidos. A implementação final do sino precisa ser reconciliada pelo parent antes da integração.

## Verificação

```sh
node --test tests/account-signout.test.mjs tests/auth-session.test.mjs tests/portal-menu-pointer.test.mjs tests/player-auth-wiring.test.mjs tests/pickem-core.test.mjs tests/pickem-client.test.mjs tests/test-player-directory.mjs
```

QA local em navegador isolado, sem sessão real: 320/390/768/1280 sem overflow horizontal; painel com 260px e respiros laterais de 12/12/24/40px à direita, respectivamente; avatar 44px; abrir/fechar 12 vezes; setas/End/Escape; Escape com navegação mobile aberta; clique fora; troca de conta sem identidade anterior; evento de exclusão com painel sintético; logout com fetch simulado e uma única chamada; fallback de imagem; navegação real para `/conta`; visitante abre modal existente e Escape interrompe login sem criar sessão. Axe no menu aberto: zero violações, 16 verificações aprovadas.

## Dependências e pendências

Base de trabalho: main `5ee568c10e286ebe984133a6feab4fa5410591e4`. Atualizar/reconciliar com o main da fila Apostuca/Pastola e o módulo de notificações antes de integrar, repetindo as suítes e QA.

Comparação visual com o screenshot Supabase pendente: Library resolveu `libfile_c7d957dd03b881918f0f7594fcc89a4f`, mas ambas as transferências suportadas falharam no Mac e não houve pixels disponíveis neste executor. Nenhuma fidelidade ao screenshot é afirmada. Para concluir, basta fornecer uma cópia local legível dessa referência e comparar proporções/alinhamento com o menu implementado; não há necessidade de alterar Auth ou banco.
