# Pastola — Ranking

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=ranking`.

## Propósito

Comparar desempenho dos times de fantasy.

## Regras de produto confirmadas

Ordenar pontos homologados decrescentes, depois patrimônio corrente decrescente; igualdade nos dois compartilha posição.

## Comportamento implementado na base consultada

A aba chama `loadFantasyPublicRanking` (`modules/fantasy-user-ranking.mjs:5`), que lê a RPC `fantasy_public_ranking` (`services/fantasy-public.js:26`). A posição oficial é `rank() over (order by points desc, patrimony desc nulls last)` (`supabase/migrations/20261019164654_fantasy_partial_user_ranking.sql:129`): empate nos dois critérios compartilha o número e o seguinte pula. Username não entra na posição; a ordem visual usa collator `pt-BR`. Pontos têm quatro casas e pastucas uma; a tela mostra duas. Dois totais diferentes na terceira casa podem aparecer iguais e não empatar.

Com a rodada ainda não `FINALIZADA`, o patrimônio usado na ordem é o congelado no snapshot, ou o da última rodada homologada (`:124-127`). Compras do mercado aberto não mudam essa ordem. `fantasy_private.state()` calcula saldo mais preço ao vivo e não alimenta esta aba. Em 21/10/2026, rodada 2 aberta e sem parcial: 34 times; JECAO 7,50 pontos e patrimônio 92,8 em 1º; Sanperr 7,38 e 93,9 em 2º; medz e Kgadoo empatam em 7,21 e ficam em 6º e 7º pelo patrimônio 91,7 e 91,5.

O campinho público só devolve jogadores quando a rodada corrente passou pelo gate de `lineup_round_released` (`supabase/migrations/20261019202921_fantasy_public_frozen_lineup.sql:75-93`). Pedir a rodada 1 enquanto a corrente é a 2 devolve `players: null`. A leitura de 21/10 confirmou isso para JECAO e Sanperr. O próprio usuário continua vendo o snapshot privado em `state()`.

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Conferir rodada/revisão homologada e origem do leaderboard antes de divulgar colocação.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Verificar empates, pontuação do capitão, participante tardio e totais após correção.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Sem rodada homologada não há pontuação nova a inventar; erro de serviço não autoriza ranking local definitivo.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
