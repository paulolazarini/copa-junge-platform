# Apostuca — valores fixos e ODDs

**Definição vigente, confirmada após a release V5:** Pastucas são pontos fictícios, sem obrigação de entregar pastéis, dinheiro ou qualquer prêmio real. O Apostuca registra palpites e pontuações lúdicas; não há carteira, conversão, transferência nem saldo financeiro. A correção de copy preserva cálculos, IDs de contrato, registros e histórico. As seções datadas anteriores documentam a implementação e não prevalecem sobre esta definição.

Iniciado sobre `b78adea`, integrado às releases anteriores e rebaseado na main `11c86df0626bb915e2deeff68306f3b2fd2ab5c5` (Ranking/Meu time preservados), em branch isolada `feature/apostuca-fixed-and-odds`. Sem push, deploy, migração de produção ou mudança de flag. A fila pertence à integração de notificações/conta.

## Uso

No modal de criação, o seletor **Como definir as pastucas** oferece **Valores fixos** e **ODDs**, com o select compartilhado `input` e sem novos estilos. Valores fixos aparece inicialmente e pede as duas pontuações fictícias: a do criador se acertar e a de quem entrar se o criador errar. Exemplo 2/6: pontuação fictícia 2 para o criador se acertar; pontuação fictícia 6 para quem entrar se o criador errar. A revisão mostra os dois lados com seus nomes e exige ciência explícita. O criador não pode aceitar a própria proposta.

ODDs mantém odd, lado que recebe o multiplicador e nenhuma quantidade inicial. Em **Fazer contraproposta**, o interessado informa a quantidade e pode editar a ODD e quem recebe o multiplicador já no primeiro contato; o destinatário revisa as duas pontuações fictícias finais e aceita explicitamente. Odd3/base10 produz 10/30 ou 30/10 conforme a orientação escolhida.

Trocar a modalidade mantém palpite, critério e prazo, remove os controles da modalidade anterior e limpa a ciência. A quantidade precisa ser inteira, entre 1 e 1.000.000, herdando os limites existentes sem arredondamento. Frações, expoentes, vazios, zero e valores fora do limite são recusados no cliente e no servidor. Não há depósito, carteira, transferência, entrega rastreada ou liquidação/importação de resultado.

## Contrato fixo

Nova versão imutável: `pastries-fixed-quantities-v5`. Reutiliza as colunas explícitas já existentes:

| Campo | Significado |
| --- | --- |
| `taker_quantity` | Pontuação fictícia do criador se o palpite acontecer. |
| `creator_quantity` | Pontuação fictícia de quem entrar se o palpite não acontecer. |
| `base`, `odds`, `multiplier_side` | `NULL` nessa modalidade. Nenhuma razão decimal é derivada ou armazenada. |

`pricing_mode` na projeção é `fixed` para V5, `odds` para V3/V4. Quantidades V5 aparecem como `taker_due`/`creator_due`, preservando a leitura existente. O caso 7/1 é válido sem tentar representar uma razão decimal periódica.

A proposta fixa inicial é pública e pode ser revisada/aceita diretamente por outro usuário. Uma contraproposta cria termos privados para criador/interessado com `recipient_id` derivado no servidor. O original continua intacto e disponível até algum acordo, cancelamento ou prazo encerrar a proposta. Contrapor uma versão privada substitui somente essa versão, nunca o original. Mudar de modalidade numa proposta existente não faz parte deste escopo.

Todas as transições usam identidade de Auth, whitelist de campos, row lock, prazo conferido após lock e idempotência existentes. Participantes/quantidades são congelados no aceite. Cancelar exige motivo e preserva acordo/histórico; recusar/retirar contraproposta não cancela toda a proposta.

## Migração preparada

`supabase/migrate-apostuca-fixed-quantities.sql`, depois da V2. Transacional, lock_timeout5s/statement_timeout30s, guard de dependência e de reaplicação. Não há UPDATE/DELETE/backfill de históricos, criação/remoção de tabelas ou índices, nem alteração de permissões/RLS, notificações ou flags. Libera `odds=NULL` somente no formato V5; constraints continuam exigindo odds não nulas em V3/V4. Substitui as funções privadas de comando/projeção mantendo nomes, wrappers públicos, grants, search_path vazio e eventos existentes.

Precisa de revisão e autorização de publicação antes de aplicar. Não publicar este frontend antes de confirmar essa migração, pois o servidor V2 rejeita V5. No rollout futuro, revisar main atual e integrar as alterações de notificações em `modules/apostuca.js` e no harness sem sobrescrevê-las. Validar dados contra snapshot antes/depois, sem apostas reais como QA. Para recuo, preservar todos os registros V5 e schema; não reinstalar o comando V2 sobre dados V5.

## Compatibilidade com notificações

Foi lido o produtor da sessão `01a15565-491c-77da-8b72-9df1afa4f03f`; não foi modificado. O teste usa o SQL real integrado, com override opcional `APOSTUCA_NOTIFICATION_MIGRATION` e verifica ambas as ordens de instalação.

- `create`: continua sem aviso de negociação.
- Aceite direto fixo: evento `accept`, mesmo `proposal_id`/`term_id`, aviso somente ao outro participante.
- Contraproposta fixa: evento `counter`, `terms.recipient_id` explícito; aviso só ao destinatário.
- Aceite de contraproposta e cancelamento: eventos e participantes no formato V2; replay não duplica avisos.
- Não há novo tipo de evento, alteração do schema de eventos ou cópia de quantidades/odd/critério/motivo para a caixa de avisos.

Hash do produtor externo testado: `94e525795a318ae026db72b996b45f714c9e723487538c343df4ccd7f5bcb4f9`. Caso ele mude, repetir o teste de compatibilidade. A migração de notificações não foi copiada para este diff. Até sua integração, a suíte só pula esse teste se o arquivo não estiver disponível; nesta validação ele foi executado, sem skips.

## Reproduzir localmente

1. `PORT=4357 node dev-server.mjs`
2. Em outro terminal: `APOSTUCA_FIXED_TEST=1 PORTAL_NOTIFICATIONS_TEST=1 APOSTUCA_API_PORT=4358 APOSTUCA_WEB_ORIGIN=http://127.0.0.1:4357 node tests/apostuca/dev-fixture.mjs`
3. `node tests/apostuca/fixed-quantities-browser.mjs`
4. Parar a fixture com Ctrl+C remove seu PostgreSQL e config local.

Backend: `APOSTUCA_NOTIFICATION_MIGRATION=/caminho/revisado/migrate-apostuca-notifications.sql node --test tests/apostuca/*.test.mjs tests/player-auth-wiring.test.mjs tests/pickem-core.test.mjs tests/pickem-client.test.mjs tests/portal-menu-pointer.test.mjs`.

A fixture recusa banco remoto e usa apenas usuários sintéticos `example.invalid`. Nenhuma proposta real foi criada, aceita, cancelada ou liquidada.

## Validação integrada

112 testes Node aprovados, sem falhas ou skips sobre b6a9f77; inclui contratos fixos/ODDs, Auth, central global, conta, Pickem e menu. Duas auditorias automáticas do modal (fixo/ODDs) tiveram zero violações, com uma verificação incompleta por modo no select compartilhado; teclado ficou dentro do modal e Escape devolveu foco. Não é certificação de acessibilidade de todo o portal. Estilo compartilhado do select mantém o contraste revisado de texto branco sobre #13131A.

QA completa de navegador passou com fixture limpa e central global instalada: login compartilhado para visitante, troca de modalidade e ciência, valores fixos2/6, contraproposta4/9, cancelamento mantendo histórico e ODDs nas duas orientações. Capturas em320/390/768/1280 sem overflow; aceitante continua espelhado à direita. Zero erros JavaScript. Evidências em `fixed-quantities-browser-evidence.json`, `fixed-quantities-a11y.json`, `fixed-quantities-tests.txt` e `fixed-quantities-screenshots/`.

SHA256 da migração preparada: `926730b587e65c896def2bbe4efd9dfacb9825e2b9584f9239e5d8e6a9e2eae0` (20.267 bytes, 197 linhas). Nenhuma aplicação remota foi iniciada. O único SQL executado nesta continuação foi em bancos descartáveis locais.


## Melhoria aprovada da primeira contraproposta — pacote local revisado

A autorização recebida foi para incluir a melhoria no código e nos testes. A negativa de DDL de produção não foi contornada: nenhuma nova tentativa, migração ou publicação foi feita. A migração revisada precisa de nova revisão/autorização específica antes de produção; o hash anterior `ea969734...` pertence ao pacote sem esta melhoria e não deve ser usado para esta entrega.

O botão e o modal iniciais se chamam **Fazer contraproposta**, reutilizando a ação `offer`. O formulário mostra quantidade, ODD e orientação editáveis, com os defaults originais preenchidos. Mudar qualquer valor limpa a ciência; a prévia mostra os dois compromissos com nomes e pontuação fictícia de cada lado. O palpite, critério, resultados e deadline originais permanecem herdados na primeira oferta.

Alteração pontual no SQL preparado: a whitelist de `offer` passa a admitir `odds` e `multiplier_side` opcionais. Cada campo omitido herda independentemente o original. Se o campo estiver presente com vazio, NULL, valor inválido ou combinação que produz quantidade fracionária, o servidor recusa; não usa default silenciosamente. `base` continua obrigatório. Os termos enviados são gravados em uma nova versão privada, com original intacto, identidade/destinatário definidos no servidor e mesmo `parent_term_id`.

Não há tabela, coluna, índice, RPC público, role, grant, policy ou tipo de evento adicional em relação ao pacote V5 anterior. `offer` continua gerando um único evento, e o trigger existente continua como único produtor de avisos. O destinatário pode aceitar, recusar ou contrapor; autor não aceita a própria versão e versões substituídas não são aceitas. Quantidades e participantes só se congelam no acordo.

146 testes passaram sobre a nova base, incluindo os defaults independentes, overrides de ODD/orientação, NULL explícito recusado, privacidade por destinatário, contraproposta do criador, corrida entre ofertas editadas, replay sem duplicação e rollback completo quando o trigger de notificações falha. Também passaram os testes de Ranking/Meu time, hinos e Stats. Evidências adicionais: `initial-offer-terms.test.mjs` e `initial-offer-tests.txt`.

A QA de navegador revisada passou: oferta inicial1/6, resposta do criador8/2 e aceite explícito do interessado; em outro cenário, o interessado inverteu orientação/ODD e o criador aceitou1/5. Quantidade, ODD ou orientação alteradas limpam a ciência. `initial-offer-layout-browser.mjs` confirmou os novos campos em320/390/768/1280, sem overflow, com inputs/select de44px e zero violações automáticas (uma verificação incompleta de contraste do select compartilhado por largura). O ajuste de altura é local aos inputs do modal, sem sobrescrever o estilo de dropdown canônico. Relatório: `initial-offer-layout-evidence.json`; capturas `initial-offer-*` e `owner-review-edited-390.png`.

A revisão de capturas identificou e corrigiu o título longo em320px: título pode quebrar e o botão Fechar não encolhe nem fica cortado. A QA final também conferiu que o modal não rola horizontalmente e Fechar permanece dentro de seus limites nas quatro larguras.

## Release autorizada — 19/10/2026

Integração final sobre `275658bdb9f9f4513fa7b34fbb9456fb06faa891`, preservando a CJ League oculta. Usuário autorizou explicitamente a migração de produção e publicação após a negativa anterior. Migração revisada com hash926730b... aplicada uma vez pelo Supabase MCP; V5 confirmada e registro de migração único às20:31UTC. Todos os fingerprints de dados, RLS/ACL/policies, grants/search_path e código/triggers auxiliares de notificações permaneceram iguais; flag habilitada preservada. Nenhuma proposta real criada, respondida, aceita ou cancelada.

O bloqueio local de memória foi resolvido encerrando apenas um cluster órfão confirmado do harness (três usuários example.invalid, confronto sintético, nenhum cliente), preservando seus arquivos. Nenhum outro cluster ou segmento global foi removido. O harness agora define somente no cluster descartável shared_buffers16MB, max_connections20, max_parallel_workers0 e dynamic_shared_memory_type=mmap; suíte executada serialmente.

Validação final:157 testes aprovados, zero falhas/skips na base com League oculta; seis fluxos sintéticos completos aprovados na base anterior, com runtime Apostuca idêntico. Modal revalidado depois da integração League em320/390/768/1280: sem overflow do documento/modal, Fechar visível, controles44px e zero violações automáticas; permanece uma verificação incompleta do contraste do select compartilhado por largura. Logs em final-integrated-tests.txt e final-browser-tests.txt, capturas initial-offer-layout atualizadas.
