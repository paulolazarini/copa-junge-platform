# Apostuca — entrega local de emails com convites, OFF

Estado de publicação/validação hospedada atualizado em VERIFICACAO-HOSPEDADA-OFF.md. Esta é a descrição de implementação da candidata. Supersede estados antigos dos relatórios EMAIL-INTEGRACAO-LOCAL.md e EDGE-RUNTIME-LOCAL.md, mantidos como histórico da preparação.

## Base e compatibilidade

Worktree própria `apostuca-email-invites-on-main`, branch `codex/apostuca-email-invites-on-main`, sobre **main4bc08c22538337586c0081b8712d80c08f12156c**. Convites V6 publicados pelo parent sob migration20261019220950, SQLSHA256 `341031a5d2714ff236066ec30f3e15bc32c3f41211c19a4569f8817d24f07f6d`. O SQL V6 foi somente inspecionado; fixture idêntica com hash fixado. Nenhuma worktree alheia foi editada.

O frontend atual dos convites foi preservado. Seu único complemento é ciência explícita da regra curta de Pastucas no checkbox e os dois metadados de regra já usados pelo wrapper de email, antes de mutate. Versões V4/V5 de termos e `fictional-points-v1` não mudam. Sem parágrafo repetitivo e sem “fictícia” na copy nova. Picker, exclusividade, contraproposta, recusa, cancelamento e histórico do V6 permanecem.

## Convite e consentimento

Evento canônico `invite`, notification(event_id,recipient_id) único, destinatário exatamente invitations.invitee_id e ator exatamente invitations.creator_id/proposal.creator_id. O evento deve pertencer à mesma proposta. Convites recusados, expirados, após início do confronto ou de proposta não aberta deixam de ser elegíveis na ingestão e na rechecagem antes do transporte. `invite_declined` não tem email. Ofertas/contrapropostas também conferem o destinatário do termo; não se envia a terceiros.

O convidado ainda não confirmou aquela proposta quando recebe um convite. Em vez de inventar ciência por proposta, a nova RPC exige consentimento anterior específico para convites e para a mesma regra de Pastucas, além do opt-in geral. Criador continua precisando ciência explícita por proposta, persistida após comando validado. A conta do convidado precisa email confirmado, não ser anônima/excluída e não estar suprimida.

Addon adiciona invite_consent_version/at/rules_version privados e um corte temporal de convites. Não preenche consentimento antigo. RPC nova `apostuca_email_preferences_with_invites` é atômica: valida a base e o escopo específico; erro desfaz tudo. Checkbox passa a nomear convites; quem já tinha preferência antiga precisa salvar explicitamente para incluí-los. GET não autoriza nada. ON idempotente mantém data; consentimento posterior não retroenvia convite. Opt-out antigo também apaga o escopo específico por trigger; oldRPC off→on não revive convites. Nenhum aceite de termos é gerado pelo opt-in.

Outbox usa a mesma PK notification_id, lease, corpo congelado e Idempotency-Key. Nenhuma fan-out por email/username de payload. Sem backfill: proposta e evento devem ser posteriores aos cortes, à ativação e aos consentimentos aplicáveis; evento tem janela12h. Nova cópia do template é genérica, sem termos privados/quantidades/outros destinatários.

## Migrações: duas candidatas ainda NÃO aplicadas

1. V6 exclusivo **já publicado**, sem reaplicar.
2. `supabase/migrate-apostuca-email-preparation.sql`: cria schema privado/gates OFF e envolve o comando **V6** como email_base_command.
3. `supabase/apostuca-email-invites.template.sql`: addon necessário, consentimento específico/cutoff/RPC/trigger. Falha fechado se base não for V6 ou wrapper tiver sido substituído. Sem reescrever histórico.
4. Somente depois publicar backend/UI compatíveis, ainda OFF. V6 aplicada DEPOIS da preparação substituiria o wrapper; portanto a ordem é obrigatória. Novo frontend antes das migrações enviaria metadados que o V6 puro rejeita e chamaria RPC ausente.

Não altera o produtor transacional de notificações internas nem interrompe seus avisos sem F5. Sem credenciais/cron/ativação embutidos nessas migrações. A migração adicional é necessária mesmo que a preparação já fosse instalada; nesta instalação ambas permanecem pendentes de liberação do parent.

## Plano operacional mínimo e autorização

Remetente confirmado pelo usuário: **Copa Junge <noreply@copajunge.games>**, normalizado com espaço no From. Exemplo não secreto atualizado. Auth/SMTP existente não mudou e chave Onboarding não foi revogada, copiada ou reutilizada.

Usuário autorizou especificamente criar chave Resend **sending_access limitada a copajunge.games** e configurar secrets de envio no servidor Supabase para usuários opt-in. O domínio já estava verificado/envio habilitado. Fornecer endereço não foi tratado como autorização; o “pode” posterior é a autorização. Nenhum valor secreto foi lido/gerado nesta etapa.

**Estado operacional: não ativo e nenhuma chave criada.** A inspeção das ferramentas encontra Resend create_api_key com domainId/permission, mas nenhuma operação para gravar/listar secrets de Edge Functions. A conexão Resend não fornece acesso de configuração ao Supabase. Não se deve criar um token de uso único sem uma rota segura de armazenamento, exibi-lo na conversa, incluí-lo em source de função, SQL, Git ou log. Ação pendente por capacidade, não negação: **persistir RESEND_API_KEY no secret store de Edge Functions do projeto ofutztjbepyurgcvhegn**. Parent/administrador precisa disponibilizar uma superfície autorizada para gravar o segredo diretamente; não enviar valores à conversa e não pedir chave Supabase nova por padrão. Havendo essa rota, criar chave com nome Apostuca notifications, permission=sending_access, domainId do copajunge.games já verificado, transmitir somente ao secret store e registrar só ID/nome/status.

Destino exato: Edge Functions no projeto Supabase existente simulador-cj7 / ofutztjbepyurgcvhegn (us-east-1). DB nativa SUPABASE_DB_URL, nenhuma nova credencial de banco por padrão. Runtime/driver/handlers já implementados localmente; não falta criar outro serviço.

- Worker: `https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-worker`.
- Webhook dedicado proposto: `https://ofutztjbepyurgcvhegn.supabase.co/functions/v1/apostuca-email-webhook`, tipos email.delivered/bounced/complained/suppressed, assinatura Svix/corpo bruto antes do DB. Não registrado. Criar endpoint gera signing secret **RESEND_WEBHOOK_SECRET**; armazenamento tem a mesma lacuna acima. Registrar só após publicação/validação autorizada da rota. O registro do endpoint/novo signing secret deve estar expressamente incluído na liberação operacional; não foi executado sob uma interpretação ampliada da autorização de API key.
- Worker autentica por token dedicado APOSTUCA_EMAIL_WORKER_TOKEN (256bits aleatórios, hex minúsculo), comparação em tempo constante. Não aceita service_role/JWT/anon como substituto. Cron pg_cron+pg_net lê somente a entrada apostuca_email_worker_token no Vault, com o mesmo token. O token concede apenas disparar um lote fixo do worker; não autoriza leitura de dados, RPCs, SQL ou qualquer API genérica Supabase. Criação/persistência desse token e da entrada Vault continuam aguardando aprovação específica; nenhum valor foi gerado. A credencial nativa de banco permanece interna ao runtime e não vai ao cron. Ver SCHEDULER-DEDICADO.md para aprovação única e handoff seguro.
- Retenção diária SQL é independente do envio, expira retries e remove corpo/endereço terminal após30dias; tombstones permanecem. Template local, ainda não aplicado.

Não há novo serviço/plano pago. Uso da cota Edge é compartilhado: no máximo8.928 invocações de worker em31dias ativo, além de callbacks; checar saldo/cotas Resend e Supabase antes de ligar, sem upgrade/overage autorizado. Não foi afirmado custo incremental zero.

Após resolver rota segura de secrets e os acessos adicionais acima: parent libera SQL de emails → aplicar preparação/addon OFF → publicar as duas funções + UI → confirmar DB/TLS/auth/assinatura e opt-out → registrar webhook autorizado → teste oficial sintético Resend ou inbox real explicitamente autorizado → release consciente dos gates e activated_at, sem backlog. As categorias textualmente autorizadas para envio contínuo foram convites/propostas/contrapropostas; templates de aceite/cancelamento herdados continuam preparados e OFF, e sua inclusão em envio contínuo precisa ser confirmada no escopo da release. Não ligar todas as categorias por inferência.

Os CHECKs de banco e GATE.enabled=false continuam impedindo envio. O template ainda diz prévia/envio desativado. Retirar essas proteções/texto é uma mudança final de ativação revisável, não simples variável secreta. Não declarar ativo antes de validar o fluxo completo e opt-out. Resend AUP e semântica de Pastucas sem valor/prêmio/obrigação real permanecem; não alegar aprovação específica do conteúdo só porque o domínio é verificado.

## Evidências finais

- **37/37 Node**, incluindo12 testes da suíte PostgreSQL V6+preparação+addon, privacidade/RLS, concorrência, ciência antiga, consentimento específico/idempotente, no-backfill, opt-out legado e entre freeze/entrega, retenção.
- **26/26 Deno**, rede negada, inclui os25 casos de unidade e carregamento real dos entrypoints com driver fixado. Não é smoke do runtime hospedado/TLS real; ainda pendente de deploy autorizado.
- UI sintética com componente/serviço/header/styles reais:320/390/768/1280, teclado, opt-in/reload/opt-out, alvos>=44px, sem overflow, zero errosJS e Axe0 violações/0 incompletas na seção. Gateway em memória não é Auth remoto nem certificação geral da página.
- Revisão independente no diff contra2a8d401: semP0–P2. Corrigidos cutoff, legadooff→on, fonte event/proposal e expiração de convites.
- PostgreSQL foi liberado exclusivamente pelo parent. Última fixture: PID3031, segmento próprio32571402 em start; stop22:16:34UTC registra **segments=[]**, diretório removido por cleanup. Evidência em email-local/invites-db-audit.jsonl. Browser e HTTP local encerrados. Não remover recursos desconhecidos. Bloqueio IPC anterior não se repete nesta execução.
- Nenhum push, SQL remoto de email, deploy, credencial/webhook criado, secret configurado, email enviado ou mudança SMTPAuth. As10 propostas de produção informadas pelo parent não foram tocadas por esta frente.
