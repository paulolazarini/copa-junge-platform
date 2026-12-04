# Times

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/?tab=times&season=COPA_JUNGE_7; /times; /times/[id]; /confronto`.

## Propósito

Consultar os elencos oficiais e análises de equipes/confrontos.

## Regras de produto confirmadas

Roster e capitães da CJ7 seguem a fonte pós-draft; potes repetidos homologados são válidos. As rotas pertencem à Copa Junge e preservam a edição.

## Comportamento implementado na base consultada

A aba usa `renderTeamsInto` do hub. Os nomes públicos e os escudos estão em `modules/cj7-hub.js:11-18`: NATUS VINTCHERE, GNUS GLADIATORS, SEMXOCAH, REFLUXO, PINA e LUMINOIA, separados do capitão. `CJ7_COMPETICAO.md` ainda identifica a equipe pelo capitão. A rota dedicada usa `cj7-team-page` e os módulos de análise, associando o roster a estatísticas do Scout; contém estimativas de proveniência. A página exige exatamente cinco atletas e não valida pote único (`modules/cj7-team-page.js:193-198`). Potes repetidos do cadastro (L1TTLE-xddd e caiosergioo no 4; tohru_sc e dhigo92 no 3) passam. Não há vaga de reserva. O relógio do próximo confronto na página do time usa `America/Sao_Paulo`.

## Fontes e referências canônicas

- [modules/cj7-hub.js](../../modules/cj7-hub.js)
- [modules/cj7-team-page.js](../../modules/cj7-team-page.js)
- [modules/cj7-team-analysis.mjs](../../modules/cj7-team-analysis.mjs)
- [modules/cj7-matchup-analysis.mjs](../../modules/cj7-matchup-analysis.mjs)
- [times/index.html](../../times/index.html)
- [CJ7_COMPETICAO.md](../../CJ7_COMPETICAO.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Conferir ID da equipe e edição.
2. Reconciliar roster oficial antes de associar estatísticas do Scout.
3. Conferir período, origem e amostra das análises e do map pool.
4. Revisar página individual e confronto, preservando estados sem dados.

## Validações

Checar identidades/aliases, cinco atletas por equipe, links e rota inválida. Suítes: `tests/cj7-team-routing.test.mjs`, `tests/cj7-team-analysis.test.mjs`, `tests/cj7-matchup-analysis.test.mjs`.

## Isolamento

Estatísticas históricas não são participação atual; complete não substitui atleta no cadastro oficial. Overlay Demo deve preservar a visualização existente.

## Estados ausentes e pendências

A base não comprova novo agregado Demo por equipe. Se adicionado, exigir cobertura e player-rounds oficiais; não usar divisor fixo nem expor completes.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
