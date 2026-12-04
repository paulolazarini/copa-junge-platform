# Simulador CJ7

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=draft&season=COPA_JUNGE_7`.

## Propósito

Experimentar escolhas de draft sem modificar a formação oficial.

## Regras de produto confirmadas

Simulação e Tendências da comunidade pertencem à CJ7. Elencos homologados são os de CJ7_COMPETICAO, inclusive potes repetidos; a composição do simulador não redefine o pós-draft oficial.

## Comportamento implementado na base consultada

`initDraft` aceita ordem manual válida ou sorteio sem reposição. São quatro rodadas: Pote 1, Pote 5, depois Potão 2–4 duas vezes. A partir da segunda rodada, `startTurn` ordena por menor soma de PR a três casas (`index.html:767-776`). Há undo, reinício, validação e compartilhamento de resultado.

O diálogo diz que o sorteio da rodada 1 favorece os menores PRs (`index.html:588`). O peso usado é a tabela fixa `drawWeight` (`index.html:625-631`), soma 99,9, em `:745-753`. imb4 (PR 1,103) tem 21,7; JubalecsTTV (1,146), daftzera (1,127) e LBasqueira (1,138) têm 17,4; umone1 (1,154) e iAgoLas (1,140) têm 13,0. iAgoLas tem PR menor que JubalecsTTV e o mesmo peso de umone1. A decisão está na [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [index.html](../../index.html)
- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [FEATURES.md](../../FEATURES.md)
- [SPEC_DESENVOLVIMENTO.md](../../SPEC_DESENVOLVIMENTO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Conferir roster, potes e PR da base antes de iniciar uma simulação.
2. Escolher ordem manual completa ou sorteio e seguir os potes de cada rodada.
3. Revisar seis times e 24 escolhas sem duplicação; conferir resultado compartilhado.
4. Ao mudar regras futuramente, revisar funções e testes do draft e atualizar este guia sem alterar os elencos oficiais por consequência.

## Validações

Conferir permutação de seis capitães, bloqueios de pote, unicidade, undo/restauração e link compartilhado. A menção antiga a snake draft na spec não descreve o algoritmo atual.

## Isolamento

Resultados simulados não são classificação, previsão certificada, resultado FACEIT ou escalação da Pastola.

## Estados ausentes e pendências

A política de sorteio/ordem é comportamento observado, sem nova aprovação de produto nesta tarefa. Não repetir pedidos antigos como regras vigentes.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
