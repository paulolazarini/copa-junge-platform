# Apostuca — integração Resend funcional local, envio desativado

> Registro histórico. Estado vigente, base2a8d401, autorização e bloqueios: [EMAIL-INVITES-DELIVERY.md](EMAIL-INVITES-DELIVERY.md).

Base publicada: `800ee6acb29c1c4f2854539f3801a42b8dc19901` (copy de pontos fictícios), sobre V5 `0b52d76`. Branch isolada `codex/apostuca-email-disabled`. Nenhum push, deploy, SQL remoto, credencial persistente ou e-mail enviado. Auth login/reset/SMTP existentes não foram alterados. A fila de produção pertence à frente coordenada pelo parent.

## O que está implementado

- `/conta`: preferência separada de acesso, padrão OFF, checkbox de consentimento explícito, salvar, desligar e feedback de alteração ainda não salva. Reutiliza header, shell, CSS e controles da conta. Logout/troca de conta descartam respostas antigas. Mesmo sem e-mail confirmado, um opt-in existente pode ser desligado.
- API `public.apostuca_email_preferences`: invoker chama função privada com `auth.uid()`, bloqueia anônimos e alvos externos; só ON exige e-mail confirmado e versão `apostuca-email-v1`. Opt-out cancela queued/retry/leased na mesma transação. Repetir ON da mesma versão preserva consented_at; off/on cria ciência nova sem retroavisos. Re-opt-in nunca remove supressão de bounce/complaint.
- SQL local candidato `supabase/migrate-apostuca-email-preparation.sql`: cinco tabelas privadas com RLS e sem acesso direto do cliente. Settings têm CHECKs hard-off. Nenhum segredo, cron ou alteração de configuração SMTP. Arquivo preparado, **não aplicado à produção**.
- Wrapper transacional do comando V5 preserva a função de negócio original como `email_base_command`, revoga acesso de cliente à base e reemite o invoker público para resolver o wrapper novo. Aceita metadados explícitos `fictional_rules_version='fictional-points-v1'` + `fictional_rules_confirmed=true`, remove-os antes do contrato V5 e registra ciência server-side após sucesso. Mesmo lock por usuário/request; replay não acrescenta ciência retroativa. Nenhum histórico/quantidade/odd é reescrito.
- `server/apostuca-email`: adapter PostgreSQL parametrizado, ingestão por fonte canônica, lease, snapshot congelado, rechecagem, worker real e simulação sem transporte. Entrada real do worker e transporte Resend verificam o gate hardcoded FALSE antes de consultar storage, credencial ou rede. Nenhuma env/opção liga o envio.
- Callback HTTP de webhook: corpo bruto limitado64KiB, HMAC-SHA256 Svix/Standard Webhooks, comparação constante e tolerância300s; só depois de validar aceita email_id/tipo. Ignora email/to/user fornecidos no evento. Dedupe por webhook ID; correlação por provider_id único da nossa outbox. Recibo anterior ao ack fica registrado para reconciliação posterior. Delivered tardio não remove supressão. Erro de storage retorna503 para retry, assinatura inválida400.
- HTML e plaintext genéricos, marca Apostuca e descrição de pontos fictícios; só link da proposta, que exige sessão/permissão no produto. Sem texto livre, quantidades, motivos, odds, e-mails de terceiros ou tokens de acesso. API Resend usa Idempotency-Key estável por notification_id. Templates ainda dizem prévia/envio desativado, deliberadamente.

## Elegibilidade e ausência de backfill

Pastucas agora são pontos fictícios, **sem obrigação de entregar pastéis, dinheiro ou prêmio real**, conforme confirmação do usuário. Não reinterpretar históricos antigos como novos registros fictícios.

A fonte é `apostuca_private.notifications`, já confirmada na transação dos eventos `offer/counter/accept/cancel`. O worker ingere depois do COMMIT; falha de envio/outbox não desfaz o acordo nem os avisos internos. Não altera produtor de notificações nem usa `read_at` como entrega de e-mail.

Exige conjuntamente:

1. Proposta criada após `rules_effective_at` (inicializado na futura migração), jamais preenchida por backfill.
2. Ciência explícita e persistida **tanto do ator do evento quanto do destinatário**, para aquela proposta, sob `fictional-points-v1`; identidade derivada de Auth e ação validada. Só horário/copy/contratoV5 não é prova suficiente. V4/ODDs também usa a nova regra fictícia quando marcada.
3. Evento posterior a `activated_at`, às duas ciências e ao opt-in de e-mail vigente; no máximo12h de idade.
4. Destinatário canônico existente, não anônimo, não excluído e com endereço confirmado, sem opt-out/supressão. Revalidado antes de cada tentativa.

Um aceite/contraproposta/cancelamento novo de proposta antiga **não a torna elegível**. Repetir uma requisição antiga com metadados novos também não cria ciência. O cliente antigo continua funcionando com o comando V5, mas sem esses metadados não produz ciência nova e não habilita o e-mail. A UI nova explica as regras na confirmação; preferência de e-mail é outra decisão e permanece opcional.

Não há inferência por texto livre. Enunciados não entram no envelope, nem determinam destinatário, prêmio ou valor. As regras proíbem obrigação/prêmio econômico; não usar campos livres para contornar essa definição. A integração não liquida, transfere nem entrega nada. Históricos antigos continuam legíveis, sem serem enviados por e-mail.

## Robustez e privacidade

Ingestão usa anti-join antes de LIMIT100 e PK(notification_id), sem high-water cursor que possa perder commits fora de ordem. Claim `FOR UPDATE SKIP LOCKED` permite um vencedor por job; token/prazo de posse protege freeze e conclusão. Adapter normaliza Date de drivers PostgreSQL. O relógio do worker vem do banco **após** claim, evitando descartar primeira tentativa por relógio capturado antes da posse.

Snapshot exato e fingerprint são persistidos antes de solicitar envio. Retry usa a mesma chave e corpo; se destino, remetente ou template mudar, o job é suprimido, sem retarget. Há segunda consulta de contexto após freeze. Opt-out enquanto prepara cancela posse/entrega; mensagem já aceita pelo provider não pode ser des-enviada, e não se promete eliminar essa corrida distribuída.

Retries: no máximo5 e12h, abaixo das24h de retenção da idempotência Resend. Respeita Retry-After e backoff60s/5min/15min/1h. Timeout/5xx são ambíguos; esgotamento leva a uncertain, sem chave nova nem replay tardio. 2xx+ID é accepted, não delivered; 2xx inválido é uncertain. Retire antes de scan/claim terminaliza expirados/exauridos sem roubar lease ativo. Logs/erros usam códigos fixos, nunca corpo, endereço, resposta bruta ou segredo.

Outbox privada contém snapshot com endereço próprio para idempotência. Retenção final proposta30dias para esse payload; tombstone deve permanecer para dedupe. Limpeza de retenção ainda deve ser ligada ao runtime revisado antes de ativar. Callback handler e worker são factories de servidor; nenhuma rota pública ou agendamento foi registrado nesta etapa. Se optar por unsubscribe de um clique, criar endpoint real/URL opaca revisada antes de acrescentar List-Unsubscribe; não usar tokens Auth, IDs ou e-mail na URL. Hoje o opt-out funcional é na área autenticada `/conta`.

## Validação local e evidências

- `email-local/unit-tests.txt`: **32 testes leves** passaram, incluindo API/client, gate sem leitura de credencial/rede, assinatura com vetor público oficial Svix, assinatura/raw body/tempo inválidos, callback idempotente, troca de conta, opt-out sem verificação e regressões de logout/avisos internos.
- `email-local/database-tests.txt`: **10 testes PostgreSQL** passaram em um único cluster descartável por vez, encerrado no cleanup. Preservação completa de propostas/termos/eventos/requests; gates hard-off; sem retrociência; dedupe; claims concorrentes via processospsql; token antigo recusado; recuperação/freeze; suppressions; opt-out entre freeze e entrega; RLS sem acesso direto/forja.
- `email-local/browser-evidence.json` e capturas: componente/serviço/header/CSS reais numa fixture de loopback com gateway sintético em memória, sem Auth remoto ou banco. Opt-in explicitamente salvo, estado após reload, opt-out, teclado,320/390/768/1280, controles>=44px, sem overflow/errosJS; Axe0 violações/0 incompletas nessa seção. Não é certificação geral, nem teste de autenticação real da conta, nem mediçãoCWV. Primeiras tentativas do executor precisaram estabilizar a transiçãoCSS e ajustar caminho de captura; a execução final está registrada.
- Revisão independente: sem findingsP0–P2 pendentes na candidata local. Corrigidos consented_at idempotente, opt-out sem verificação e relógio após claim; testes adicionados.

O primeiro initdb foi bloqueado por IPC macOS32/32 antes de qualquer SQL. Não foram removidos recursos de terceiros. Após liberação expressa do parent, testes rodaram serialmente e passaram. Não iniciar outro cluster enquanto a fila não liberar. Docker não estava disponível e não foi iniciado/configurado.

Reproduzir (quando capacidade PostgreSQL estiver liberada):

```
node --test --test-concurrency=1 tests/apostuca-email/*.test.mjs
```

QA visual sem PostgreSQL: `node tests/apostuca-email/ui-fixture.mjs`, depois `python3 tests/apostuca-email/browser.py`. Fixture ouve só127.0.0.1 e nunca chama Resend. Não publicar essa fixture. A API de preferências real foi validada separadamente no PostgreSQL sintético; a fixture de browser testa apresentação e serviço sem usar dados pessoais reais.

## Configuração mínima e ativação

`email-config-presence.json` registra só nomes/presença: nenhuma das variáveis consultadas existe no shell desta sessão e nenhum `.env*` apareceu nos dois diretórios de repo consultados. Não foram lidos valores secretos nem consultada configuração remota. Isso **não prova ausência de configuração no servidor**. Contexto do parent confirma domínio Resend verificado e SMTP Supabase Auth em uso; não são opt-in e não implicam API key disponível ao worker.

Antes de qualquer ativação, o orquestrador deve revisar metadados existentes para:

- `APOSTUCA_EMAIL_FROM`: remetente exato autorizado do domínio já verificado.
- `RESEND_API_KEY`: acesso de envio já existente/adequado ao runtime, se houver. Não reutilizar/copiar senha SMTPAuth e não presumir que o connector fornece segredo persistente à aplicação.
- `RESEND_WEBHOOK_SECRET`: segredo do endpoint dedicado de eventos, se houver. Não gerar/configurar endpoint ou segredo sem aprovação específica.
- Query adapter/driver e conexão de servidor já autorizados ao schema privado (por exemplo `DATABASE_URL` apropriada), com menor privilégio; não expor essa credencial no browser. Não pedir nova service_role se um backend existente resolver.

Se faltar uma credencial, listar a lacuna e obter aprovação específica antes de criar/copiar/configurar persistência. Nenhuma foi criada aqui. As factories aceitam dependências fornecidas pelo runtime, não leem automaticamente env nem mudam configuração de Auth. Ainda falta selecionar/conectar runtime/driver, rota webhook e agendamento privados; isso requer a revisão de deployment/configuração, não outro RPC de apostas.

Ordem futura: revisão coordenada do diff e da configuração -> QA sandbox/controlado explicitamente autorizado, sem participantes reais -> aplicar migração revisada, mantendo gateoff -> publicar UI/API compatíveis -> registrar endpoint/runtime/política de retenção/opt-out -> definir activated_at sem backfill e só então alterar conscientemente os gates de código/banco em release aprovada. Não publicar o frontend novo antes da migração, pois V5 sem wrapper rejeita seus campos de ciência. Kill switch de e-mail não afeta avisos internos nem login/reset.

## Política e documentação oficial

A [AUP Resend](https://resend.com/legal/acceptable-use), consultada19/10/2026, proíbe gambling services/products e exige opt-in explícito. Não publica uma aprovação prévia obrigatória para todo jogo gratuito fictício. Não alegamos isenção ou aprovação específica. A semântica vigente é jogo fictício sem obrigação/prêmio real; se a realidade/textos voltarem a contradizê-la, pausar e esclarecer enquadramento. Não contornar política com outra conta/remetente.

[Idempotência24h](https://resend.com/docs/dashboard/emails/idempotency-keys) · [Send Email](https://resend.com/docs/api-reference/emails/send-email) · [Unsubscribe transacional](https://resend.com/docs/dashboard/emails/add-unsubscribe-to-transactional-emails) · [Verificação Resend](https://resend.com/docs/webhooks/verify-webhooks-requests) · [Protocolo manual Svix e vetor de teste](https://docs.svix.com/receiving/verifying-payloads/how-manual). Usamos Node crypto e protocolo publicado para não adicionar SDK/dependências nesta preparação local. Zero comandos ResendCLI ou mensagens externas executados.
