# Pastola — Mercado

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=mercado`.

## Propósito

Consultar elegibilidade, preços, manutenção e negociações.

## Regras de produto confirmadas

Saldo inicial 90; preço inicial PR-only v3; limites e curvas na spec/economia. Sem reservas, posição obrigatória ou limite por time/pote. Eliminados saem após a última rodada elegível.

## Comportamento implementado na base consultada

A tabela oferece filtros, ordenação e compra/venda conforme mercado e elegibilidade. A compra recusa com `balance < cost` (`supabase/migrate-fantasy-market.sql:111`): o que se gasta é o saldo, não o patrimônio. Patrimônio é saldo mais a soma dos preços do elenco. Piso 6 e teto 50, uma casa decimal. `modules/fantasy-engine.mjs:17-18` ainda exporta `initialPrice()` com coeficiente 55; o preço gravado usa 52,7.

Eliminação é manual: exatamente dois times, só depois da rodada 5 ou 6 `FINALIZADA` e antes da próxima abrir. Vende por `price(jogador, rodada+1)` e marca `eligible = false` (`supabase/migrate-fantasy-settlement.sql:187-200`). Não há cálculo automático de 5º e 6º. Time eliminado numa rodada anterior sai do catálogo de popularidade da rodada exibida. Atleta de fora dos 30 cadastrados não entra no payload.

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Conferir rodada aberta, preço vigente, elegibilidade e orçamento antes da negociação.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Validar compra sem saldo, atleta já possuído, eliminação e deadline servidor; não inferir posições obrigatórias do layout em campo.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Adversário a confirmar e preço indisponível precisam de fonte; não estimar rating ou reajuste usando demos.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
