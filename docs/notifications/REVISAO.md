# Revisão independente da central global

Revisor `review_notifications`, escopo somente leitura desde `9894459`. Sem SQL remoto, alterações em outra worktree ou mensagens entre threads.

Banco global: 8/8 na execução independente; cliente/modelo/poller: 11/11 na execução inicial do revisor. Feed não chama RPCs mutantes, triggers capturam transições oficiais, chaves por edição/rodada/fase e RLS mantêm privacidade e leitura independente. Links são derivados de fontes reconhecidas.

P2 encontrado: destroy interrompia poller, mas não invalidava leitura/página pendente; uma resposta atrasada ainda poderia navegar. Correção revisada: `destroyed`, incremento de generation/pageEpoch e bloqueio de novas interações. Conclusão do revisor após correção: **sem findings P0–P2 pendentes**; diff limpo.

A frente principal acrescentou prova DOM `destroyDiscardsPendingNavigation:true`, e também guard antes do envio de uma leitura se a conta mudar durante `await getClient()`. `guardedRequest` no serviço impede retry 401 com uma conta substituta. Testes correspondentes passaram. Contrato com conta foi reconciliado ao slot `#portal-notifications-slot` e ao evento `cj7:portal-panel-open` do commit `4756b1`; QA com cópias locais descartáveis confirmou coordenação real, teclado, logout e layout. Nenhum arquivo de header/Auth/CSS da frente de conta foi integrado ou alterado por esta entrega.

Verificação independente final dos últimos deltas: contrato `4756b1` confirmado por git show; onBeforeOpen precede abertura; Escape em captura e teardown corretos. Guards de conta antes de RPC e no retry/refresh confirmados. Cliente/modelo + poller **6/6** na execução final do revisor, incluindo 401. Nenhum P0–P2 restante.

### Release real sobre main b78adea

Revisor independente conferiu o delta completo da worktree de release: manutenção V2 preservada; diff vazio em Pastola/dados/migrações existentes; Stats/sponsors e ícones anteriores mantidos. Header integrado, menu, logout e contrato de painéis corretos. Executou 33/33 testes independentes. Sem P0–P2.

Pacote SQL atômico e teste de coexistência com a Pastola nova também foram revisados; 3/3 testes independentes passaram, confirmando preservação de registros, ausência de backfill e rollback integral diante de dependência ausente. Renderer só lê arquivos e emite SQL. Sem P0–P2.
