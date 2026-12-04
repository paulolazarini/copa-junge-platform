# Tendências da comunidade

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=community&season=COPA_JUNGE_7`.

## Propósito

Resumir escolhas e formações das simulações da comunidade.

## Regras de produto confirmadas

`community` é uma visualização interna do Simulador CJ7, fixada em COPA_JUNGE_7. Não deve virar aba global nem tendências da CJ League.

## Comportamento implementado na base consultada

`loadStats` e `renderStats` em `index.html` leem simulações. A frequência é ocorrências divididas pelo total do escopo; total zero vira 0% (`index.html:1536-1537`). Empate no topo ganha o rótulo “Empatado no topo” (`index.html:1558` e `:1563`). Há controles de escopo e modo. O identificador interno `stats` dessa visualização não é o overlay de demos de `/stats`.

## Fontes e referências canônicas

- [index.html](../../index.html)
- [modules/portal-header.js](../../modules/portal-header.js)
- [dashboard.js](../../dashboard.js)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Entrar pelo controle interno do simulador e confirmar CJ7.
2. Atualizar a leitura de simulações pelo fluxo existente.
3. Conferir escopo, total e frequências, distinguindo amostra geral e filtros.
4. Revisar mensagens de erro/ausência e atualizar o guia quando o agregado mudar.

## Validações

Frequência = ocorrências / total do escopo; conferir total zero e empates no topo. Alternar para CJ League deve sair de community.

## Isolamento

Popularidade de draft não altera PR, classificação nem preço/pontos da Pastola. Não confundir com Mais escalados da Pastola.

## Estados ausentes e pendências

Sem simulações ou sem acesso ao serviço, mostrar ausência/erro; não gerar contagens. Para demos e Rating Léo, usar [Stats](stats.md).

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
