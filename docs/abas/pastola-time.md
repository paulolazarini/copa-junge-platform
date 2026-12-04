# Pastola — Meu Time

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/fantasy?area=time`.

## Propósito

Escalar cinco atletas e capitão e conferir saldo/patrimônio.

## Regras de produto confirmadas

Elenco incompleto ou sem capitão marca zero sem destruir saldo/elenco. Escalação válida anterior persiste, salvo vendas por eliminação. Snapshot fechado é imutável.

## Comportamento implementado na base consultada

Há modo campo/lista, compra/venda, seleção de capitão e compartilhamento. Antes do lock o card é prévia; depois usa o snapshot. O elenco aceita no máximo 5 vagas (`supabase/migrate-fantasy-market.sql:112-113`). Snapshot e pontuação exigem exatamente 5 jogadores e 1 capitão (`supabase/migrate-fantasy-snapshot-trigger-security.sql:12-16`). Menos que isso marca 0 e não apaga saldo nem elenco. Capitão pode ser limpo com `p_player` null antes do prazo (`supabase/migrate-fantasy-market.sql:136-138`); cinco jogadores sem capitão valem 0. A chave primária `(team_id, player_key)`, o slot único e o índice de um capitão estão em `supabase/migrate-fantasy-schema.sql:51-57`.

Quem edita é o dono autenticado, com a rodada `ABERTA` e `clock_timestamp()` antes do deadline. Não há ação de admin para mexer no elenco de outra conta. Entrada tardia, depois do deadline mesmo com `lock_version = 0`, grava `start_round` na próxima rodada, saldo 90 e zero ponto (`supabase/migrate-fantasy-late-entry.sql:12-16`). Se todas as rodadas estão `FINALIZADA`, `start_round` pode chegar a 8 e o time não entra em rodada nenhuma. Username: 3–24 caracteres `[A-Za-z0-9_-]`, único em minúsculas.

O selo da nota individual, quando a parcial traz `confirmed-absent` com rating diferente de 0, rejeita a fonte inteira (`modules/fantasy-pitch-round-score.mjs:12-13`). Rodada homologada com rating null mostra “Sem nota”. A soma do time continua com `coalesce` para 0. Ver [auditoria](../auditoria-regras-2026-10-21.md).

## Fontes e referências canônicas

- [fantasy/index.html](../../fantasy/index.html)
- [modules/fantasy.js](../../modules/fantasy.js)
- [FANTASY_CJ7_SPEC.md](../../FANTASY_CJ7_SPEC.md)
- [FANTASY_CJ7_ECONOMY.md](../../FANTASY_CJ7_ECONOMY.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Confirmar edição CJ7 e consultar o [procedimento geral da Pastola](pastola.md).
2. Revisar cinco atletas únicos, orçamento e capitão.
3. Revisar o resultado no estado correto da rodada e registrar evidência/fonte e nova revisão.

## Validações

Conferir persistência pelo servidor e distinguir rascunho, snapshot e ausência de time.

## Isolamento

Área restrita ao domínio Pastola. Demo, KAST e Rating Léo não alimentam pontos, valorização, homologação ou mercado. Expor somente informações públicas previstas.

## Estados ausentes e pendências

Login ausente, elenco incompleto ou snapshot não disponível não autorizam fabricar escalação.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
