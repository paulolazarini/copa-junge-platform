# Suporte — provisionamento pendente de review

Esta configuração é versionada para o projeto Supabase existente. Não há valores de segredo neste arquivo. Aplicar somente depois da revisão de segurança e aprovação do Maestro.

## Migration e bucket

1. No provisionamento CJ-001, a migration já foi aplicada ao projeto `ofutztjbepyurgcvhegn` pelo MCP como versão `20261021001743`, nome `support_tickets`. Para reconciliar o histórico local, este repositório usa `migrations/20261021001743_support_tickets.sql`; o nome anterior era `20261020230615_support_tickets.sql`. Os bytes SQL foram preservados exatamente (SHA-256 `799a354ffc6e8ec5ab2778c4512ae2f8eb6d9b2f6c30336c2aeddebf57aa1a9a`). Não reaplicar no projeto CJ-001. Em outros ambientes, aplicar somente após aprovação explícita.
2. Criar/atualizar o bucket pela Storage API conforme `support-evidence.bucket.json`; confirmar `public=false`, limite de 10.000.000 bytes e a allowlist do arquivo. Não escrever em `storage.buckets`/`storage.objects` por SQL.
3. Confirmar que não há policies amplas em `storage.objects` que deem acesso público ao bucket `support-evidence`. A migration não cria policy de Storage para usuários finais.

## Edge Functions

Publicar `support-ticket` e `support-cleanup` com `verify_jwt=false` conforme `config.toml`. O endpoint público exige a publishable/anon key do projeto e valida qualquer JWT de usuário através do Auth; o cleanup exige `SUPPORT_CLEANUP_KEY` dedicado.

Configurar segredos de runtime sem copiá-los para o repositório:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEYS` (dicionário JSON oficial do runtime, aceita todas as chaves públicas configuradas) ou `SUPABASE_PUBLISHABLE_KEY`/`SUPABASE_ANON_KEY` legadas
- `SUPABASE_SECRET_KEYS` (dicionário JSON oficial do runtime; use a entrada `default` quando houver mais de uma) ou `SUPABASE_SERVICE_ROLE_KEY` legado; somente Edge
- `SUPPORT_CLEANUP_KEY` (separado da chave administrativa, aleatório e com pelo menos 32 bytes de entropia)
- `SUPPORT_ALLOWED_ORIGINS`: lista separada por vírgula de origens HTTPS exatas do preview aprovado. Produção e loopback local conhecido já têm allowlist no código; não liberar curingas `*.vercel.app`.

Para a chave administrativa, o runtime envia a chave nova `sb_secret_` somente em `apikey`; não a copie para `Authorization`. A chave legada `SUPABASE_SERVICE_ROLE_KEY` (JWT `service_role`) segue em `apikey` e `Authorization: Bearer`. O frontend sempre envia apenas a chave pública em `apikey` e o JWT de usuário, quando houver, em `Authorization`.

## Limpeza agendada

Habilitar `pg_cron`, `pg_net` e Vault apenas se já disponíveis no plano/projeto e após aprovação. Guardar estes valores no Vault através do fluxo seguro do dashboard: `support_project_url`, `support_project_apikey` (chave publishable/anon) e `support_cleanup_key` (segredo aleatório dedicado). Criar o job de 15 minutos com o padrão abaixo; os valores ficam no Vault e o job envia a chave pública mais o cabeçalho de limpeza. Não gravar credenciais diretamente no SQL/migration ou em histórico de comandos.

```sql
select cron.schedule(
  'support-cleanup-every-15m',
  '*/15 * * * *',
  $job$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'support_project_url') || '/functions/v1/support-cleanup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'support_project_apikey'),
      'x-support-cleanup-key', (select decrypted_secret from vault.decrypted_secrets where name = 'support_cleanup_key')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $job$
);
```

Confirme a disponibilidade de extensões antes de ativar o job. O lote fixo de 25 reservas limita o tempo por execução. Confira retenção de requisições e respostas do `pg_net` antes de habilitar o segredo de limpeza.

O handler remove somente objetos de reservas `open/cleaning` cujo `purge_after` passou, conferindo que não há ticket concluído; depois mantém o tombstone até `delete_after` (24 h desde a reserva) e remove janelas de quota vencidas. Se API/Storage falhar, a reserva fica em `cleaning` para nova tentativa. Sem cron/Vault ativo, reservas expiradas permanecem no bucket e o aceite de limpeza segue bloqueado.

## Gates reais ainda necessários

Aplicação da migration, configuração do bucket, deploy das duas funções, criação do segredo/job Vault/Cron, fixture autenticada, preview, quotas e teste real de cinco uploads de 10 MB. Não executar esses passos antes de review sensível independente.

Referências oficiais: [tabelas novas e grants de Data API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically), [bucket privado](https://supabase.com/docs/guides/storage/buckets/fundamentals), [upload assinado](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl), [agendamento de Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions).
