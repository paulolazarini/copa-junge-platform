# Partidas & Clipes

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=matches`. O hub publicado da CJ7 é igual ao deste repositório.

## Propósito

Consultar partidas e clipes vinculados ao contexto competitivo.

## Regras de produto confirmadas

Clipes e salas precisam corresponder à partida e edição corretas. Estatística agregada ou exemplo de endpoint não comprova placar nem vínculo de clipe.

## Comportamento implementado na base consultada

Na CJ7, `modules/matches.js:499-501` chama `CJ7Hub.renderMatchesInto` e retorna. A agenda, o placar e o link da sala vêm de `modules/cj7-hub.js` e de `modules/cj7-match-results.js`. A galeria de highlights não monta nessa edição. Nas outras temporadas, `matches.js` mostra partidas e a galeria; clipe sem `matchId` não ganha link (`matches.js:195`). `match.html` é o detalhe de partida; fallback não atesta uma partida oficial da CJ7.

Uma série da fase de grupos só entra no placar se `status` é `completed`, os lados batem com a agenda e há exatamente dois mapas com inteiros não negativos e diferentes (`modules/cj7-match-results.js`). Para os playoffs (`semifinal1`, `semifinal2`, `final`), as séries são **MD3**: o validador aceita **2 ou 3 mapas** com placar decisivo de série (`2–0` ou `2–1`) e permite gravar os resultados via `recordPlayoffResult`/`recordResult`. Mapa empatado, quantidade inválida de mapas, placar negativo ou lados invertidos fazem a série inteira ser ignorada e a tela voltar a “Agendada”. Não há status de cancelada, remarcada ou W.O. O fechamento oficial da rodada (`officiallyClosedRounds`) só altera o rótulo. O seletor da rodada atual no hub interpreta o horário sem offset (`modules/cj7-hub.js`), no fuso do navegador.

## Fontes e referências canônicas

- [modules/matches.js](../../modules/matches.js)
- [match.html](../../match.html)
- [services/api.js](../../services/api.js)
- [DADOS_PENDENTES.md](../../DADOS_PENDENTES.md)
- [API_ENDPOINTS.md](../../API_ENDPOINTS.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Identificar edição, partida e mapas com seus links verificáveis.
2. Consultar resultados e clipes no fluxo existente.
3. Conferir placar, times, mapa, data e destino FACEIT de cada vínculo.
4. Manter indisponibilidade ou fallback identificado quando não houver correspondência; registrar fonte da correção.

## Validações

Verificar resultado versus agendamento, deduplicação de mapas e links de clipe; não tratar série MD2 como mapa único. `tests/faceit-dedup.test.cjs` cobre comportamento de deduplicação existente.

## Isolamento

A demo enviada após a partida alimenta o fluxo [Stats](stats.md); o link/rating FACEIT alimenta [Pastola](pastola.md). Um fluxo não substitui o outro.

## Estados ausentes e pendências

Disponibilidade de API, clipes e associação da CJ7 não foi verificada em produção nesta tarefa; listagens locais não comprovam publicação.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
