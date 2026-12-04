# Hub CJ7

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=cj7&season=COPA_JUNGE_7`. O hub publicado é igual ao deste repositório.

## Propósito

Reunir equipes, agenda e acesso às análises da CJ7.

## Regras de produto confirmadas

Seis equipes, 30 oficiais e agenda seguem CJ7_COMPETICAO. Confrontos agendados não são resultados. PR e análises não decidem desempates oficiais.

## Comportamento implementado na base consultada

`cj7-hub.js` contém os seis nomes de escudo, a agenda das cinco rodadas MD2 e os cartões de semi e final em MD3 (`semifinal1`, `semifinal2`, `final`), mais os atalhos. Análises usam módulos próprios. Os placares de grupos (MD2) e de playoffs (MD3, até 3 mapas) vêm de `modules/cj7-match-results.js`. Nomes, clipes, desempate e fuso do seletor estão em [Times](times.md), [Partidas & Clipes](matches.md) e [Classificação & Playoffs](grupos-playoffs.md).

## Fontes e referências canônicas

- [modules/cj7-hub.js](../../modules/cj7-hub.js)
- [modules/cj7-agenda-odds.js](../../modules/cj7-agenda-odds.js)
- [modules/cj7-community-odds.mjs](../../modules/cj7-community-odds.mjs)
- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Conferir agenda e elencos na fonte canônica da competição.
2. Associar links de partidas apenas com match/mapa/time verificados.
3. Revisar agenda e análises após atualização da fonte; distinguir previsão de resultado.
4. Registrar pendências e revisar este documento após integração da release.

## Validações

Conferir seis times, cinco rodadas de grupos, semana sem rodada em 02/11, semis e final. Usar suítes `cj7-community-odds`, `cj7-team-analysis` e `cj7-matchup-analysis` quando houver mudança funcional.

## Isolamento

Agenda/análises não escrevem resultados de Stats ou Pastola e não contaminam temporadas da liga.

## Estados ausentes e pendências

Links/resultados atuais de produção não foram apurados aqui. Reconciliar com o trabalho de agenda em andamento na integração; não sobrescrever trabalho paralelo.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
