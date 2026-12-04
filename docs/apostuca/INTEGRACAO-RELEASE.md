# Apostuca — integração local para revisão

Estado: preparada, sem push, publicação ou SQL remoto. A autorização humana de publicação integrada continua pendente. Esta especificação substitui instruções de aplicação separada dos dois pacotes históricos.

## Base e escopo

Base remota conferida por fetch somente leitura: `4a1aa3aa9a4f3dc305bfccf77f24e456f99fdc65`.
Integra resultados/Pastucômetro `de8ea59495f3143f2a5ad6443af267c1ba031da6` e permalink/WhatsApp `f47b7172a171894ab88431a0eab8da498ebdcf66` numa branch isolada. Árvore original e alterações de fotos/FACEIT/.maestri preservadas.

Mantém o registro de propostas de pastéis reais, os termos explícitos por desfecho e identidades autenticadas pelo servidor. Sem carteira, pagamentos, entrega, importação automática ou resultado por timeout. Email permanece OFF. Compartilhar abre um rascunho editável; só o usuário pode navegar ao WhatsApp/enviar.

## SQL de publicação (somente após autorização)

Pré-condição: base V6 anterior de Apostuca já instalada, com notificações/convites e wrapper de email existente OFF. Não é instalador independente de banco vazio. Faça preflight somente leitura das definições/objetos/versões antes da execução.

Execute **apenas** `supabase/releases/migrate-apostuca-integrated.sql`, uma vez. SHA256:
`61170f6505a30814eb90a111da81b296e28cf6935764cb1db8c9ca585a48bf8a`.

O builder valida estes componentes inalterados e os reúne em uma única transação nesta ordem:

1. `migrate-apostuca-public-proposal.sql`: `dde61cabf0d283d544473cdcb50674e54c5346f7b24bdaedbe98c59ce79f39d8`.
2. `migrate-apostuca-results.sql`: `49c97b1c59de5a58174f07d6b399c7ce1f6382b2a6c8617d4a0adad91dc0c4b0`.
3. `migrate-apostuca-meter.sql`: `7389a9f54c396da162c9640baa2d000283d8045553d6aa5ecfb298c53a2502bc`.

Não execute componentes novamente junto do artefato. A transação evita expor RPCs de resultados antes do ledger estar instalado. O teste injeta erro imediatamente antes do COMMIT: todo DDL/grants é revertido e os fingerprints de termos/acordos e wrapper anterior permanecem iguais.

## Schema e grants

- Permalink: leitura pontual, estrita janela pública30dias, null uniforme para inválido/ausente/fora da janela. Somente termos originais/acordados e snapshots públicos, sem contraproposta privada, eventos ou IDs Auth. RPC pública SECURITY INVOKER e núcleo privado SECURITY DEFINER com search_path vazio; EXECUTE anon/authenticated somente leitura. Não amplia autorização de participante nem de convites.
- Resultados: tabelas privadas results/result_audit/result_requests, RLS e sem grants diretos. RPCs autenticadas com identidade auth.uid e Admin canônico existente, sem confiar em metadata/submittedIDs. Proposta de resultado por participante, confirmação/contestação exclusivamente pelo outro, resolução de contestação por Admin com motivo. Primeira proposta bloqueia cancelamento, preserva identidades/termos e registra auditoria imutável. Notificações transacionais de resultado; wrapper/preferências de email preservados.
- Pastucômetro: proposals.edition default/check imutável COPA_JUNGE_7; realized_entries privado/RLS/imutável e único por resultado/participante, trigger final insere exatamente duas entradas. Somente homologação bilateral/Admin produz +/− a quantidade devida no desfecho acordado (o vencedor recebe o risco do outro lado), empate/inconclusivo zero. Sem backfill automático de resultados legados; pré-condições rejeitam dados incompatíveis. Agregado público por edição, sem limite200/30dias; não mistura CJ League. Detail/overview e fila Admin autorizados. Nenhuma nova permissão direta de escrita em tabelas.

## Validação final

- SQL integrado real em PostgreSQL descartável:28/28, incluindo rollback intencional, RLS/grants, replay/concorrência, termos anteriores, convites,30dias versus agregado da edição e emailOFF/outbox0.
- Regressão resultados:9/9; modelos cliente/termos/compartilhamento/notificações e reprodutibilidade do release:28/28. Total65 testes dessas três execuções,0skip/fail.
- Navegador com PG real sintético: resultados/contestação/Admin/medidor, login compartilhado, identidades, teclado e foco, troca de conta, compartilhamento e permalink. Larguras320/390/768/1280, sem overflow de documento ou errosJS. Apenas4 comandos sintéticos de resultado; compartilhar acrescentou0 mutações.
- Navegador estático complementar: permalink deslocado do feed/uppercase, inválido/ausente/antigo uniformes, histórico próprio antigo, rascunho editável/cópia fallback/foco;0 comandos e0 navegação/envio WhatsApp.
- Capturas finais: meter-screenshots (seis estados × quatro larguras), integrated-screenshots (share quatro larguras e modalAdmin320/1280), public-proposal-screenshots e share-screenshots. JSONs mantêm resultados brutos.

## Contraste manual dos inconclusivos automáticos

Axe não encontrou violações; alguns modais retornam um item inconclusivo color-contrast por sobreposição da camada nativa do dialog e/ou SVG de chevron canônico no select. Preservei os inconclusivos em vez de convertê-los em aprovação automática. Inspeção visual das capturas320/1280 e cálculo sRGB sobre painel opaco #13131A: branco18,49:1 e texto #9CA3AF7,28:1. Título, explicações e select ficam no viewport; o chevron ocupa padding à direita e não cobre texto. Evidência: integrated-modal-audit-raw.json e integrated-modal-manual-contrast.json. Isto não certifica leitor de tela/sistemas nativos.

## Recursos e incidentes locais

Fixtures, servidores e sessões próprias de navegador encerrados; os audits registram start/stop dos clusters e nenhum segmento próprio restante. Tentativas de teste PG dentro do sandbox falharam antes de instalar schema. Dois marcadores IPC de56bytes foram identificados por chave exata, horário, PID morto e NATTCH0 e removidos individualmente; evidências preservadas. Segmentos de terceiros e limites do sistema não foram alterados. A execução final serializada fora do sandbox passou. Não houve SQL de produção nem envio externo.

## Rollback sem destruição

Antes do COMMIT: falha reverte a transação inteira. Após COMMIT: restaure o frontend anterior e desative a UI nova; preserve schema, resultados, ledger, auditoria e proteções de cancelamento/termos. A UI antiga pode mostrar cancelamento, mas o backend deve continuar rejeitando quando já existe resultado.

Para interromper novas escritas de resultado, após autorização operacional específica, revogue EXECUTE de **ambas** `public.apostuca_result_command(text,jsonb,uuid)` e `apostuca_private.result_command(text,jsonb,uuid)` para authenticated/PUBLIC/anon. O núcleo já não tem grants diretos. Mantenha o restante de propostas/auth/convites/email intacto. Falha numa nova projeção de leitura pode exigir revogação das correspondentes RPCs pública e privada, preservando state existente. Corrija por migração aditiva; não DROP/DELETE nem desfaça contabilizações imutáveis.

Em resultado incerto de aplicação, confira objetos/versões/grants/fingerprints por leitura antes de qualquer retry. Nenhuma política de reabrir/corrigir resultado homologado foi inventada; exigiria regra explícita e auditoria compensatória.
