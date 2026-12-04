# Destaques

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=destaques`.

## Propósito

Apresentar líderes e prêmios estatísticos da temporada.

## Regras de produto confirmadas

Os destaques pertencem à temporada selecionada e devem respeitar a separação entre liga e Copa. A lista de premiações está na especificação; critérios executados precisam ser conferidos no módulo.

## Comportamento implementado na base consultada

`calculateAwards` prioriza atletas com 3 ou mais partidas; sem nenhum, usa todos. Calcula líderes de abates, ADR, HS, clutches, facas, aces, partidas e utilitárias. Quando o total medido falta, `modules/destaques.js:36-38` estima kills × partidas, dano como ADR × partidas × 22 e headshots com o HS% da fonte ou 40%. O reduce de artilheiro usa 15 kills se o campo falta (`:56-57`). Empate fica com o primeiro do array, porque a comparação é `>` estrito. Não usa Rating Léo. Essas constantes não são medição oficial; a decisão de exibi-las como prêmio está na [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [modules/destaques.js](../../modules/destaques.js)
- [dashboard.js](../../dashboard.js)
- [SPEC_DESENVOLVIMENTO.md](../../SPEC_DESENVOLVIMENTO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Selecionar a temporada e obter a mesma base de jogadores do Ranking.
2. Identificar quais métricas são totais medidos e quais foram estimadas pelo módulo.
3. Recalcular líderes com os critérios presentes e conferir empates e elegibilidade.
4. Registrar as limitações antes de divulgar qualquer prêmio como oficial.

## Validações

Revisar amostra mínima, lista vazia, empates e bases com campos ausentes; estimativas nunca comprovam desempenho medido.

## Isolamento

Não usar prêmios como bônus de pontos/valorização da Pastola ou como resultado do torneio.

## Estados ausentes e pendências

Amostra mínima e fórmulas de estimativa são implementação observada; não foram confirmadas como nova regra de produto. Reavaliar após integração de Stats sem extrapolar dados das demos.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
