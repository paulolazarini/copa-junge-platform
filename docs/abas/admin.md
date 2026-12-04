# Administração

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/admin`.

## Propósito

Orientar a consulta às rotinas administrativas existentes sem replicar credenciais ou políticas internas.

## Regras de produto confirmadas

Operações de resultado/homologação dependem de autorização validada no servidor. Cliente e documentação não concedem permissão nem podem editar diretamente pontuação, preço ou snapshot.

## Comportamento implementado na base consultada

`admin.html` e `modules/admin-access.js` existem. O gate visual confere o e-mail da sessão e de novo em `/auth/v1/user` (`modules/admin-access.js:8-34`). Isso não cria permissão de Pastola nem de Pick’em. Há três autorizações no servidor:

- Pick’em (seeds e classificação): e-mail do JWT igual a `admin@example.com` (`supabase/migrations/20261019210153_cj7_pickem_official_group_standings.sql:23-24`).
- Apostuca (contestação): o mesmo endereço em `auth.users.email`, e só com resultado `disputed` (`supabase/migrate-apostuca-results.sql:21-24` e `:169-170`).
- Pastola: linha em `fantasy_private.admins` ligada a `auth.uid()` (`supabase/migrate-fantasy-schema.sql:127-128`). E-mail exibido no cliente não autoriza. A UI só mostra o painel se o servidor devolver `is_admin` (`modules/fantasy-admin.js:5`).

Placar de mapa da classificação CJ7 não passa por nenhuma dessas portas: entra por edição de `modules/cj7-match-results.js`. Stats publica por commit do snapshot, sem papel no importador.

## Fontes e referências canônicas

- [admin.html](../../admin.html)
- [modules/admin-access.js](../../modules/admin-access.js)
- [modules/fantasy-admin.js](../../modules/fantasy-admin.js)
- [FANTASY_CJ7_SERVER.md](../../FANTASY_CJ7_SERVER.md)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Identificar domínio e operação e consultar a fonte canônica correspondente.
2. Reunir fonte oficial e prévia verificável antes da operação autorizada.
3. Usar somente o fluxo administrativo existente; conferir retorno e registrar revisão/resultado pelo mecanismo apropriado.

## Validações

Distinguir acesso negado, pendente, erro e sucesso confirmado. Para Pastola, conferir prévia/idempotência; para Stats, seguir os gates da release. Não executar mutações para validar esta documentação.

## Isolamento

Sem alteração de políticas, SQL, credenciais ou auth. Admin não permite misturar resultados de demos com FACEIT Rating da Pastola.

## Estados ausentes e pendências

Nenhuma homologação, alteração de permissão ou ação de produção foi realizada ou certificada nesta tarefa.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
