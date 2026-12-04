# Conta e preferências

Última revisão: 21/10/2026. Código consultado: `b835344`. Superfície: `/conta; /preferencias`.

## Propósito

Consultar e atualizar preferências da própria conta pelos controles existentes.

## Regras de produto confirmadas

Autenticação usa modal compartilhado e identidade validada; dados privados de conta não pertencem às estatísticas públicas. Conteúdo público deve usar identificadores permitidos, sem emails privados.

## Comportamento implementado na base consultada

`conta/index.html` usa `modules/account.js`; `preferencias.html` é uma página existente. A navegação integra o estado da conta pelo serviço de sessão, separado do domínio esportivo. O username deste fluxo é metadata da própria conta, 2–24 caracteres Unicode, sem checagem de unicidade (`services/steam-signup-profile.mjs:3-6`, `modules/account.js`). Usuário sem `username` definido aparece como o trecho do e-mail antes do `@`; com `username` definido no Perfil (`raw_user_meta_data->>'username'`), o `username` vale em todos os lugares (Pick’em, rankings, Apostuca, barra global e `/conta`), sincronizado pela migration `supabase/migrations/20261021120000_cj7_pickem_account_username.sql`. O convite da Apostuca só considera `[[:alnum:]_.-]{2,24}` e descarta colisão sem distinguir maiúsculas (`supabase/migrate-apostuca-exclusive-invites.sql:41-45`). O username da Pastola é outro contrato: 3–24 de `[A-Za-z0-9_-]`, único em minúsculas. O e-mail aparece na própria página da conta. Ver também [Pick’ems](pickem.md).

## Fontes e referências canônicas

- [conta/index.html](../../conta/index.html)
- [preferencias.html](../../preferencias.html)
- [modules/account.js](../../modules/account.js)
- [modules/auth-modal.js](../../modules/auth-modal.js)
- [services/auth-session.js](../../services/auth-session.js)
- [Índice, precedência e contexto](README.md)

## Atualização passo a passo

1. Identificar o campo/preferência e verificar se é público ou privado.
2. Usar o formulário autorizado da própria conta e a autenticação compartilhada.
3. Conferir a persistência e a apresentação pública sem copiar dados privados para documentação.

## Validações

Em mudança funcional futura, usar suítes auth-session, auth-signup-metadata e player-auth-wiring; validar login ausente, falha e sessão encerrada.

## Isolamento

Documentação não modifica sessão, permissões ou credenciais. Fluxo Stats não pode criar efeito em conta/autenticação.

## Estados ausentes e pendências

Estado de conta e permissões de produção não foram consultados; não documentar detalhes privados ou internos de usuários.

Ao resolver uma pendência, registrar fonte, escopo, versão, evidência de validação e nova data de revisão. Não promover previsão, mock, especificação ou resultado local a dado oficial/publicado.
