# Campinho público no Ranking

Escopo autorizado: cinco atletas e capitão do snapshot congelado, para qualquer visitante somente após mercado efetivamente fechado e início confirmado. Não publica rascunhos, IDs internos, email, valores da escalação ou novas pontuações. A migração por si só não cria confirmação: aplicação, confirmação administrativa e publicação do frontend são etapas separadas.

## Contrato e proteção no servidor

`public.fantasy_public_lineup(p_round integer,p_username text)` é uma RPC de leitura, sem sessão, consultada ao expandir uma linha. Username é o nome público já presente no Ranking; nenhuma identidade interna entra na API. Resposta: schema/edição, rodada corrente, username, horário do servidor, expiração, status e `players` nulo ou cinco objetos `{nickname,real_team,is_captain}`. Exige cinco atletas distintos e um capitão. Nunca consulta `fantasy_rosters` para reconstruir outra escalação.

A projeção privada exige, na mesma leitura:

- Rodada corrente CJ7, status FECHADA/EM_APURACAO/FINALIZADA, lock_version positivo, locked_at válido e deadline cumprido nesse fechamento.
- Confirmação privada que corresponda exatamente a round/lock_version/locked_at, ligada ao hash da coleta revisada existente.
- Evidência temporal real: uma MD2 completa revisada com `finishedAt` posterior ao fechamento e anterior à coleta. Isso comprova jogo já disputado; não é registrado como horário exato de início.
- Snapshot da mesma rodada e lock vigente, cinco atletas distintos e um capitão. Sem snapshot ou snapshot inválido: `players:null`.

O trigger invalida a confirmação ao reabrir, trocar lock/locked_at ou reagendar. Restaurar os campos não restaura a confirmação. Outra rodada ou confirmação sem fonte válida não libera dados. A migração cria somente tabela/helper privados, trigger de invalidação e RPC pública de leitura; sem grants de leitura nas tabelas protegidas, sem política RLS nova e sem escrita em pontos/preços/escalações/fechamento.

## Fonte de início e confirmação restrita

Não existe campo de início real confirmado no servidor atual. `fantasy_rounds.first_game_at` é agenda, usada também no deadline. Não é usado para afirmar que uma partida começou.

Há uma coleta privada revisada, R1/revisão 1/hash `d096dccb8deea23a74678ddc13caebe5`, com duas MD2 completas. Em 19/10/2026 às 20:34:48 UTC, ambas as fontes retornaram 200, dois mapas e dez participantes por mapa, com SHA256 idêntico ao snapshot revisado:

- [R1-1 · Sem Xocah × Gnus](https://www.statscj.com/api/faceit/match/1-53532e21-cdad-42ab-9d65-acabe3c08549/stats): `finishedAt=1792366802`.
- [R1-2 · Pina × Natus](https://www.statscj.com/api/faceit/match/1-60e17d36-0e3a-40d2-af02-0cfee29302d5/stats): `finishedAt=1792375005`.

A conclusão R1-1 corresponde a `2026-10-18T23:40:02Z` (SHA256 `0573dd1ea0779956403c9d5ed89fb3cd68d80f8c3977b5f0db9b3c67cffa9532`); R1-2, a `2026-10-19T01:56:45Z` (SHA256 `b9e2c7c70da245fbffc073f0d6154aa57685732fbf2b1de325b081b5b5b3007d`). Ambas seguem o lock R1 observado em leitura (`2026-10-18T21:30:15.410008Z`, versão 1). Esses valores precisam ser conferidos novamente no momento da liberação. `observed_finished_at` guarda conclusão; `confirmed_at` é gerado pelo servidor na confirmação administrativa. Nenhum deles representa o instante real de início.

Após liberação da fila e aplicação revisada da migração, operador confiável pode revalidar fonte/hash, lock vigente e então chamar **pelo SQL administrativo oficial**, nunca no browser:

```sql
select fantasy_private.confirm_lineup_start(1,1,'R1-1');
```

A função não recebe horário arbitrário: extrai a evidência da coleta privada revisada, confere fonte, SHA256, checksum, confronto da rodada e conclusão posterior ao lock. Não é executável por anon/authenticated, é idempotente para a mesma confirmação e rejeita conflitos. A migração não chama essa função, não cria confirmação prévia e deixa o endpoint bloqueado por padrão. Rodadas futuras permanecem bloqueadas enquanto não houver fonte revisada aceita para aquela rodada; o staging atual aceita somente R1. Não há promessa de tracking automático ou liberação baseada em agenda.

## Caminho legado fechado

`fantasy_private.state()` já retornava escalações de todos após o fechamento. O pacote restringe esse caminho também: mantém o snapshot privado do próprio usuário e exige a mesma confirmação para terceiros, com validação de cinco atletas/capitão. Mantém cálculos, histórico, preços, agregados e chamadas de negociação existentes. A função em produção foi lida sem executá-la e seu corpo correspondeu à base: MD5 `675da89ecf341645d90ef16a5722d600`.

A migração verifica esse hash (ou o hash da própria versão já corrigida) antes de substituir a função. Mudança concorrente interrompe a transação para revisão; não sobrescreve silenciosamente outra versão.

## Frontend e cache

Usa `cj-disclosure`/`controlChevron()` do componente compartilhado da sessão Stats. A setinha fica em botão nativo na última coluna da linha do participante, sem link aninhado; aria-expanded/controls, foco e Enter/Espaço ficam disponíveis. A expansão é inline na mesma tabela, sem modal ou mudança de rota. O acionador permanece visível à direita no mobile durante a rolagem local. Campo reaproveita classes/desenho/fotos do Meu time, apenas leitura, com capitão marcado textualmente. Posições dos atletas no desenho são visuais: snapshot não armazena posições táticas.

Somente uma expansão por vez. Cada abertura faz GET novo sem credenciais, `cache:no-store`; RPC adiciona Cache-Control no-store e Pragma no-cache. Payload expira em 30 segundos. Frontend rejeita resposta velha, rodada/nome divergentes e campos extras; descarta respostas em voo e remove picks do DOM ao recolher, atualizar, trocar modo/área, ocultar página ou expirar. Não grava em storage. Ordenação preserva o participante expandido e posições canônicas. Conteúdo já recebido não pode ser revogado retroativamente; a reabertura bloqueia novas leituras, e a tela remove a projeção no próximo refresh/expiração (máximo 30s).

Tabela mantém rolagem local do componente compartilhado; campo expandido cabe na viewport. Novos seletores são somente fantasy-ranking-pitch-*; não alteram headers, select.input, botões laranja ou navegação.

## Verificação e liberação

1. Integrar sobre main publicado com controles compartilhados (20f8514 ou sucessor); não reaplicar o cherry-pick local 86e573a/commit original 44d66b6.
2. Executar suítes com `--test-concurrency=1` para evitar o limite SysV do macOS. A suíte de 144 testes passou; advisor PostgreSQL local sem achados e revisão independente sem bloqueio. Após liberação coordenada de capacidade SysV, os sete testes finais de banco/frontend passaram novamente, inclusive prova temporal inválida, reaplicação da migração e equivalência do estado legado. Cada cluster foi encerrado em finally. Os 16 testes de frontend/controles também passaram após o rebase sobre main20f8514. Não há revalidação pendente.
3. QA browser sintético: Enter abre/recolhe com foco preservado; cinco fotos locais/capitão; axe zero violações (somente select.input com contraste automatizado inconclusivo). Sem overflow do documento em 320/390/820/1440. Em 320 e 390, scroll horizontal está somente na tabela. Testes unitários cobrem respostas atrasadas/expiradas e invalidação por modo/área/visibility.
4. Aguardar liberação explícita da fila (Apostuca prioritário). Conferir main e definição de state() novamente, guardar fingerprints oficiais e aplicar somente a nova migração via MCP oficial. Se incerto, conferir histórico/definições antes de repetir.
5. Conferir GET anônimo ainda bloqueado antes da confirmação; revalidar fontes reais e registrar a confirmação privada da R1. Verificar cinco atletas/capitão contra snapshot sem expor IDs. Repetir fingerprints e advisor de produção. Publicar frontend somente após autorização e integração dos demais commits.
6. Rollback de exposição: remover a confirmação privada pelo operador confiável bloqueia novas leituras; preservar a restrição do caminho legado. Não reverter a proteção retornando à exposição anterior sem início confirmado.

Arquivos principais: `20261019202921_fantasy_public_frozen_lineup.sql`, `fantasy-ranking-pitch.mjs`, `fantasy-user-ranking.mjs`, `services/fantasy-public.js`. Testes: `fantasy-public-lineup-db.test.mjs`, `fantasy-ranking-pitch.test.mjs`, fixture GET-only `fantasy-lineup-browser.mjs`. Evidências sintéticas em `/tmp/pastola-public-lineup-{desktop,320,390,820}.png` e `/tmp/pastola-public-lineup-a11y.json`.

## Leitura pública — 21/10/2026

`fantasy_private.public_frozen_lineup` escolhe uma única rodada corrente e só libera o campinho se `p_round` for o número dessa rodada (`supabase/migrations/20261019202921_fantasy_public_frozen_lineup.sql:75-79`). A resposta devolve o número da rodada corrente, não o número pedido (`:90`). Com a rodada 2 `ABERTA`, o GET anônimo de JECAO e de Sanperr na rodada 1 respondeu `status: unavailable`, `players: null` e `round_number: 2`. A conferência de 19/10, com 33 escalações da R1 disponíveis, não se repete enquanto a corrente deixa de ser a R1. A decisão está em [auditoria-regras-2026-10-21.md](../auditoria-regras-2026-10-21.md).

## Aplicação em produção — 19/10/2026

Migração aplicada pelo MCP oficial como `20261019205243`. GET anônimo antes da confirmação retornou indisponível/players:null para R1 e R2, com Cache-Control no-store. Confirmação administrativa da R1 registrada às `20:54:25.625084 UTC`, vinculada ao lock 1 de `2026-10-18T21:30:15.410008Z`, revisão 1/hash d096dccb8deea23a74678ddc13caebe5 e conclusão R1-1. Fontes revalidadas às20:50:35 UTC: ambas200 e SHA256 iguais. Nenhum horário real de início foi inventado.

Conferência após confirmação: 34 participantes, 33 escalações disponíveis, uma indisponível, zero divergências contra os snapshots congelados, zero exposição para participante sem snapshot, R2 bloqueada e somente uma confirmação. Fingerprints de rodadas, preços, scores, resultados, times, rosters, snapshots e snapshot_players permanecem iguais; contagens33/165/167. Advisor sem novos WARN/ERROR; novo INFO de RLS sem políticas na tabela privada de confirmações é intencional (sem SELECT anon/authenticated). Achados anteriores de Pick’em/rls_auto_enable/proteção de senhas seguem fora desta release. Reabertura/reagendamento foram exercitados em PostgreSQL descartável; em produção conferiu-se a instalação do trigger sem modificar rodadas reais.
