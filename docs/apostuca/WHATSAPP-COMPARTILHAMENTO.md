# Compartilhar Apostuca manualmente — preparado, sem publicação

Base `4a1aa3a`, incluindo emails OFF, convites exclusivos e avatares. Nenhum push, deployment, SQL ou envio externo faz parte desta preparação.

O botão público Compartilhar abre um modal com mensagem editável. Abrir WhatsApp leva a `https://wa.me/?text=...`; a própria pessoa escolhe a conversa e confirma o envio no aplicativo. Não há número de telefone pré-selecionado, coleta de contatos, chamada a API de envio ou envio automático. Copiar link funciona independentemente; se clipboard não estiver disponível, o campo fica selecionado com instrução de cópia manual.

A mensagem usa estritamente o termo original público ou o termo acordado identificado pelo servidor. Nunca escolhe a última contraproposta, autor/destinatário de oferta privada ou conteúdo do histórico privado. Valores fixos/acordados mostram os dois cenários e nomes; ODD ainda sem quantidade informa multiplicador e quantidade em aberto. Convite exclusivo identifica o convidado e diz que os demais podem acompanhar. Canceladas, recusadas, em andamento ou expiradas não convidam novos aceites. Nenhuma ação do backend mudou.

URL canônica: `https://www.copajunge.games/apostuca?season=COPA_JUNGE_7&proposal=UUID`. Corrigido o deep link que antes forçava Meu histórico e escondia o card de visitantes. O link agora abre uma visualização individual do registro disponível, inclusive para visitante/terceiro, sem mexer na restrição de participação. Inválido, inexistente ou fora da janela pública mostra o mesmo estado “Link não disponível publicamente”, sem informar a existência do registro. Manutenção/falha de rede continuam estados distintos.

## Permalink histórico preparado em incremento separado

O teto de200 registros foi tratado por uma consulta individual mínima por UUID, mantendo o corte público de30 dias após o prazo de aceite, preparada em `supabase/migrate-apostuca-public-proposal.sql`. Ela devolve somente original/acordo e snapshots públicos, sem IDs internos de pessoas ou negociações privadas. Ver `PERMALINK-PUBLICO-REVISAO.md` para hash, permissões, testes e coordenação. A migração ainda não foi aplicada; publicar o frontend somente após sua liberação e validação.

## Evidências e reprodução

Testes de modelo cobrem isolamento de versões privadas, original/acordado, valores2/6 e3/9, duas orientações da ODD, convite exclusivo, estados encerrados, URL canônica e codificação do texto escolhido. QA de navegador usa fixture estática em loopback, sem banco, sem WhatsApp aberto/enviado e sem comandos de proposta; valida visitante, deep link e indisponibilidade pública, edição, cópia automática/fallback, foco e320/390/768/1280. Auditoria do modal sem violações automáticas; não é certificação completa com leitor de tela.

`PORT=4357 node dev-server.mjs`; `APOSTUCA_SHARE_TEST=1 node tests/apostuca/offer-choice-ui-fixture.mjs`; `node tests/apostuca/share-browser.mjs`. Encerrar servidor/fixture remove apenas config local.
