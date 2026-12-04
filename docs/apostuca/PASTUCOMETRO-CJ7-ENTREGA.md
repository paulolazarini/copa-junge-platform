# Pastucômetro CJ7 e resultado bilateral — candidato completo local

Base4a1aa3a + backend revisado9772ca1. Regras confirmadas pelo usuário: bloquear cancelamento desde o primeiro resultado; agregar toda ediçãoCJ7; Total apostado é risco próprio nos acordos aceitos sem cancelados. A confirmação é de produto, não autorização de SQL/publicação nem ativação de email. WhatsAppf47b717 separado.

## Dados e cálculo

Agrupa no PostgreSQL pelo UUID estável da conta e edição imutável `COPA_JUNGE_7`, nunca username ou lista da tela. Retorna somente chave pública opaca derivada por edição, username/avatar e três agregados. Nome/avatar são o snapshot público da participação aceita mais recente. Duas contas com mesmo nome continuam distintas; mudar nome não divide o histórico. Nenhuma leitura de contrapropostas, motivos ou Auth é incluída no ranking.

Acordos aceitos: conta uma participação por acordo cujo estado continuaaccepted, excluindo resultado finalcancelled. Aceito sem resultado e resultado pendente/contestado contam volume, mas ainda não saldo. Empate/inconclusivo contam acordo/risco e têm saldozero. Cancelamento antes do resultado e cancelado homologado excluem acordo/volume; não apagam termos nem auditoria.

Risco próprio: criador arrisca `creator_quantity/creator_due`; aceitante arrisca `taker_quantity/base`. Se criador vencer, recebe+taker_risk e aceitante−taker_risk. Se aceitante vencer, recebe+creator_risk e criador−creator_risk. Exemplo: criador arrisca2, aceitante3; volume é2para criador e3para aceitante. Vitória do criador soma+3/−3, vitória do aceitante soma−2/+2. Sem depósito, carteira, dinheiro, transferência ou obrigação de entregar pastéis.

Normalização explícita: v3(base/creator_due), v4aceita(taker_quantity/creator_quantity), v5valoresfixos. V4sem quantidade é proposta, nunca acordo. Quantidades precisam ser inteiras1a1.000.000; normalização remove só escala decimal de valores já inteiros, sem arredondar. Instalação recusa um acordo incompatível, sem omiti-lo silenciosamente. SQL/testes locais cobrem as três versões. Não foi feita inspeção de dados reais nesta preparação; conferir compatibilidade por leitura na prévia autorizada.

Não há LIMIT200 nem filtro30dias no agregado. Edição pertence ao acordo, não à data de homologação. CJLeague/CJ6 não são opções. A colunaedition é gravada no servidor também para propostas livres e não pode ser alterada. Futuras edições exigem migração específica; a janela pública30dias do pacoteWhatsApp permanece separada.

## Resultado e segurança

Um participante informa; só o outro confirma ou contesta. Admin global existente decide somente contestados, com justificativa legível. O servidor resolve Admin por `auth.uid()`→`auth.users.email` canônico; sem metadata, novo papel ou promoção. Sem timeout, importação automática ou resultado forçado para empate/inconclusivo.

Cancelamento bloqueado desde o primeiro resultado por trigger na proposta, inclusive chamadas antigas. Trava de linha serializa proposta/resultado/cancelamento e chave por ator serializa replay. Resultado final e termos aceitos não mudam. Lançamentos realizados são privados, imutáveis, únicos por resultado/participante e gerados na mesma transação da homologação. Qualquer falha reverte resultado, lançamento, evento, notificação e request. Não existe endpoint para inserir/remover saldo. Resultado finalcancelled/draw/inconclusive gera dois lançamentoszero. Não há backfill automático: instalação recusa resultados já finais sem revisão explícita.

Detalhe exige participação ou Admin autorizado no caso contestado/decidido. Só termo aceito, snapshots allowlisted, justificativas e deltas desse acordo; não concede negociações privadas ao Admin. Fila Admin paginada por cursor estável,30porpágina. Overview só mostra status de resultados do próprio participante; pessoas de ofertas privadas rejeitadas não recebem ação de resultado. RPC pública de ranking é somente leitura com allowlist; wrappers públicos SECURITY INVOKER, núcleos privados com search_path vazio e grants limitados. RLS sem acesso direto a resultados/ledger.

Notificações internas: proposta, contestação, confirmação e decisão. Modelo compartilhado apresenta os quatro tipos com link confiávelCJ7; motivos/quantidades não entram na caixa. EmailOFF, sem mudar templates/workers/preferências/consentimento, sem outbox de QA. Reutiliza authmodal/header/shell/tokens/Pastuca original. Conta continua ligada por “Minhas Apostucas” e Meu histórico, agora com resultado/saldo do acordo.

## UI

AbaPastucômetro mostra username/avatar, acordos, Totalapostado e saldo. Tabela larga rola em região local acessível, não no documento. Diálogo de resultado mostra os dois lados, termo aceito, critério e quantidades; não pré-seleciona vencedor. Estados: aguardando confirmação, aguardandoAdmin, homologado. Fila aparece somente após autorização server-side. Troca de conta encerra diálogo privado, limpa fila/cursor/status e recarrega. Foco permanece no modal e retorna ao botão original ou aba visível após a fila se atualizar; região da tabela aceita setas esquerda/direita com rolagem instantânea local; Escape bloqueado durante envio; pedidos incertos preservam chaveidempotente.

## Validação e limites

SQLmeter7/7; migração sobre acordos anteriores1/1; regressõesresultados9/9; testesleves16/16. Inclui contratos, nomes iguais/renomeação, mais201acordos e prazo100dias atrás, exclusão de cancelados, saldobilateral/Admin, conta indevida, grants, replayconcorrente, confirm/dispute, rollback de lançamento e imutabilidade. Testes só em PostgreSQL descartável; nenhum acordo real decidido ou alterado.

Browser pontaaponta usa esse PostgreSQL via gatewayloopback com sessões sintéticas. Capturas320/390/768/1280 de ranking, proposta de resultado, confirmação pendente, homologado, contestado e filaAdmin. Sem errosJS/overflowdocumento/violações automáticas. Alguns estados do modal têm1checkinconclusivo de acessibilidade; não é certificação com leitor de tela. Dados e métricas de performance locais não certificam CWV em produção. Evidência final e auditorias anexadas após encerramento.

## Coordenação da fila — antes de qualquer SQL/publicação

1. Congelar uma base main/schema por vez com os responsáveis pelo email e WhatsApp. Este candidato altera `modules/apostuca.js`, `services/apostuca.js`, `styles/apostuca.css`; WhatsApp altera os mesmos. Integrar por merge/rebase revisado, preservando ambos os hooks/allowlists e testar o resultado. Não sobrescrever arquivos completos nem misturar foto/linksFACEIT/maestri da árvore original. Não cherry-pickar pacote antigo53cdf07.
2. Confirmar autorização específica dos dois SQLs/hashes e do frontend integrado. Congelar qualquer fila de resultados durante instalação; exportar definições/grants/fingerprints. Prévia somenteleitura: V6/emailOFF, nenhuma função/tabela nova já instalada, nenhum resultadofinal, termos aceitos das três versões válidos e toda agendaCJ7. Uma divergência interrompe a migração para revisão, sem backfill ou liquidação.
3. Aplicar primeiro `migrate-apostuca-results.sql` revisado, depois `migrate-apostuca-meter.sql`, em ordem e somente após liberação. As transações são separadas e têm guards; falha do segundo deixa resultado preparado mas UI ainda não publicada. Não repetir DDL cegamente. Não ativar email. Verificar RPC/grants/RLS, ausência de acesso direto, cadeias existentes, contagens/fingerprints dos campos anteriores de acordos e termos intactos (comparar propostas sem a nova colunaedition) e settingsOFF; executar advisors no ambiente autorizado.
4. Só então publicar frontend integrado explicitamente aprovado e fazer QA de produção exclusivamente por leitura. Teste de criação/confirmação/Admin continua em ambiente sintético. Registrar deployment/hash final e contextoCJ7. WhatsApp tem sua aprovação própria e pode ocupar outro slot; não publicar por causa da aprovação das regras do Pastucômetro.
5. Se precisar recuar frontend, manter dados/auditoria/ledger. Nunca remover trigger de cancelamento ou apagar lançamentos para “resetar”. Sem endpoint de correção/estorno nesta entrega; correção excepcional futura pede regra específica e lançamentos compensatórios auditados. Não há rollback destrutivo preparado/executado.
