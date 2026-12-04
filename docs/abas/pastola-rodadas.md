# Pastola — Rodadas

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=rodadas`.

## Propósito

Acompanhar calendário, apuração e resultados homologados.

## Regras de produto confirmadas

São sete rodadas (cinco grupos, semis, final), sem pontos provisórios. Mercado fecha 30 minutos antes do primeiro confronto pelo horário do servidor; próxima abertura é administrativa.

## Comportamento implementado na base consultada

A área mostra status, resultados e o painel administrativo quando o servidor devolve `is_admin`. O relógio da tela acompanha `server_now` (`modules/fantasy.js:490`). A recusa de compra usa `clock_timestamp()` no Postgres. O badge “Últimos 30 minutos” é a última meia hora antes do deadline, cerca de 60 minutos antes do primeiro jogo (`modules/fantasy-countdown.mjs:44-50`). O corte oficial continua `first_game_at − 30 minutes`, com os horários do seed em offset −03 e a UI em `America/Sao_Paulo`.

Reagendar, antes do primeiro jogo e sem import `played`, reabre a rodada se já houve lock, empurra o `scheduled_at` de todos os confrontos pelo mesmo delta e não zera `lock_version` (`supabase/migrate-fantasy-settlement.sql:144-150`). O lock seguinte incrementa a versão. A confirmação do campinho é apagada (`supabase/migrations/20261019202921_fantasy_public_frozen_lineup.sql:45-51`). Import `played` impede reagendar. Rodada com `version > 1` mostra “Resultado corrigido” (`modules/fantasy.js:416`). A R1 pública está na versão 2.

`confirm_lineup_start`, no ramo `faceit-series-v1`, exige `map_details` de comprimento 2 (`supabase/migrations/20261020141313_fantasy_official_series_rating_and_r1_correction.sql:169-170`). A pontuação em si não verifica se a série é MD2. Não há status de W.O. Cancelado exige motivo de pelo menos 5 caracteres e listas vazias de records e ausentes.

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Conferir link/rating FACEIT, granularidade e prévia pelo procedimento geral da Pastola.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Validar todos os confrontos, snapshots, idempotência e recálculo encadeado nas correções.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Em apuração não é resultado final; cancelamento/sem mapa segue spec. Publicação/homologação não foi verificada nesta tarefa.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
