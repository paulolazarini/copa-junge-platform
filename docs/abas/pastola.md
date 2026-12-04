# Pastola

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy`.

## Propósito

Orientar atualização do fantasy CJ7 e suas seis áreas reais.

## Regras de produto confirmadas

Pastola usa exclusivamente link de partida e FACEIT Rating homologado para pontos e valorização por rodada. Demos, Rating Léo e KAST não entram nessas contas. Preço inicial segue exclusivamente simulatorPR e economia v3; isso é distinto da valorização após rodadas. Cinco jogadores, um capitão 2× nos pontos; sem bônus por vitória, pote, PR ou popularidade.

## Comportamento implementado na base consultada

A rota possui Meu Time, Mercado, Rodadas, Ranking, Mais escalados e Regras. Cliente, engine e serviço são separados. O ciclo da rodada é ABERTA → FECHADA → EM_APURACAO → FINALIZADA. O seed deixa as rodadas fechadas até a abertura administrativa. Em 21/10/2026 a leitura pública mostrou a rodada 1 `FINALIZADA` na versão 2, a rodada 2 `ABERTA` com deadline `2026-10-25T21:30:00Z` (18:30 em Brasília, 30 minutos antes do primeiro jogo das 19h) e as rodadas 3 a 7 ainda `FECHADA`.

A soma vigente é `round(sum(coalesce(rating, 0) × (2 se capitão, senão 1)), 4)` em `supabase/migrations/20261013031854_fantasy_initial_balance_80.sql:45-47`. Não há bônus de vitória, pote, PR ou popularidade. O capitão não entra em `next_price`. Rating null congela o preço (`supabase/migrate-fantasy-schema.sql:120`) e entra como 0 nessa soma. Saldo inicial 90, com check `initial_balance = 90` (`supabase/migrations/20261013120000_fantasy_pricing_coefficient_90_reset.sql:117-118`). Preço inicial: `round(least(50, greatest(6, 12 + 52.7 × (0.111962 + 0.893872 × PR − 0.8)²)), 1)`. Manutenção e variação estão na mesma função `next_price` (alta limitada a `min(1,5; 15% de P)`, baixa a `min(1,5; 10% de P)`).

O importador vigente exige `rating_rule = faceit-series-v1`, granularidade `serie`, `map` null e o rating de “Todos os mapas”; `means()` devolve esse valor e não tira média dos mapas (`supabase/migrations/20261020141313_fantasy_official_series_rating_and_r1_correction.sql:12-72`). Amostra de preço da R1 versão 2 conferida na leitura pública: `_hotz` 12,6 com rating 0,92 vai a 12,7; `bobz1k4hs` 28 com 1,28 vai a 27,7; `jungee-` com rating null permanece 14,4.

O texto da tela ainda fala em faixa 0–3, patrimônio corrente e revelação das escalações alheias após o lock. O servidor e a leitura de 21/10 fazem outra coisa. Decisões: [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [FANTASY_CJ7_SERVER.md](../../FANTASY_CJ7_SERVER.md)
- [modules/fantasy.js](../../modules/fantasy.js)
- [modules/fantasy-engine.mjs](../../modules/fantasy-engine.mjs)
- [services/fantasy.js](../../services/fantasy.js)
- [fantasy/index.html](../../fantasy/index.html)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Obter link FACEIT e rating oficial por jogador, com rodada/confronto/mapa ou série identificados.
2. Usar o importador administrativo existente; declarar granularidade, impedir dupla contagem de mapa e rating consolidado da mesma série.
3. Validar participantes, números e confronto, conferir prévia de média, pontos, capitão, preços e patrimônio.
4. Homologar apenas pelo fluxo servidor autorizado e idempotente, após todos os confrontos resolvidos. Correção exige motivo e recálculo das rodadas dependentes.
5. Revisar áreas de Rodadas/Ranking e registrar fonte e versão da homologação. Não executado nesta tarefa de documentação.

## Validações

Conferir saldo 90, capitão 2× só nos pontos, deadline de 30 minutos no `clock_timestamp()` do servidor e preço congelado com rating null. A faixa 0–3 está no texto da tela e não é checada em `configure`. Fórmulas completas ficam na spec/economia; suítes em `tests/fantasy-engine.test.mjs`, `tests/fantasy-client.test.mjs` e `tests/fantasy-analysis.test.mjs`.

## Isolamento

Sem leitura ou efeito de overlay Demo/Rating Léo/KAST na economia. Agregados públicos não expõem dados privados da conta. Fluxos de apostadores e dados estatísticos permanecem separados.

## Estados ausentes e pendências

Contrato de campo/granularidade FACEIT real requer confirmação por importação; ausência de rating não autoriza substituição por Rating Léo. Spec aprovada e ensaios locais não certificam homologação ou abertura atual em produção.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
