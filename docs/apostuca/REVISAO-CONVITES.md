# Revisão de liberação — convites exclusivos Apostuca

Status: preparado localmente. Não houve chamada para executar esta migração em produção, nem negação de SQL pelo auto-review. A aplicação estava pendente de coordenação/autorização específica e permanece pendente. Nenhum email foi ativado.

## Artefato exato

Arquivo: `supabase/migrate-apostuca-exclusive-invites.sql`.

SHA256: `341031a5d2714ff236066ec30f3e15bc32c3f41211c19a4569f8817d24f07f6d`.

Uma transação, `lock_timeout=5s`, `statement_timeout=30s`, exige V5 e notificações existentes e rejeita reaplicação. O único INSERT executado ao instalar é a configuração nova de limites. Não cria convites, termos, eventos, notificações ou acordos.

## Objetos afetados

| Objeto | Alteração e acesso |
| --- | --- |
| `apostuca_private.invite_limits` | Tabela nova; uma configuração20/3/60; RLS ativado, nenhum grant para PUBLIC/anon/authenticated. Alteração somente administrativa. |
| `apostuca_private.invitations` | Tabela nova, FK de proposta/autor/convidado, snapshot público, datas de criação/recusa; três índices. RLS ativado com política SELECT para autor/convidado, mas sem grant direto de tabela — clientes não conseguem ler/escrever pela tabela. |
| `protect_invitation()` + trigger `apostuca_invitation_immutable` | Novos; bloqueiam DELETE e troca de proposta/autor/convidado/snapshot/criação; permitem somente a primeira data de recusa. EXECUTE revogado dos clientes. |
| `invitable_identity(uuid)` | Helper novo SECURITY DEFINER, search_path vazio; EXECUTE revogado de PUBLIC/anon/authenticated. Retorna apenas snapshot público de destino elegível. |
| `invite_users(text)` | Helper novo SECURITY DEFINER, search_path vazio; EXECUTE somente authenticated, com Auth/JWT e enabled checados internamente. |
| `public.apostuca_invite_users(text)` | RPC nova SECURITY INVOKER, search_path vazio; EXECUTE somente authenticated. Sem grant de Auth ou tabela de convites. |
| `apostuca_private.command(text,jsonb,uuid)` | CREATE OR REPLACE preserva V5/legacy e acrescenta destino, quotas, exclusividade e recusa. EXECUTE authenticated; PUBLIC/anon revogados. Mesmo wrapper público existente, sem nova assinatura. |
| `apostuca_private.state()` | CREATE OR REPLACE preserva ACL existente. Acrescenta feature flag, snapshot público do convidado, is_invitee e histórico em Minhas. Preserva filtro de termos privados. |
| `apostuca_private.notifications` | Substitui somente CHECK de kind, aceitando também invite/invite_declined. Não altera rows, políticas, grants ou índices existentes. |
| `apostuca_private.notify_event()` | CREATE OR REPLACE preserva ACL/trigger existentes; acrescenta destinatários de convite/recusa/cancelamento, mantendo dedupe e transação. |

Não altera schema Auth, aliases, contratos numéricos, Pick’em, carteira, saldo, pagamentos ou rotinas de email. As funções substituídas usam `search_path=''` e nomes qualificados; `legacy_command` continua inacessível diretamente aos clientes. Não há nova permissão de escrita direta nem ampliação de RLS das tabelas existentes.

## Destino correto, privacidade e exclusividade

A busca exige sessão e prefixo público de2–24 caracteres, normaliza NFC, trim e comparação sem distinção de maiúsculas. Exclui a própria conta, contas anônimas/apagadas, usernames inválidos e usernames ambíguos entre contas elegíveis. Limita a8 resultados `{id,username,avatar}`; não retorna email/telefone/metadata inteiro. A fonte é o username público da conta já usado na Apostuca, não o apelido de uma equipe Pastola.

O usuário precisa escolher explicitamente um resultado. Texto digitado sem seleção bloqueia o envio. Na criação, o servidor revalida o UUID, existência, elegibilidade e unicidade atual do destino e calcula seu snapshot. `invitee_id` seleciona o destino; o ator sempre vem de `auth.uid()`. Não é possível submeter actor_id, taker_id ou identidade forjada. O alvo não pode ser trocado depois de criado. Isso identifica uma conta de username único; não promete verificar a identidade civil do titular.

O card expõe intencionalmente username/avatar e status do convidado, conforme pedido; não expõe seu UUID na projeção pública. Contrapropostas não acordadas permanecem filtradas por autor/destinatário. Notificações respeitam RLS do destinatário e não mostram os demais destinatários. Links abrem a proposta e não executam aceite.

O comando bloqueia terceiros sob row lock antes de negociar e confirma novamente o participante no aceite; o frontend também remove botões. Convite não preenche taker_id, não aceita automaticamente, não altera original e não dispensa revisão de quantidade/ODD. Replays são idempotentes; aceite/recusa e múltiplos interessados serializam. Prazos são conferidos após obter o lock. Recusa mantém o registro/histórico e bloqueia negociações posteriores; cancelamento pelo autor permanece permitido.

## Limites e mensagem de UI

Configuração inicial:20 convites por autor em janela móvel de24h,3 por par autor/convidado em24h e60 segundos entre repetições do mesmo par. Advisory lock por autor evita exceder quota com chaves concorrentes diferentes. Só a criação de **novos convites** consome/verifica esses limites. Propostas abertas existentes, convites já criados e suas respostas não são cancelados, bloqueados pela quota ou alterados retroativamente.

O erro fica no formulário, em `role=alert`, preservando os campos e o convidado. Texto exibido: “Limite de convites atingido. Há limites por autor, por destinatário e entre convites repetidos. Aguarde antes de tentar novamente. As propostas já abertas continuam disponíveis. Para criar uma proposta aberta, remova o convidado antes de enviar.” A UI não publica nem remove o convidado automaticamente. Não fixa valores na mensagem, pois os limites são configuráveis no servidor; não inventa horário exato de liberação.

## Seis registros existentes

Os seis registros foram informados no snapshot anterior; não recontei produção nesta revisão. A migração não tem backfill, UPDATE/DELETE de dados antigos nem inferência de destinatário a partir do título. As novas tabelas começam sem convites. Assim, esses seis registros permanecem sem convite; projeção acrescenta invitation=null/is_invitee=false, mantendo estado, termos, participantes, UUIDs, quantidades, histórico e liberdade de participação originais.

Antes de aplicar, confirmar novamente contagens e fingerprints das tabelas propostas/termos/decisões/eventos/requests/notificações e repetir depois, no mesmo escopo consistente. Comparar conteúdos, não somente contagens. Teste local já comparou fingerprints antes/depois da instalação; isso não substitui a comparação dos seis registros reais no momento da release.

## Backup e retorno sem destruir dados

1. Antes de qualquer DDL autorizado, registrar a revisão exata do SQL e a main; exportar schema/definições/ACL/policies de Apostuca e notificações, constraint notifications_kind_check e snapshot consistente dos dados dessas tabelas. Usar conexão administrativa autorizada e destino privado com permissões restritas/criptografia; não exportar Auth, tokens ou segredos para documentação pública. Registrar contagens/fingerprints separadamente. Confirmar disponibilidade de backup/PITR do projeto; não presumir que exista.
2. Falha durante instalação: toda a transação aborta; não há esquema parcialmente instalado nem necessidade de apagar registros. Os timeouts abortam em vez de manter bloqueio prolongado. Validar novamente o estado após resultado incerto antes de repetir.
3. Problema após COMMIT: pausar operações Apostuca pelo `settings.enabled=false` existente, com autorização da ação operacional. Isso preserva todos os dados e impede comandos enquanto se prepara correção. Manter as novas funções de exclusividade instaladas; não restaurar comando antigo sobre convites existentes, pois reabriria participação de terceiros. Corrigir por migração aditiva e reativar somente após revisão.
4. Antes de haver qualquer convite novo, seria possível restaurar as definições anteriores comprovadas pelo backup, mantendo as tabelas novas vazias em vez de apagá-las; ainda exige revisão/autorização e confirmação de zero convites/eventos/notificações novos. Não há script automático de DROP/DELETE nesta entrega.
5. Depois de haver convites, nunca apagar tabelas, eventos ou restaurar snapshot antigo por cima de atividade nova. Manter o histórico e corrigir aditivamente. Recuar apenas frontend também não elimina a necessidade das proteções do backend. Email permanece desligado em todos esses cenários.

## Oito verificações de acessibilidade inconclusivas — inspeção concluída

São **oito ocorrências de uma mesma regra `color-contrast`**, uma por combinação de dois estados (lista de usernames / convidado selecionado) com320/390/768/1280. Não são oito violações únicas. A evidência inicial guardava só contagens; nesta revisão repeti a auditoria em fixture estática sem banco e salvei IDs, seletores, motivos e cores em `exclusive-invites-manual-review.json`.

Os motivos detalhados são: rótulos e texto anteriores ao picker parcialmente fora da área visível do modal rolável, e selects cujo `background-image` é o chevron canônico. Os alvos incluem Tipo de proposta, Enunciado, Como conferir, Contexto, Prazo, texto explicativo e Como definir as pastucas. Na repetição há9–10 alvos por ocorrência, dependendo da largura; não eram nove ou dez erros confirmados de contraste.

Rolei **cada alvo** para o centro do modal, confirmei visibilidade integral em todas as oito combinações e conferi suas cores computadas sobre o fundo real `rgb(19,19,26)`: branco `rgb(255,255,255)` = **18,49:1**; texto secundário `rgb(156,163,175)` = **7,28:1**. Ambos excedem4,5:1 para texto normal. Os selects têm44px de altura; o SVG é apenas o chevron lateral e não cobre o texto. Inspeção visual das capturas320/1280 confirmou leitura, quebra de linha e foco ciano visível, sem sobreposição do texto pelo chevron. As áreas fora da viewport tornam-se acessíveis pela rolagem do modal; o documento não ganhou scroll horizontal.

O fluxo já exercitou setas/Enter/Escape, foco preso/devolvido e ciência após edição. A revisão do limite confirmou `role=alert`, modal aberto e convidado/valores preservados. Não houve teste com VoiceOver/leitor de tela real nem certificação geral WCAG. Esta conclusão cobre os alvos concretos inconclusivos e os controles desta alteração; o relatório automático continua registrado como inconclusivo, não convertido artificialmente em aprovação.

Capturas adicionais: `manual-select-320.png`, `manual-select-1280.png`, `invite-limit-1280.png`. A fixture desta revisão responde erro sintético de quota e não cria sequer registros locais de proposta; nenhum cluster foi iniciado. Nove testes leves de picker/cliente passaram depois da mudança da mensagem. SQL e seu hash não mudaram.

## Tentativa de implantação posterior — bloqueada pelo auto-review

Após coordenação para implantação, houve uma única tentativa de `supabase_apply_migration` no projeto `ofutztjbepyurgcvhegn`, nome `apostuca_exclusive_invites_v6`, com o hash revisado. Foi negada antes da execução. Motivo exato: “A ação aplica uma migração DDL em produção, alterando tabelas, funções, grants, RLS e comportamento de notificações; apesar do backup e escopo definido, não há aprovação direta do usuário para essa mutação remota específica.” Não houve repetição nem execução por outra rota.

Verificação somente por leitura depois da negação: tabela de convites/RPC de busca ausentes e fingerprints das oito tabelas idênticos aos anteriores. O snapshot atual é de10 propostas,10 termos,19 eventos,19 requests,3 notificações,13 confrontos,1 configuração e0 decisões. Os seis registros citados anteriormente eram uma contagem desatualizada; não se deve restaurar um snapshot antigo por cima dessa atividade normal.

Backup consistente de snapshot `3892:3892:`, com dados, funções, ACL, políticas, tabelas, constraints, índices, triggers e sequência, foi salvo em diretório privado fora do Git, permissões0700/0600. Inclui JSON, manifesto com SHA256 e SQL de restauração que recusa schema Apostuca existente e exige confirmação explícita de destino isolado vazio, com Auth/roles compatíveis. Nenhuma restauração foi executada; não é backup completo de Auth/plataforma nem substitui PITR.

O ajuste de redação foi separado em `ffdbd57`, enviado à main sem código de convites. O deploy automático não foi observado. Uma tentativa de criar deployment de produção pela Vercel foi negada pelo auto-review: “Cria um deployment em produção no Vercel, um compromisso externo distinto do push; embora a copy tenha sido solicitada, não há aprovação direta e específica para publicar este deployment.” Não repetir nem usar outra rota sem nova autorização direta relevante.

O label local agora é **Enviar para alguém (opcional)**. Esta branch permanece sem push e o campo não está publicado. Emails permanecem desligados. Aprovações diretas pendentes: DDL Supabase específico e deployment Vercel de produção. Não houve cluster iniciado nesta etapa.

## Aprovação direta posterior e migração confirmada — 19/10/2026

Após a confirmação direta do usuário para migrar convites exclusivos e publicar essa versão, foi feita uma única nova tentativa permitida. A migração `apostuca_exclusive_invites_v6`, versão `20261019220950`, retornou sucesso. O SQL mantém o SHA256 revisado. Backup consistente foi atualizado antes da tentativa; os10 registros atuais e os fingerprints das oito tabelas permaneceram idênticos após a instalação. Nenhum convite foi criado (tabela nova vazia), nenhum acordo real foi manipulado e emails permanecem desligados.

RLS e ausência de grants diretos nas tabelas novas foram confirmados. Comandos e busca não têm EXECUTE para anon; os helpers privados de identidade/trigger/legacy não têm EXECUTE para authenticated. Os sete corpos de função instalados correspondem exatamente ao SQL revisado/testado. A validação de terceiros por servidor é coberta pela suíte sintética e pela igualdade dos corpos instalados; nenhum comando foi executado em proposta real para QA.

O label do formulário é “Enviar para alguém (opcional)”. A redação simplificada de `ffdbd57` está incluída na mesma branch de frontend. O histórico das negações acima fica preservado; esta confirmação as sucede apenas no escopo expressamente aprovado pelo usuário. O deployment ainda deve ser confirmado por sua própria evidência posterior.
