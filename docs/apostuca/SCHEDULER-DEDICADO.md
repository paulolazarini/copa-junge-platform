# Apostuca — scheduler com token dedicado, candidata OFF

Base atual4bc08c2 e roteiro de validação: VERIFICACAO-HOSPEDADA-OFF.md.

Substitui a proposta anterior de copiar service_role para Vault. Nenhuma credencial genérica Supabase será entregue ao cron. Este documento prevalece sobre menções históricas a service_role em outros relatórios.

## Implementação pronta

O endpoint **local** `POST https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-worker` agora é compatível com token dedicado. Ainda não está implantado. Usa `Authorization: Bearer` com token aleatório256bits, codificado em64caracteres hexadecimais minúsculos. Valida formato/tamanho e compara SHA256 em tempo constante. Espera somente APOSTUCA_EMAIL_WORKER_TOKEN; não usa service_role, anon, publishable ou JWT de usuário como fallback. Nenhum segredo foi gerado.

É autorização Bearer, não assinatura HMAC do worker. A chamada usa HTTPS; token não vai em query/body. O corpo e parâmetros não selecionam usuário, SQL, destinatário, remetente ou tamanho de lote. A única capacidade é disparar até3 itens previamente elegíveis, com leases/dedup/opt-in/rechecagens e resposta agregada, sem dados de usuários. Repetir uma chamada não é uma autorização para reenviar itens concluídos. Um token comprometido permite invocar essa operação e pode consumir cota; não autoriza endpoints genéricos, leitura de tabelas ou API Supabase. Rotação substitui somente token do worker/Vault, sem tocar Auth/SMTP/Resend.

verify_jwt=false nas duas funções novas continua exigindo autenticação própria. O callback separado `POST /functions/v1/apostuca-email-webhook` autentica por assinatura Svix/HMAC-SHA256 sobre corpo bruto, tolerância5min e dedup de webhookID, antes de abrir banco. Não aceita token do worker como assinatura.

O acesso ao banco permanece nativo e interno ao runtime por SUPABASE_DB_URL; não exportar essa credencial para o cron. Os secrets Edge são armazenados no projeto Supabase, não uma nova conta/plano; nomes dedicados não significam isolamento por função que a plataforma não ofereça.

## Configuração permitida e novos acessos

**Já autorizado:** chave Resend sending_access restrita a copajunge.games e armazenamento como RESEND_API_KEY no servidor Supabase; From não secreto Copa Junge <noreply@copajunge.games>. Preservar SMTPAuth e Onboarding. Criação permanece pendente até confirmar uma rota segura de gravação, sem revelar valor na conversa.

**Aprovação adicional única, nenhuma ação executada:**

1. Gerar um token aleatório256bits exclusivo dessa operação, guardar como APOSTUCA_EMAIL_WORKER_TOKEN nos secrets Edge e **o mesmo valor** somente na nova entrada Vault `apostuca_email_worker_token`. Não pedir, recuperar, copiar ou dar service_role ao cron. Não usar a chave Resend como token do worker.
2. Registrar webhook Resend dedicado no endpoint acima, somente email.delivered/bounced/complained/suppressed; guardar o signing secret gerado como RESEND_WEBHOOK_SECRET nos secrets Edge. Não criar API key full_access. Registro usa o conector administrativo já conectado, caso liberado, sem criar uma nova credencial de gerenciamento.
3. Aplicar as duas migrações de email revisadas, nesta ordem: preparação sobreV6 → addon de convites. V6 já publicada, não reaplicar. Ambas mantêm gates OFF. Nenhum backfill ou mudança de versão de termos.
4. Implantar somente worker/callback e frontend compatível após migrações, com auth própria e gate OFF; configurar APOSTUCA_EMAIL_FROM. Habilitar pg_cron/pg_net/Vault se ausentes, sem upgrade/serviço novo, registrar cron*/5min e retenção03:17UTC. Template não contém nem cria valores secretos e só invoca worker quando gates de banco estão ON.
5. Vault: criar/ler somente a nova entrada para compor o header do job; sem conceder SELECT genérico a vault.decrypted_secrets, sem RPC pública ou novos privilégios anon/authenticated, sem alterar outros segredos. O job executa SQL administrativo fixo do scheduler existente, não recebe uma credencial Supabase genérica. Verificar permissões de fila/metadados pg_net para não expor o header a clientes; não registrar Authorization em logs.

A aprovação de token+Vault é restrita a uma credencial sem autoridade sobre dados. Não é aprovação para copiar service_role, gerar Management API token, instalar sessão persistente nova ou mudar SMTPAuth. Se uma superfície exigir isso, pausar e informar, sem substituir silenciosamente.

## Handoff curto — só nomes e locais

Sem CLI autenticada ou browser controlável, administrador precisa disponibilizar a sessão oficial de configuração ou transferir diretamente entre os painéis. Não enviar valores por chat, arquivo de fonte, Git, histórico de shell ou logs. Primeiro confirmar o destino; só então gerar a chave Resend/token.

No [Supabase → projeto simulador-cj7 → Edge Functions → Secrets](https://supabase.com/dashboard/project/ofutztjbepyurgcvhegn/functions/secrets), gravar:

- RESEND_API_KEY — chave de envio restrita ao domínio, já autorizada.
- APOSTUCA_EMAIL_FROM — Copa Junge <noreply@copajunge.games>, não secreto.
- RESEND_WEBHOOK_SECRET — assinatura do novo endpoint, após aprovação adicional.
- APOSTUCA_EMAIL_WORKER_TOKEN — token exclusivo do worker, após aprovação adicional.

Em Supabase → Vault, após aprovação adicional, guardar o mesmo token do worker sob o nome `apostuca_email_worker_token`. Não solicitar SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL, senha SMTP ou token de gerenciamento ao usuário. Valores nativos do runtime ficam onde já estão.

Retornar apenas confirmação dos **nomes/IDs/status** e do domínio/escopo da chave, sem valores. Enquanto a rota segura não estiver disponível, nenhuma nova key deve ser criada. Depois da configuração, validar assinatura/auth, TLS/banco hospedado e opt-out. Teste de envio somente Resend oficial sintético ou inbox real explicitamente autorizado. Não declarar ativo antes de validar ponta a ponta; gates/texto de prévia continuam OFF até release final coordenada. Ativação deve respeitar as categorias textualmente autorizadas (convites/propostas/contrapropostas), sem acrescentar aceite/cancelamento por inferência.

## Solicitação única sugerida para o parent

“Além da chave de envio já autorizada, posso registrar o webhook Resend e guardar sua assinatura no Supabase, criar um token exclusivo do worker e guardá-lo nos secrets Edge e numa entrada restrita do Vault, aplicar as duas migrações revisadas e implantar as funções/UI com envio OFF, incluindo cron e retenção nativos? O cron usará somente esse token limitado, sem service_role; não haverá upgrade ou envio para usuários reais nesta validação.”

## Diffs, hashes e evidências

Preparação e addon permanecem idênticos à candidata4371e2b:

- migrate-apostuca-email-preparation.sql SHA256 `5f9491e10e685391d27e0ebea151af486a147c0c19730091fb079cf59b581faf`.
- apostuca-email-invites.template.sql SHA256 `9487955a8f255e6ea0e102519ec0d8f5698a20e852340f4a7748f369585c326f`.
- Scheduler substitui apenas nome/referência do segredo e comentários; novo SHA256 `ff7f8f23590d500849a5af298fdb93beb33e5aef3c4b1bfadfbd9887a3ddeb40`. Nome de Vault anterior não deve ser criado.

27/27 testes Node e28/28 Deno com rede negada passam após a alteração, incluindo ausência de fallback service_role, recusa de token em body/query, configuração curta/inválida e rotação. Os12 testes PG da preparação/addon já passaram na candidata4371e2b; SQL de negócio é idêntico, e nenhum novo cluster foi necessário nesta etapa. O template de cron ainda não foi aplicado/testado em serviço remoto. Evidências em email-local/dedicated-token-tests.txt e dedicated-token-deno-tests.txt. Nenhuma alteração remota, instalação, credencial, envio ou acesso adicional executado.
