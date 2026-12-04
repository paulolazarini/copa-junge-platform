# Resultado bilateral — candidato local para revisão

> Histórico da preparação anterior. As regras foram confirmadas e a implementação completa está em `PASTUCOMETRO-CJ7-ENTREGA.md`; decisões pendentes descritas abaixo refletem a etapa anterior. SQL/publicação continuam sem execução nesta entrega.

Base: `4a1aa3aa9a4f3dc305bfccf77f24e456f99fdc65`. Não aplicado remotamente, não integrado à tela e sem publicação.

## Escopo autorizado e estado

Um participante propõe resultado de acordo aceito; somente o OUTRO confirma ou contesta. Contestação permanece sem vencedor homologado até decisão justificada do Admin global existente. Estados finais possíveis: lado criador, lado aceitante, empate, cancelado e inconclusivo. Não há importação automática de resultados, pagamentos nem obrigações reais. Uma proposta por acordo; nenhuma reabertura/correção automática depois da finalização.

A migração adiciona `apostuca_private.results`, `result_audit` e `result_requests`, todas com RLS e sem grants diretos. As únicas entradas são `public.apostuca_result_command(action,payload,request_key)` e `public.apostuca_result_detail(proposal_id)`, wrappers SECURITY INVOKER de núcleos privados com search_path vazio. Não aceita ator, vencedor por ID arbitrário, quantidade ou papel fornecido pelo cliente. `creator` e `taker` referem-se aos IDs estáveis gravados no acordo; nunca ao autor da contraproposta nem ao username atual.

Admin global: a mesma conta canônica de `modules/admin-access.js` e das RPCs Pick'em, resolvida por `auth.uid()` contra `auth.users.email` no servidor. JWT `email` fornecido no teste e `user_metadata` não concedem acesso. Não cria papel, tabela de Admin nem promoção. A lista `fantasy_private.admins` é específica da Pastola e não foi reutilizada como autorização global. O email nunca entra nos DTOs. A ação administrativa só aceita estado contestado e exige justificativa entre 10 e 1.000 caracteres.

Cada mutação adquire trava por ator/request e trava de linha da proposta. O request guarda comando e resposta: replay exato devolve a resposta original; mesma chave com outro conteúdo falha. Confirmação, contestação, decisão e cancelamento competem pela mesma linha. Resultado, evento, auditoria, notificação e request fazem parte da mesma transação. Só pode existir um resultado por acordo; final não pode ser decidido novamente. A auditoria é append-only para update/delete; as tabelas não têm escrita de cliente.

## APIs e notificações internas

- `propose`: `{proposal_id,outcome,reason}`; participante de acordo aceito, sem resultado existente.
- `confirm`: `{proposal_id,result_id}`; outro participante, estado pendente.
- `dispute`: `{proposal_id,result_id,reason}`; outro participante, estado pendente.
- `adjudicate`: `{proposal_id,result_id,outcome,reason}`; Admin global, estado contestado.
- Outcomes: `creator`, `taker`, `draw`, `cancelled`, `inconclusive`. Não envie username como resultado.

O detalhe privado entrega somente o termo acordado, snapshots dos dois participantes e razões de resultado, sem contrapropostas ou negociações privadas de terceiros. Terceiros e convidados não acessam. Admin consulta por ID somente os casos contestados ou os que ele próprio decidiu; uma fila administrativa paginada e os links de navegação ainda precisam de integração/revisão. A contagem pública e a janela de histórico NÃO são ampliadas.

Notificações persistentes: `result_proposed`, `result_disputed`, `result_confirmed`, `result_adjudicated`. Proposta/contestação/confirmação notificam o outro participante; decisão Admin notifica os dois (exceto o ator se ele também participa). Payload da caixa contém ID da proposta e tipo, sem justificativas ou valores privados. O feed central já lê a tabela; a apresentação dos novos tipos recebeu rótulos no modelo compartilhado durante a revisão; a UI de confirmação/contestação continua desligada. Não envia email; não toca wrapper `command`/`email_base_command`, settings, aceites das regras ou preferências. Instalação requer V6, notificações e preparação email OFF existentes. Não incluir novos tipos em templates/workers de email nesta etapa.

## Decisões pendentes — não confundir com autorização de resultado

1. **Cancelamento antes da homologação:** o legado permite a qualquer participante cancelar acordo aceito. O candidato conservador bloqueia mudança de estado/cancelamento desde que existe proposta de resultado, inclusive pendente/contestada. Isso evita apagar uma contestação por cancelamento concorrente, mas ALTERA a regra antiga e exige aprovação antes de publicação. O requisito obrigatório já definido é impedir apagar saldo homologado; congelamento antecipado é premissa para revisão. Alternativa a discutir: cancelamento bilateral ou decisão Admin antes de homologar, com evento explícito, sem apagar histórico. Um cancelamento que vence a corrida ANTES da proposta de resultado continua válido e impede propor. Não há fluxo de reversão pós-homologação; deve ser revisado separadamente com lançamentos compensatórios caso necessário.
2. **Saldo assinado:** o contrato define quantidades assimétricas: se `creator` vence, recebe `taker_due`; se `taker` vence, recebe `creator_due`. Transformar isso em +Q para vencedor e −Q para perdedor, acumulado público de pontos fictícios, é uma suposição adicional ainda não aprovada. O candidato guarda vencedor/outcome, NÃO grava ledger nem saldo e devolve `accounting_enabled:false`, mesmo finalizado. Um empate/cancelado/inconclusivo não tem vencedor. Não somar quantidades dos dois lados.
3. **Total Apostado:** “risco próprio em acordos aceitos, excluindo cancelados” permanece sem aprovação. Não foi implementado e não pode ser inferido da autorização do resultado.
4. **Histórico e privacidade pública:** preservar exatamente os 30 dias após `closes_at` para terceiros; participantes preservam histórico autorizado. O permalink do pacote paralelo remove apenas o LIMIT 200. Isso NÃO aprova período para agregados públicos futuros. Esta migração não muda `state()`, permalink ou a janela; não converte demo por username em saldo público. Publicar saldo só depois de confirmação bilateral/decisão Admin E revisão da fórmula, período e exposição.
5. **Admin participante:** a regra solicitada não exclui Admin que também participe do acordo. O candidato permite decisão após contestação nessa situação, com auditoria/justificativa; política de conflito de interesse precisa ser explicitada antes de ampliar o uso.
6. **Momento de propor:** sem prova/importação automática e sem prazo de validação definido, o candidato aceita proposta manual após aceite, inclusive antes de encerrar o evento. Definir eventual bloqueio por horário é decisão de produto adicional; ainda assim a outra parte precisa confirmar e pode contestar.

## UX mínima recomendada — integração ainda desligada

Na mesma ficha de acordo e dentro da `.shell`/header canônicos, mostrar o termo aceito e os dois lados com nomes e critérios. `Informar resultado` abre controle compartilhado `select.input`: nomes + resultados acordados, Empate, Cancelado, Inconclusivo; justificativa legível e ação `Enviar para confirmação`. Nunca pré-selecionar vencedor. Não importar resultado de partida automaticamente.

Quem propôs vê `Aguardando confirmação de [outro participante]`; não vê botão confirmar. O outro vê a proposta e justificativa com `Confirmar resultado` e `Contestar`, esta com razão obrigatória. Mostrar claramente `Saldo pendente` durante validação/contestação; enquanto a métrica estiver bloqueada usar `Contabilização pública ainda indisponível` após homologação, sem apresentar saldo inventado.

Contestação mostra `Aguardando decisão do Admin`. No painel já protegido por Admin, exibir somente termo aceito, proposta e contestação e exigir seleção explícita de resultado + justificativa antes de decidir. Depois, mostrar decisão, motivo e data. Usar texto seguro (`textContent`), foco visível, labels, alvos 44px, teclado/toque e estado `aria-live` na confirmação. Manter contextos Copa Junge/CJ7 e os tokens existentes. Não há componente visual novo nesta entrega; não houve validação de viewport/teclado de UI integrada.

## Verificação

`node --check tests/apostuca/results.test.mjs` valida sintaxe. A suíte real é opt-in para coordenar um único cluster sintético no macOS: `APOSTUCA_RESULTS_DB=1 node --test tests/apostuca/results.test.mjs`.

Abrange convidados, não participantes, autoconfirmação, campos de spoofing, metadata falsa, ID de resultado desatualizado, Admin global, justificativa, replay/chave reutilizada, empate/cancelado/inconclusivo, rollback por notificação, corridas propose/propose, confirm/dispute, confirm/confirm com mesma chave e propose/cancel, preservação wrapper e email OFF. Fixtures exclusivamente sintéticas; não consulta nem decide propostas reais. Teste SQL remoto/advisors não executado por restrição expressa de trabalho local.


### Execução desta preparação (2026-10-19)

- Sintaxe Node e `git diff --check`: OK.
- Regressões leves `client.test.mjs`, `email-preview.test.mjs`, `terms.test.mjs`: **11 testes passaram**; suíte SQL de resultados ignorada na execução leve por opt-in.
- Duas tentativas de iniciar o ÚNICO cluster descartável: sandbox recusou `shmget` com `Operation not permitted`; execução escalada autorizada falhou em `initdb` com `No space left on device` para segmento SysV de 56 bytes. O limite é de IPC, não disco. Ambas falharam antes de iniciar cluster/aplicar SQL. Nenhum arquivo de auditoria de cluster foi criado, pois o ponto `start` não foi alcançado. Nenhum IPC desconhecido foi limpo. O parent confirmou seu cluster anterior parado e auditoria `segments:[]`; sem evidência de segmento próprio recuperável, nenhuma terceira tentativa foi feita.
- **Situação inicial superada pela validação local abaixo.** A primeira entrega não tinha validação SQL; a nova execução verificou o candidato sem mudar seu SQL. Publicação e decisões de produto continuam pendentes.
- Nenhum arquivo principal compartilhado, header, `services/apostuca.js`, `modules/apostuca.js`, workflow email, flag ou dado real alterado.


### Continuação: validação SQL concluída

Na inspeção havia32 segmentos SysV e nenhum PostgreSQL ativo. Nenhum ID existente aparecia nos audits de clusters concluídos. Um único segmento novo, ID34603018/chave0x0cd39063,56bytes,NATTCH0,CPID25548 morto, CTIME20:30:45, coincidiu com a chave decimal215191651 e horário20:30:46.161 do erro da própria fixture `apostuca-synthetic-ELLvWY`. O stderr identifica filho25595, não CPID25548; o vínculo foi estabelecido pela chave exata, diretório/horário e comparação com os31 segmentos anteriores, não por uma correspondência de PID que não existe no log. Removido somente esse segmento comprovado. Os31 desconhecidos ficaram intactos, sem elevar limites do sistema nem encerrar serviços do usuário.

Executado escalado uma vez: `APOSTUCA_RESULTS_DB=1 APOSTUCA_DB_AUDIT=/tmp/apostuca-results-validated-db-audit.jsonl node --test --test-concurrency=1 tests/apostuca/results.test.mjs`. **8 testes passaram,0falhas,0skips**, incluindo7subtestes+raiz. O cluster próprio PID27279 iniciou e encerrou normalmente; auditoria final `segments:[]`. Ver `results-tests-passed.txt`, `results-db-audit.jsonl` e `results-ipc-proof.json`. Não houve SQL remoto, publicação, envio de email ou alteração no pacote WhatsApp. Na etapa aa22942 o SQL/hash do commit47c3d7a permaneceu igual; a correção posterior de justificativas abaixo altera esse hash.


### Revisão independente e correções técnicas

Revisor delegado `/root/whatsapp_review`, sem autoria do backend, leu SQL/callers/Admin/notificações/testes. Encontrou justificativa composta só de whitespace aceita e quatro tipos novos invisíveis no apresentador de notificações. Corrigidos: trim usa a mesma lista de whitespace do cancelamento canônicoV5 antes de validar tamanho; modelo compartilhado reconhece os quatro avisos e usa exclusivamente linkCJ7 porUUID. Não conecta a UI de resultados nem ativa recurso/contabilização/email.

Reprodução SQL pré-correção falhou nos casos de justificativa vazia de proponente/Admin; cluster encerrou limpo. Depois: **9/9 SQL e15/15 leves passaram,0falhas,0skips**. Nova cobertura de termos aceitos sem escrita viaAPI, resultados finais/auditoria/requests sem DELETE, notificações com campos mínimos e isolamentoRLS. Nenhum empate/inconclusivo forçado a um vencedor, nenhuma arbitragem por timeout.

SQL SHA256 corrigido: `49c97b1c59de5a58174f07d6b399c7ce1f6382b2a6c8617d4a0adad91dc0c4b0`. Não usar o hash906b8206 como arquivo final. Logs em `results-review-tests-passed.txt`, `results-review-light-passed.txt` e `results-review-db-audit.jsonl`; todos os clusters desta revisão encerrados com segmentos próprios vazios. WhatsAppf47b717 não alterado; nenhuma operação remota realizada. Produto/volume/fórmula/período público continuam pendentes, mesmo com verificação técnica aprovada.
