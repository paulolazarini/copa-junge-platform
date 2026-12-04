# R1 — agregado oficial FACEIT e preço congelado por ausência

Correção de banco aplicada e verificada na R1 v2; pacote Stats/Pastola integrado a partir de `dbd6d27` para publicação coordenada. O histórico de preparação e os limites do ensaio estão registrados abaixo. Este relatório substitui o cenário por média de mapas.

## Decisões explícitas de 20/10/2026

- Usar diretamente o FACEIT Rating exibido em **Todos os mapas**, ao término da MD2. Não calcular média simples ou ponderada.
- Guardar mapas somente para detalhes/auditoria. Falta do agregado de quem atuou mantém pendência; não usar fallback StatsCJ, demos, Rating Léo ou mapas.
- Qualquer jogador que não atuar: zero ponto, preço anterior preservado, sem valorização/desvalorização. A não participação deve estar confirmada, separada de dado faltante. Um rating realmente zero de quem atuou continua sujeito à fórmula normal.
- Junge: ausência confirmada; restaurar preço14,4 e manter zero ponto. QGZERA não é atribuído a Junge.

A média anterior é uma regra diferente, agora substituída por autorização explícita. Exemplo: Roxu__ tem mapas1,04/1,47, média1,255, mas a nota adotada é o agregado oficial1,29. Leo1800 tem mapas0,72/1,32, média1,02, mas a nota adotada é1,07. Não inferimos a fórmula interna da FACEIT.

## Dry-run novo

| Item | Resultado |
|---|---:|
| Ratings oficiais de série | 29 |
| Ausências administrativas, sem registro de rating | 1 |
| Preços alterados | 25 / 30 |
| Pontuações de participantes alteradas | 32 / 34 |
| Patrimônios históricos alterados | 32 / 34 |
| Patrimônios correntes alterados | 32 / 34 |
| Saldos negativos / resets necessários | 0 / 0 |
| Snapshots / escolhas históricas preservados | 33 / 165 |
| Posições atuais preservadas, com slots/capitão | 162 |

Todas as29notas oficiais mudam em relação às médias originalmente importadas; o estado de rating de Junge passa de zero numérico para NULL por ausência, que produz zero pontos e congela preço. As34pontuações são recalculáveis, com32mudanças efetivas. Elencos, saldos e ledger ficam preserváveis; a R2 permanece ABERTA até25/10 21:30UTC (18:30BRT), sem novo snapshot ou mudança de deadline.

O efeito isolado de restaurar Junge de13,0 para14,4 é +1,4 no patrimônio histórico de1titular de R1 e +1,4 no patrimônio corrente de cada um dos2titulares atuais. Nenhum ponto muda por esse ajuste isolado. Há1compra de Junge na R2, executada a13,0; ela permanece no ledger ao custo executado, como todas as compras/vendas normais. Não há venda posterior de Junge a compensar.

## Atletas — comparativo para conferência

| Atleta | Nota homologada anterior | Agregado oficial novo | Preço anterior | Preço novo |
|---|---:|---:|---:|---:|
| _hoTz | 0.7050 | 0.92 | 11.6 | 12.7 |
| bobz1k4hs | 1.2300 | 1.28 | 27.5 | 27.7 |
| caiosergioo | 1.3300 | 1.31 | 14.9 | 14.9 |
| Cissuu | 0.8800 | 0.94 | 13.2 | 13.5 |
| daftzera | 1.1600 | 1.31 | 17.6 | 18.4 |
| dhigo92 | 1.0200 | 1.12 | 15.6 | 16.1 |
| iAgoLas | 1.3050 | 1.40 | 18.7 | 19.2 |
| imb4 | 1.2050 | 1.15 | 17.3 | 17.0 |
| JubalecsTTV | 1.1350 | 1.14 | 18.0 | 18.0 |
| jungee- | 0.0000 | Ausente · 0 ponto | 13.0 | 14.4 |
| KgAdOo | 0.8350 | 1.09 | 12.2 | 13.5 |
| L1TTLE-xddd | 0.9350 | 0.98 | 13.7 | 13.9 |
| LBasqueira | 0.6800 | 0.83 | 16.2 | 16.2 |
| Leo1800 | 0.8800 | 1.07 | 12.3 | 13.3 |
| LEON1D4S | 1.7300 | 1.49 | 30.7 | 29.9 |
| MedzR | 1.1400 | 1.04 | 13.7 | 13.2 |
| Mromanino | 0.8950 | 0.89 | 16.7 | 16.7 |
| mwtheus | 0.7450 | 0.99 | 11.8 | 13.0 |
| nollan9 | 0.9450 | 1.04 | 28.4 | 28.4 |
| Pauletovski | 1.3950 | 1.21 | 30.1 | 29.2 |
| pedr0bear | 1.0200 | 1.09 | 13.7 | 14.1 |
| polippera | 0.8850 | 1.02 | 16.7 | 17.4 |
| R1tzx | 1.1650 | 1.08 | 17.7 | 17.2 |
| rhandreco | 1.4500 | 1.36 | 40.2 | 39.8 |
| Roxu__ | 1.2600 | 1.29 | 22.3 | 22.4 |
| SnalpinhA | 1.0250 | 1.19 | 13.0 | 13.7 |
| Snoop-D0gg | 0.9750 | 0.88 | 20.7 | 20.4 |
| tohru_sc | 1.2250 | 1.14 | 17.4 | 17.0 |
| umone1 | 0.9950 | 0.88 | 17.5 | 16.9 |
| zorKk | 1.1000 | 1.06 | 13.6 | 13.4 |

## Recuperação verificada sem SysV

O PostgreSQL16 nativo não inicializou por limite de memória compartilhada SysV do Mac; não alteramos sysctl, segurança/rede nem processos alheios. A alternativa [PGlite](https://pglite.dev/docs/)0.5.10 foi instalada com versão fixa em `/tmp/pastola-recovery-runtime`, sem scripts de instalação e fora do projeto. Executa PostgreSQL18.6 WASM no processo, sem servidor ou conexão de rede.

- Restauradas exatamente 1124 linhas das 18 tabelas do backup, com comparação campo a campo.
- Validadas 71 constraints, 105 NOT NULL, 32 índices e criados 4 triggers internos.
- Baseline restaurado reproduz exatamente preços, scores, patrimônios e ranking de produção (comparação ignora somente ordem de arrays por diferenças de collation).
- Aplicada a migração somente na cópia embutida e executadas prévias SELECT; fingerprints de todas as18tabelas permaneceram idênticos. Não executamos correct/trade/stage em time real nem restaurado.
- Rollback comprovado com inserção em tabela temporária descartável, sem relação com times reais.
- Rejeitados: agregado ausente/nulo, fallback por mapa, atleta simultaneamente ausente e com rating, regra ausente e série duplicada. Alterar detalhes de mapa não afeta resultado. Nota genuína zero de quem atuou continua válida e desvaloriza normalmente.

Limites: banco embutido PostgreSQL18.6, não Supabase gerenciado/PostgreSQL16; duas FKs para Auth e o trigger externo de notificação do portal não foram reproduzidos. Não criamos contas, permissões ou tokens. RLS, Auth e concorrência multiconexão não foram ensaiados. Triggers internos foram criados, sem acionar alterações em times reais.

## Implementação local

- Migração preparada: `supabase/migrations/20261020141313_fantasy_official_series_rating_and_r1_correction.sql`, criada pelo CLI. Atualiza8funções privadas existentes e adiciona1helper SECURITY INVOKER privado, com EXECUTE revogado de PUBLIC/anon/authenticated; sem ampliar permissões ou alterar dados/contas.
- Importador exige `rating_rule: faceit-series-v1`, origem oficial, uma série por atleta e cobertura de todos os oficiais por rating ou ausência administrativa. Mapas não alimentam `means`.
- Ausência fica em `absent_players` com `player_key` e `reason`, sem rating. `preview`/`next_price` já congelam preço com NULL; `coalesce` de pontuação mantém zero.
- Parcial antiga por mapas é preservada, mas deixa de ser fonte ativa sob o contrato novo. O staging aceita subconjuntos de MD2 concluídas; somente a homologação exige todos os confrontos. A confirmação de início aceita o contrato novo com horário de conclusão observado e hash da evidência, mantendo compatibilidade com confirmações legadas. Contratos subset/finalgate/replay/liberação foram comprovados em banco exclusivamente sintético. Nenhum staging ou confirmação real foi alterado.
- Engine, ajuda administrativa, regras públicas, snapshot de observações e adaptador de prévia usam somente agregado oficial. Assets versionados regenerados, mantendo versões antigas.
- Spec e economia atualizadas. 52testes direcionados passaram, incluindo modelos, prévia, cliente e assets. `git diff --check` passou.

## Backup protegido e evidência

Pasta: `/Users/paulolazarini/Documents/Codex/2026-10-20/task-6/private-backups`,0700; arquivos0600. Captura consistente em13:32:53.538451Z,18tabelas fantasy e33definições de funções, sem Auth/admins, chaves ou tokens. Metadata complementar de constraints/índices/triggers é somente leitura.

Payload novo: `official-series-payload.json`, SHA256 `05d7292b2369391f2253f025ecda7d5b7217326b150b319869f05353ddfe96e0`. Dados por mapa permanecem em `map_details`;29registros de série e1ausência explícita. Relatório privado: `official-series-dry-run.json`. Manifesto de arquivos: `SHA256SUMS.json`.

Fontes oficiais completas lidas da Library: `libfile_d023436aecf481919444be664dd81159` (`ratings_reference.json`) e `libfile_9d82bd2ea4f88191ab118ab92db5c70a` (`audit_report.md`). Os29vínculos usam UUIDFACEIT já registrado, apelido/alias histórico exato, time e confronto; UUIDs individuais não são expostos pelo scoreboard. QGZERA excluído; rogeriN-xddd vinculado ao UUID de L1TTLE-xddd pela identidade histórica confirmada.

## Aplicação coordenada e rollback — NÃO EXECUTADOS

1. Parent confere este candidato, as decisões de série e ausência e os limites do ensaio. Atualizar backup/dry-run imediatamente antes, porque usuários continuam negociando na R2.
2. Sessão administrativa existente validada pelo servidor; nenhuma falsificação de auth.uid, conta ou grant. Abrir transação, lock_timeout curto e adquirir `fantasy_seasons CJ7 FOR UPDATE` — o mesmo lock das compras/vendas. Conferir R1FINALIZADAv1/lock1, R2ABERTA/lock0, deadline e fingerprints de dados/funções recém-capturados.
3. Aplicar corpos das8funções e o helper privado e chamar `public.fantasy_admin(correct,1,payload,chave,motivo)` na mesma transação. Ao compor a transação, não executar BEGIN/COMMIT internos do arquivo de migração. A chave deve ser estável e associada ao hash exato; reenvio com mesma request retorna o resultado salvo.
4. Antes de COMMIT, conferir R1v2 e os30preços,34scores,29registros oficiais esperados, ausência explícita preservada no import; versão1 intacta;33snapshots/165escolhas idênticos; mesmo elenco/slots/capitão, ledger e saldos; nenhuma purchase_reversal; R2/deadline intactos; recalculating=false. Qualquer divergência deve abortar com ROLLBACK. Não reabrir R1 nem simular negociações reais como teste.
5. Só após coordenação final: COMMIT, confirmar RPCs públicas Rodadas/Ranking e então publicar os assets preparados. Registrar migração e operação com o fluxo adotado pelo parent. Apostuca/picks permanecem fora do escopo.

Rollback pré-commit: transação completa. Rollback pós-commit: requer restaurar coordenadamente as8definições anteriores do backup e uma correção compensatória versionada com payloadv1 e chave nova, preservando todas as revisões e trocas posteriores; a regra antiga não aceita o candidato novo e a regra nova rejeita o payload por mapas. Portanto não tentar compensação v1 com funções novas. Nova prévia/backup e lock são obrigatórios. Restaurar corpos anteriores não restaura dados de Auth nem apaga histórico. Não fazer restauração integral de tabelas sobre transações R2 novas. O caminho pós-commit foi documentado por inspeção; não foi executado em times reais ou restaurados.

Reproduzir recuperação: `node scripts/pastola-series-recovery.mjs /pasta/protegida /tmp/pastola-recovery-runtime/node_modules/@electric-sql/pglite/dist/index.js`. O script é offline; só lê backup e grava diagnósticos privados, sem aplicar correções.

## Checkpoint integrado e aplicação coordenada

Stats integrado por cherry-pick do commit05c60e7 (commit integrado d2d5ee7). A revisão independente conferiu29agregados idênticos entre Stats/Pastola e preservação byte a byte de Rating Léo, demos e identidades.72testes direcionados locais passaram; revisão independente executou86testes e QAStats separado registrou355checks. A revisão SQL não encontrou bloqueio no candidato guardado após os ajustes de subset/confirmação. Também foi bloqueada a borda de inserir ausências em confrontos cancelados.

Backup renovado sob lock da season em14:03:02.097884UTC, salvo em `private-backups/preapply-140302`;18tabelas e funções eram exatamente iguais ao baseline anterior. Nova recuperação e dry-run concluídos, contagens derivadas dos dados e saldos de todos os participantes verificados. A aplicação exige fingerprints iguais sob o mesmo lock; qualquer negociação ou mudança interveniente aborta sem commit.

A sessão autenticada do MCP usa o operador PostgreSQL `postgres`, sem JWT de usuário. Para não impersonar `auth.uid()` nem criar credencial/permissão, o SQL protegido usa diretamente o núcleo existente `settle`/`reconcile_sales`, reproduzindo a sequência `correct` com chave/request estáveis, referência ao administrador existente da homologação original e executor `supabase-mcp/postgres` explícito. Esse caminho foi revisado independentemente. Corpos DDL e correção ficam em uma transação guardada; o rollback pré-commit cobre ambos. O SQL completo e a request ficam somente na pasta protegida, sem dados privados no Git.

QA local Pastola: regras de série/ausência conferidas em desktop1440 e mobile390, sem overflow, sem login e sem negociar em time real. Produção conferida ainda em dbd6d27/dpl_J2ncbFS2zvawffFpywZERA8FaiPu antes da aplicação. Publicação depende de guardas e verificação pós-banco.

## Banco aplicado e verificado — 20/10/2026

Migration `20261020141313_fantasy_official_series_rating_and_r1_correction` aplicada com sucesso. R1 FINALIZADAv2:29registros oficiais de série,30preços,34scores; Junge ratingNULL por ausência, zero pontos e preço14,4/variação0. R1v1 preservada. R2 continua ABERTA, prazo intacto. Fingerprints de snapshots/escolhas/rosters/slots/capitão, ledger, saldos, parcial anterior e confirmação de início permaneceram idênticos. Zero resets/reversões. O total de notificações continua1, sem novo evento. Helper privado não pode ser executado por anon/authenticated.

A primeira tentativa foi integralmente revertida por `actor NOT NULL` no audit log; conferidos R1v1,8logs,operationausente,helperausente e fingerprint de funções original. O ajuste de auditoria foi revisado independentemente: referência ao único administrador existente vinculado à homologação original, sem alterar auth.uid/JWT/conta/permissão; `detail.executor` identifica o MCP e `actor_reference` explica a referência. A segunda tentativa aplicou toda a transação.

O arquivo SQL de aplicação protegido guarda guardas, request idempotente, DDL e sequência settle/reconcile; não foi publicado no Git por conter comparações financeiras individuais. Manifestos e `post-apply-verification.json` permanecem na pasta protegida. A migração local foi alinhada à versão registrada no Supabase; o corpo versionado contém DDL e o recálculo de dados está documentado neste registro.
