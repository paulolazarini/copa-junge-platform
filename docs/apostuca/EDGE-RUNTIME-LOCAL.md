# Apostuca — runtime Edge preparado, ainda OFF

> Registro histórico. Estado vigente, base2a8d401, autorização e bloqueios: [EMAIL-INVITES-DELIVERY.md](EMAIL-INVITES-DELIVERY.md).

## Escolha técnica exata

Projeto Supabase existente: **simulador-cj7 / ofutztjbepyurgcvhegn**, região us-east-1. Não criar projeto, branch paga, plano, domínio de função ou serviço de cron externo.

- Worker: `https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-worker`.
- Callback: `https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-webhook`.
- PostgreSQL: conexão nativa `SUPABASE_DB_URL`, driver `npm:postgres@3.4.7`, lock de integridade, TLS verificado, uma conexão por requisição, statements de5s, encerramento em finally. Não exportar senha de banco para Vercel nem criar novo login por padrão.
- Worker aceita somente POST com token dedicado APOSTUCA_EMAIL_WORKER_TOKEN (256bits hex); não aceita credencial Supabase/service_role/JWT/anon/publishable. Ver SCHEDULER-DEDICADO.md, que substitui a proposta antiga. `verify_jwt=false` é necessário para auth própria e está limitado às duas funções novas. Nenhuma configuração de `steam-profile` ou Auth muda.
- Cron nativo `pg_cron` + `pg_net`, a cada5min, lote máximo3. Só agenda HTTP quando gates de banco estão ON. O gate de código continua hardcoded OFF, antes de banco/Resend.
- Manutenção diária às03:17 UTC no banco: expira retries/leases vencidas e limpa payloads terminais após30dias, preservando tombstones/dedup e correlação do provider. Independe dos gates de envio; pausar envio não pausa retenção. Não rouba lease ativo.

## Correção da expressão “funcional local”

| Camada | Antes deste complemento | Agora |
|---|---|---|
| Regras, preferências, outbox, lease, dedup, template, transporte e assinatura | Implementadas e testadas localmente como factories | Preservadas |
| Handlers HTTP e autorização do worker | Não implementados | Implementados, testes Node e Deno |
| Entrypoints reais Edge + driver + imports Buffer/crypto | Não conectados | Implementados e carregados no Deno com rede negada |
| Configuração de deploy e lista completa de arquivos | Ausente | config.toml, deno.json/lock e gerador de payload MCP |
| Agendamento + retenção independente | Ausente | Template SQL local revisável; não aplicado |
| Configuração persistente, implantação e TLS/banco no runtime hospedado | Não feitas | Continuam pendentes; não são certificadas pelos testes locais |
| Ativação de envio | Proibida pelos gates | Continua proibida pelos gates |

O pacote anterior era funcional quanto à lógica/contratos em ambiente sintético; não era uma implantação HTTP pronta. Este complemento elimina a implementação faltante dos adaptadores. Ainda não se deve descrevê-lo como integração hospedada validada.

## Remetente atual do Auth: leitura e distinção

A pergunta do usuário sobre reutilizar o remetente **não autoriza gerar/configurar credenciais**. É viável usar o mesmo nome/endereço do Auth se pertencente ao domínio verificado `copajunge.games`; não exige criar outra caixa ou identidade. O validador local agora aceita nome simples + um endereço desse domínio, sem múltiplos destinatários ou injeção de header. Exemplo deliberadamente sintético: `Copa Junge <synthetic-auth-sender@copajunge.games>`; não é o remetente observado.

**Nome/endereço atual ainda não confirmado.** O conector Supabase disponível não oferece operação de configuração Auth com seleção desses campos. Não há ferramenta Node REPL exigida pelo plugin de browser para ler a tela autenticada. Não foi feita leitura ampla de configuração SMTP, consulta de senha, extração de cookies/tokens, logs de usuários ou histórico de emails como contorno. Nenhuma leitura foi negada: é lacuna de capacidade.

Próxima leitura mínima para parent/administrador com superfície autorizada: somente `smtp_admin_email` e `smtp_sender_name` na configuração de Auth (ou campos visíveis equivalentes no Dashboard). Não retornar `smtp_pass`, senha/token ou configuração completa. O placeholder de APOSTUCA_EMAIL_FROM deve ser preenchido somente depois de confirmar e aprovar esses metadados. A proposta anterior `notificacoes@...` não é requisito técnico.

Remetente é o valor **From** visível ao destinatário. Transporte é o worker chamando a API Resend. A credencial desse transporte é RESEND_API_KEY no servidor. A existência de SMTPAuth e de uma API key “Onboarding” não prova que uma credencial adequada já esteja disponível ao worker. Reutilizar o endereço não implica copiar/reutilizar senha SMTP nem mexer no login/reset. Se houver acesso de envio já adequado e autorizado ao runtime, nova key é dispensável; sua presença/escopo permanece não verificada no Supabase.

## Configurar/deploy pendentes — mínimo

1. Confirmar nome/endereço do Auth e presença/escopo de acesso de envio no runtime por metadados. Só criar API key Resend limitada ao domínio se não houver acesso adequado **e** vier autorização específica. Usuário ainda não aprovou geração, armazenamento ou webhook.
2. Aprovar persistir no runtime o acesso Resend adequado e, após registro autorizado do endpoint, o novo signing secret. Não alterar SMTPAuth. Remetente é configuração não secreta. Nenhum valor entra em arquivo, payload MCP de fonte, Git, conversa ou log.
3. Scheduler usa somente token exclusivo do worker; aprovar sua criação e armazenamento nos secrets Edge e na entrada Vault apostuca_email_worker_token. Não copiar service_role. Ver SCHEDULER-DEDICADO.md para permissões/handoff exatos.
4. Verificar presença de pg_cron/pg_net/Vault e cota disponível. Após janela de release (campinho → picker → sinal parent), revisar/aplicar preparação SQL com gates OFF, implantar apenas as duas funções novas, configurar segredos aprovados e frontend compatível **depois da migração**. O template de scheduler é separado da migração: falha fechado quando extensões, Vault name ou pré-condições faltam; não aplica nada automaticamente.
5. Conferir no runtime hospedado TLS, imports/lock, permissão DB e autenticação sem transportar email. Testar callback com assinatura sintética; worker autenticado deve retornar disabled antes de DB/Resend. Registrar webhook somente após rota validada. Emissão para inbox controlada requer autorização separada; nenhum participante ou aposta real em QA.
6. Release final revisada: remover conscientemente CHECKs hard-off e gate de código, retirar “Prévia local / envio desativado” do template, escolher activated_at, confirmar opt-in/regras novas, habilitar worker. Isso é uma pequena mudança deliberada de ativação ainda não feita, não um flag/env que possa ligar acidentalmente. Sem backfill. Manter manutenção independente ao desligar envio.

Não há novo serviço pago/plano nesta arquitetura. Um cron de5min gera no máximo8.928 invocações de worker em31dias quando ativo, além de callbacks. A cota é compartilhada com outras funções; não foi inspecionada a utilização/fatura. **Custo incremental zero não está provado**: condicionar ativação à cota existente disponível e não autorizar overage/upgrade. Cota de emails Resend/Auth também é compartilhada e deve ser conferida, sem alterar Auth.

## Empacotamento local reproduzível

`node scripts/build-apostuca-email-edge.mjs /tmp/apostuca-email-edge-candidates`

Gera dois JSONs de argumentos para o MCP `supabase_deploy_edge_function`, com project_id, name, entrypoint_path, verify_jwt e onze arquivos-fonte de allowlist por função. Não chama API e não inclui `.env`, credencial, arquivo de configuração secreta ou deploy automático. Imports relativos preservados; incluir todo o payload no futuro deploy autorizado. CLI Supabase não foi instalada/autenticada. Não executar deploy por haver um JSON pronto.

## Validação desta etapa

- Node:20/20 testes (core, light, runtime). Deno2.9.6:21/21 (os mesmos20 + carregamento real dos dois entrypoints/driver), `--deny-net`, somente duas env sintéticas permitidas. Assinatura testada com vetor público Svix. Não foram lidos segredos reais.
- `deno check` resolveu a dependência fixada e imports dos dois entrypoints; lock gravado. Não certifica versão/configuração efetiva do runtime hospedado; smoke de deploy permanece pendente.
- Nova retenção SQL tem teste sintético acrescido à suíte existente. A nova execução PostgreSQL **bloqueou antes do SQL**: initdb FATAL shmget / No space left on device, limite IPC macOS. Não é teste reprovado de lógica nem nova aprovação negada; não houve retry, remoção de recursos de terceiros ou cluster iniciado. Os10 testes PG anteriores pertencem à candidata anterior e não certificam a retenção nova. Reexecutar uma única suíte após liberação coordenada da capacidade.
- Revisão independente encontrou retenção pausada (terminal e retry/leased). Corrigida manutenção independente com expiração antes da limpeza. Revisão final registrada na entrega.
- Nenhum push, deploy, configuração remota, criação de segredo/key, SQL remoto, envio ou alteração de Auth. Código gate=false e SQL CHECKs hard-off permanecem.

Coordenação IPC: último initdb desta etapa era PID66638, diretório próprio `apostuca-synthetic-J7bRas`; falhou ao obter segmento e removeu seu diretório data automaticamente. Checagem posterior confirmou data ausente. O último cluster bem-sucedido anterior encerrou pelo cleanup da suíte, conforme entrega anterior. A leitura atual de `ps`/`ipcs` foi negada pelo sandbox (Operation not permitted), portanto **não há verificação atual do PID nem prova para atribuir/remover qualquer segmento**. Nenhum recurso foi removido ou limite alterado; não serão iniciados novos clusters até liberação do parent. Resultado do novo teste SQL permanece bloqueado, não aprovado.

Fontes oficiais: [Edge config](https://supabase.com/docs/guides/functions/function-configuration), [PostgreSQL](https://supabase.com/docs/guides/functions/connect-to-postgres), [Secrets](https://supabase.com/docs/guides/functions/secrets), [Cron/Vault](https://supabase.com/docs/guides/functions/schedule-functions), [Cotas Edge](https://supabase.com/docs/guides/platform/manage-your-usage/edge-function-invocations). A AUP Resend e a semântica fictícia documentadas na integração anterior continuam aplicáveis; domínio verificado não equivale a aprovação do conteúdo.
