# Perfil e diretório de jogadores

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/player; /player/[id]`.

## Propósito

Localizar atletas e consultar perfil/histórico.

## Regras de produto confirmadas

Usar identidades e aliases confirmados, preservando IDs estáveis. Cadastro oficial não implica participação. Para Stats CJ7, Junge sem participação e completes sem projeção pública seguem [Stats](stats.md).

## Comportamento implementado na base consultada

Diretório e perfil usam módulos dedicados, identidades locais e histórico; há abertura por modal em outras telas. Os campos dependem da base carregada. Quando a fonte anual falta, `modules/player-profile.js:71-86` preenche partidas, vitórias, pontos, rating (`simulatorPR / 60` ou 1,05), K/D 1,0 e ADR 75. O hero chama o número de “Rating HLTV” e, sem valor, mostra `1.00` (`:217-219`). Isso não é o Rating Léo de `/stats`. A regra confirmada de manter ausência continua valendo como decisão de produto; o código hoje faz o preenchimento. Ver [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [player/index.html](../../player/index.html)
- [modules/player-directory.js](../../modules/player-directory.js)
- [modules/player-profile.js](../../modules/player-profile.js)
- [data/player-identities.json](../../data/player-identities.json)
- [services/copa-history.js](../../services/copa-history.js)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Resolver identidade pelo cadastro estável e confirmar temporada.
2. Conferir fontes de perfil, histórico e métricas antes de associar aliases.
3. Atualizar pelo registro responsável sem criar atleta duplicado; manter nulos com motivo.
4. Revisar diretório, URL individual e modal após a atualização.

## Validações

Usar `tests/test-player-directory.mjs` e suítes `player-auth-wiring` em mudança funcional; conferir apelidos equivalentes, identidade ausente e histórico sem participação.

## Isolamento

Perfil público não expõe credenciais, dados privados ou registros técnicos de completes. Login não altera desempenho esportivo.

## Estados ausentes e pendências

Sem identidade resolvida ou fonte de métrica, manter ausência. Um rótulo genérico Rating não comprova Rating Léo ou HLTV.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
