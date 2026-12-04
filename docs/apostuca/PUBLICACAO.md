# Publicação Apostuca — CJ7

Registro operacional da versão preparada sobre `77e8db12d0d650795e1cdf148b0120ac25f5a9fe` (main aprovado). Os documentos anteriores registram fases históricas de proposta/revisão; este arquivo acompanha a publicação autorizada pelo usuário.

## Destino e escopo

- Site: https://copajunge.games/apostuca
- Supabase: `simulador-cj7`, ref `ofutztjbepyurgcvhegn`, o mesmo configurado publicamente na Pastola.
- A configuração de Apostuca reutiliza somente URL e chave publicável existentes. Nenhuma credencial nova nem chave secreta.
- Migração `apostuca_proposal_registry` aplicada com sucesso, flag inicialmente fechada. Sete tabelas privadas com RLS; nenhum privilégio direto SELECT/INSERT/UPDATE/DELETE para anon/authenticated. Mutação RPC somente autenticada. Interface pública SECURITY INVOKER.
- Agenda: exclusivamente `CJ7_GROUP_MATCHES` já publicado; apenas partidas futuras, dois resultados de vitória, fechamento um minuto antes do horário oficial. Carga idempotente em `supabase/seed-apostuca-cj7-schedule.sql`. Nenhuma importação FACEIT.
- Nenhuma proposta, contraproposta, conta ou aceite de QA em produção. Fluxos completos exercitados somente em dados sintéticos locais.

## Verificação

- 78 testes passaram nesta base de publicação, incluindo o banco PostgreSQL descartável, corridas de aceite, idempotência, RLS, autenticação, navegação e Pick’em.
- Sete cenários HTTP reais passaram novamente em gateway Docker local descartável (GoTrue/PostgREST/Kong/PostgreSQL). Containers de teste removidos.
- Agenda validada duas vezes em banco local: 13 partidas futuras, carga idempotente e prazo exatamente um minuto antes do início.
- Advisor de segurança após migração: somente avisos INFO da feature para RLS sem policies em settings/matches. Intencional: tabelas administrativas sem acesso direto; negar tudo é o comportamento desejado. Não se abriu SELECT para silenciar o aviso. [Referência do advisor](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
- Matriz visual sintética 320/390/768/1280 e evidências de gateway em arquivos adjacentes. Medidas locais de Web Vitals não representam métricas de produção.

## Rastreabilidade e rollback

SHA256 da migração: `edb69cfcb6f9a8a8149899ed9d5dc13756444b168623bce02fbd5799221ebd35`.

Após deploy confirmado, ativar `apostuca_private.settings.enabled=true`; registrar o SHA do código e resultado de validações públicas no comprovante de publicação. Rollback: fechar a flag e restaurar o deploy anterior; preservar registros, termos e auditoria. Não apagar schema nem reverter acordos aceitos.
