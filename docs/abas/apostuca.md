# Apostuca — Concluídas e vencedor

Publicada em 20/10/2026, após integração sobre `c07af43`; frontend `118996d` confirmado READY. [Comprovante e limites](../apostuca/CONCLUIDAS-PUBLICACAO.md). Nenhum resultado real, saldo, Auth, Stats ou Pastola alterado. Comportamento adicional conferido em 21/10/2026 no código `b835344`, sem mutação em produção.

## Regra confirmada

`/apostuca?season=COPA_JUNGE_7&area=completed` contém acordos efetivamente homologados pelo fluxo existente: um participante informa e o outro confirma, ou o Admin resolve uma contestação. O estado da proposta continua `accepted`; a conclusão vem exclusivamente de `apostuca_private.results.status = 'final'`. Prazo encerrado, aceite e resultado apenas proposto não concluem um acordo.

| Fonte real | Área |
|---|---|
| `accepted`, sem resultado ou com `pending`/`disputed` | Em andamento (`area=accepted`) |
| `accepted`, resultado `final`, outcome `creator` ou `taker` | Concluídas, com vencedor no lado correspondente |
| `accepted`, resultado `final`, outcome `draw` ou `inconclusive` | Concluídas, explicitamente sem vencedor |
| Proposta `cancelled`, ou resultado `final` com outcome `cancelled` | Canceladas (`area=cancelled`), sem vencedor |

O servidor existente continua responsável pela autorização, confirmação, arbitragem e contabilização. Não há mudança de liquidação, fórmula, ledger, cancelamento ou identidade. Autoria de contraproposta, valor, nome, cor ou ordem de chegada nunca determinam o vencedor.

Comportamento vigente que esta aba não repetia:

- Saldo: se o criador vence, recebe o risco do aceitante; o inverso vale se o aceitante vence. Empate, cancelado e inconclusivo geram delta zero (`supabase/migrate-apostuca-meter.sql:63-65`).
- Quantidades inteiras de 1 a 1.000.000. Odd positiva até 1.000.000, no máximo seis casas. Produto não inteiro é rejeitado, sem arredondamento (`supabase/migrate-apostuca-exclusive-invites.sql:187-195`).
- Confrontos oficiais fecham 1 minuto antes do início, com horário `-03:00` (`supabase/seed-apostuca-cj7-schedule.sql:4-7`). A tela mostra Brasília. Proposta livre converte o prazo no fuso do aparelho (`modules/apostuca.js:142`).
- Informar resultado exige acordo `accepted` e não olha `starts_at` (`supabase/migrate-apostuca-results.sql:139-154`). Resultado final é imutável. Admin só arbitra `disputed`, com justificativa de 10 a 1.000 caracteres, e pode ser parte do mesmo acordo. Pendente sem contestação não tem prazo.
- `draw_outcome` e `cancelled_outcome` existem no confronto (`supabase/migrate-apostuca.sql:14-15`) e nenhuma função os lê. W.O. não tem outcome. Empate e cancelamento da partida só zeram o saldo se alguém homologar esse outcome.
- Pastucômetro desempata por saldo, risco, número de acordos e, por último, o UUID da conta (`supabase/migrate-apostuca-meter.sql:109`). A UI cita os três primeiros.
- Não há unicidade de (criador, confronto, lados). Convite não tem `expires_at`; depois do prazo, a recusa também falha.
- O nome do medidor, desde `supabase/migrations/20261020033642_apostuca_meter_current_username.sql:26-33`, é o username atual em `auth.users`, com fallback no snapshot do acordo.

Decisões: [auditoria](../auditoria-regras-2026-10-21.md).

## Apresentação e navegação

Criador permanece à esquerda, aceitante à direita. O selo textual **Vencedor**, acompanhado do troféu Lucide e do contorno do avatar, aparece junto ao username já resolvido pelo serviço. Em telas de até 360px, o selo mantém o texto inteiro e omite o ícone decorativo para caber; a identificação nunca depende apenas de cor. Foto e fallback por inicial continuam usando `safeAvatar` e o tratamento existentes. Nomes iguais não fundem participantes.

O mesmo destaque aparece na lista de Concluídas, no histórico e no permalink público. Empate/inconclusivo/anulação nunca recebem vencedor fictício. A marca `/assets/pastuca.png`, tokens, `.shell`, header e composição espelhada são preservados.

Trocas de aba usam `pushState`; `popstate` restaura área e consulta atualizada. O parâmetro `proposal` preserva a prioridade do permalink. A temporada é preservada ao navegar; o header canônico mantém o contexto CJ7. Se uma edição diferente persistir na URL, a tela não apresenta dados CJ7 como pertencentes a ela.

## Dependência de leitura e gate de integração

Os dados já existem; não é necessário criar tabela, coluna, resultado, migração de dados ou backfill. Entretanto, os DTOs de `apostuca_state` e `apostuca_public_proposal` da base não entregam resultado homologado. `apostuca_results_overview` é privada aos participantes e não resolve o caso de visitantes.

O conjunto inclui `supabase/drafts/apostuca-completed-read.sql`, somente como rascunho para revisão/coordenação, com `apostuca-completed-read-rollback.sql`. A aplicação foi posteriormente autorizada e concluída em produção como `20261020143817_apostuca_completed_read`, antes do frontend. O SQL aplicado está também em `supabase/migrations`; o rollback não foi executado em produção. Contrato exato, permissões, pré-voo e rollback estão em [CONCLUIDAS-LEITURA.md](../apostuca/CONCLUIDAS-LEITURA.md).

A projeção proposta adiciona `result: null | {status:'final',outcome}` aos registros que os dois núcleos de leitura já podem retornar. Não projeta estados pendentes, razões, autores do resultado, IDs de usuário ou metadados privados. Helper privado SECURITY INVOKER sem grants de cliente; RPCs, permissões, RLS e filtros atuais permanecem. Guards de hash/owner impedem substituir um núcleo divergente ou repetir o patch.

Preservar os limites existentes: listagem pública até 200 propostas recentes, janela pública de 30 dias após `closes_at`, histórico autorizado da conta e janela do permalink. Esta aba não promete arquivo público ilimitado.

A leitura foi aplicada e verificada sob autorização posterior, e só então o frontend foi publicado. ACL/RLS, assinaturas públicas e fingerprints dos dados permaneceram iguais. Sem projeção disponível, as áreas de classificação mostram indisponibilidade explícita em vez de inventar vazio ou classificar finais como em andamento. Participantes ainda podem usar a consulta privada existente para seus registros.

## Testes executados

- `node --test tests/apostuca/completed.test.mjs tests/apostuca/client.test.mjs tests/apostuca/terms.test.mjs tests/apostuca/public-proposal-client.test.mjs tests/apostuca/release.test.mjs tests/apostuca/share.test.mjs tests/apostuca/notification-poller.test.mjs`: **24 passaram, 0 falhas**. Log: [completed-unit-tests.txt](../apostuca/completed-unit-tests.txt).
- Browser com `tests/apostuca/completed-ui-fixture.mjs` + `tests/apostuca/completed-browser.mjs`, somente loopback e HTTPS bloqueado: vencedores de ambos os lados, empate/inconclusivo, canceladas, pending/disputed privados, histórico, nomes iguais/longos, fallback do avatar, teclado/foco, back/forward, permalink, temporada, loading, vazio, erro, manutenção e projeção ausente. Nenhuma mutação enviada. [Evidência JSON](../apostuca/completed-browser-evidence.json) e [capturas](../apostuca/completed-screenshots).
- Axe executado no `#apostuca-main`, em 320/390/768/1280. Sem overflow de documento e sem violações automáticas. Isso não certifica leitor de tela, header global, performance ou produção. As capturas usam dados sintéticos; não foi carregada foto de usuário real.
- Revisão independente estática sem bloqueador de código confirmado; [escopo e limitações](../apostuca/completed-independent-review.md).
- `node --check` dos arquivos alterados e `git diff --check`: passaram.

## Teste SQL alternativo e limitação nativa

O PostgreSQL 16 nativo não iniciou: `initdb` falhou ao pedir segmento SysV de 56 bytes (`shmget`, `No space left on device`, quota de IPC do macOS). A suíte integrada existente encontrou a mesma falha. Ambas falharam antes de qualquer aplicação SQL; não houve resultado incerto de aplicação. Não foram removidos segmentos desconhecidos nem alterados limites do sistema.

Para continuar a verificação, o mesmo teste de projeção foi executado em PostgreSQL **18.6 WASM / PGlite 0.5.10**, instalado somente em `/tmp`, sem dependências no app. **6 testes passaram, 0 falhas/ignorados**: resultados bilaterais/Admin, não exposição de pending/disputed/razões, ACL/RLS, fingerprints de dados/ledger/Auth, janela pública de 30 dias e histórico autorizado, manutenção, rollback/reaplicação e rejeição de drift. [Log](../apostuca/completed-sql-wasm-tests.txt). Fechou o banco em memória ao terminar; não abriu porta, não conectou PostgREST/produção.

Reprodução nativa quando IPC estiver disponível: `APOSTUCA_COMPLETED_DB=1 node --test --test-concurrency=1 tests/apostuca/completed-projection.test.mjs`. O comando sem opt-in ignora esse teste explicitamente. A alternativa WASM e seus limites estão no guia de leitura. Produção foi identificada como PostgreSQL17.11: compatibilidade conferida por EXPLAIN de leitura e, após aplicação autorizada, contratos sob roles anon/authenticated e REST público real. Não foi usada sessão JWT válida de pessoa real. A checagem local PG16 continua limitada por IPC, sem impedir a verificação do ambiente real17.11. A migração aplicada foi registrada com o mesmo número retornado pelo MCP; o rollback segue como draft.

## Fontes canônicas

- [Fluxo e regras homologadas](../apostuca/PASTUCOMETRO-CJ7-ENTREGA.md).
- `supabase/migrate-apostuca-results.sql`, `supabase/migrate-apostuca-meter.sql` e `supabase/migrations/20261020041322_apostuca_current_display.sql`.
- `modules/apostuca-results.mjs`, `modules/apostuca.js`, `services/apostuca.js`.
- [Design System](../../DESIGN_SYSTEM.md), `styles/design-system.css`, `styles/apostuca.css` e `modules/portal-header.js`.
