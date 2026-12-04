# Apostuca: odds abertas e cancelamento justificado — revisão local

Base: `86303efbc97bbd5f23877091c274ae4bbb7b30a5`. Branch: `feature/apostuca-open-odds`, checkout isolado em `/tmp/simulador-cj-apostuca-open-odds`. Não incorpora o rascunho obsoleto de remoção de odds. Nenhum push, deploy ou escrita em produção nesta revisão. Jogadores, Pastola, fotos e prévia publicada permanecem fora do diff.

## Contrato aprovado

- Nova proposta `pastries-open-odds-v4`: palpite/confronto, critério, prazo, odd e lado que recebe o multiplicador. Sem quantidade inicial e sem aceite direto desse modelo vazio.
- Interessado envia uma oferta com quantidade base. Ambos veem os dois compromissos finais e respectivos usernames. Odd 3 com base 10: multiplicador para interessado => criador recebe 10 / entrega 30; multiplicador para criador => recebe 30 / entrega 10.
- Oferta e contraproposta são versões imutáveis, privadas para autor/destinatário. Somente destinatário aceita, recusa ou contrapõe; somente autor retira. Contrapor marca a versão anterior como substituída; não altera seus termos. Outras negociações continuam abertas até um acordo.
- Aceite serializado por proposta: um único acordo congela versão, participantes e quantidades. As demais ofertas deixam de aceitar, mantendo seu histórico privado. O autor não aceita seus próprios termos e não assume a identidade de outro usuário.
- Frações finais são rejeitadas, nunca arredondadas. Quantidades inteiras positivas até 1.000.000; odds positivas até 1.000.000 com seis casas decimais, cálculo BigInt/NUMERIC exato.
- Prazo conferido no servidor depois do lock. Confrontos seguem agenda confiável, antes do início; propostas livres têm prazo próprio e contrapropostas não o prorrogam.
- Microcopy de proposta livre: **Se o palpite acontecer / Se o palpite não acontecer**. Critério detalhado separado. Empate, cancelamento da partida ou resultado inconclusivo não geram obrigação; inconclusivo não equivale a palpite falso.
- Sem depósito, carteira, pagamento, importação de resultado, liquidação ou entrega rastreada.

## Cancelamento solicitado

Criador pode cancelar a proposta aberta, inclusive vencida. Interessado que apenas ofertou pode retirar a própria oferta; não pode cancelar toda a proposta de outro. Após acordo, criador **ou aceitante** pode cancelar unilateralmente com justificativa escrita de 1–1000 caracteres após trim. Não exige anuência da outra parte. Campos de controle inválidos são recusados; conteúdo é dado, sempre escapado na UI.

A aba **Canceladas** mostra o registro e preserva participantes, termos, versão, aceite original, motivo, autor e data do cancelamento. Legado já cancelado antes desta migração não recebe justificativa inventada. A corrida aceite/cancelamento é serial: se aceite veio antes, cancelamento mantém esse acordo no histórico; se cancelamento veio antes, aceite não ocorre. Dois cancelamentos concorrentes geram um só evento.

## Botão e acessibilidade

`Registrar proposta` começa com `disabled` nativo. Só habilita após campos obrigatórios válidos e checkbox marcada. Mudar tipo, direção ou termos limpa a ciência. Prazo passado, odd inválida e justificativa em branco impedem envio. Texto auxiliar em região de status explica o que falta. Request em curso bloqueia duplo envio; erro de servidor preserva campos e permite retry com a mesma chave de idempotência. Validação do servidor permanece independente da UI. Modal mantém Tab/Shift+Tab, Escape e retorno de foco.

## Migração preparada, não aplicada em produção

Arquivo: `supabase/migrate-apostuca-open-odds.sql`, após a migração inicial existente. É transacional e não atualiza/backfilla/reprecifica linhas históricas.

- Acrescenta direção, destinatário, vínculo da versão e dois compromissos explícitos a `terms`, com constraints por versão. O campo derivado legado continua intacto; a leitura da v4 usa as quantidades novas. Libera base nula apenas para o modelo inicial v4.
- Mantém a implementação v3 como `legacy_command`, revogada para API roles; o dispatcher privado a usa somente para propostas legadas. Wrapper público continua SECURITY INVOKER; núcleos privados com search_path vazio e identidade de `auth.uid()`.
- RLS de termos passa a incluir destinatário. API roles continuam sem grants diretos de tabelas. Leitura pública projeta modelo inicial/acordo selecionado; ofertas de terceiros não aparecem nem em eventos de outras negociações.
- Adiciona motivo e autoria de cancelamento. Constraint de propostas permite estado cancelado conservando acordo anteriormente aceito, sem mudar participantes ou quantidades.
- Propostas antigas continuam no contrato v3. Acordos antigos não são convertidos. Cancelamento novo exige motivo também no legado.

## Plano de release para revisão

1. Revisar este diff e aprovar separadamente a publicação/migração. Confirmar main atual e preservar commits concorrentes.
2. Durante janela de atualização, fechar a flag do Apostuca e aguardar requests em curso. Conferir existência/versão do schema e disponibilidade do backup operacional habitual.
3. Aplicar somente a migração de upgrade, uma vez; verificar RLS, grants, funções, integridade das versões e advisor focado na feature. Não recriar schema inicial nem cadastrar apostas de smoke test.
4. Publicar frontend compatível com v3/v4, conferir assets, rota, login e estado por leituras públicas. Reabrir a flag após validação autorizada.
5. Rollback não destrutivo: fechar flag e restaurar estático anterior; preservar schema novo e todos os registros. Não restaurar a função v3 sobre acordos v4 nem executar rollback destrutivo de colunas/termos.

## Evidências

Testes automatizados e gateway executados em PostgreSQL descartável e Docker local, com contas sintéticas. Evidências do novo gateway em `open-odds-gateway-evidence.json`; matriz do navegador em `open-odds-browser-evidence.json` e capturas em `open-odds-screenshots/`. Métricas locais não representam produção. Não se testou nem cancelou aposta real.

## Resultado desta revisão

- 98 resultados de testes Node aprovados, sem falhas; inclui legado, permissões/RLS, concorrência, prazo, cálculo, cancelamento e regressões de Jogadores, navegação, Auth e Pick’em.
- Dez cenários aprovados no gateway real local GoTrue + PostgREST + Kong + PostgreSQL.
- 15 verificações de fluxo de navegador aprovadas, com criador e aceitante sintéticos. Capturas em 320/390/768/1280, sem overflow persistente, margens canônicas e zero violações axe no conteúdo. Modal de registro também auditado sem violações.
- Justificativa com marcação HTML foi exibida literalmente, sem elemento executável. Visitante autenticado fora do acordo não aparece como participante.
- Nenhum teste, criação, aceite ou cancelamento em produção; nenhum deploy nesta revisão.

SHA256 da migração preparada: `ae4ec4f7715ca988a71deb74c1cf4fc1e9e184c444f56e32ecab7584977b4c91`.

Para repetir a QA, inicie uma fixture nova em um terminal com `APOSTUCA_API_PORT=4328 APOSTUCA_WEB_ORIGIN=http://127.0.0.1:4327 APOSTUCA_TEST_DELAY_MS=600 node tests/apostuca/dev-fixture.mjs`; em outro use `PORT=4327 node dev-server.mjs`. Depois execute `node tests/apostuca/open-odds-browser.mjs`. A fixture nunca usa banco remoto; pare com Ctrl+C para remover o PostgreSQL sintético. `node tests/apostuca/run-gateway.mjs` usa apenas imagens Docker já disponíveis, gera credenciais exclusivamente internas ao teste e remove seus próprios containers ao terminar.

Axe deixou uma verificação manual de contraste para os selects por causa da imagem do chevron compartilhado. Revisão do estilo canônico e das capturas: texto `#FFFFFF` sobre fundo sólido `#13131A`, razão 18.49:1; a seta fica no padding direito reservado e não passa sobre o texto. Nenhuma violação detectada.

## Visibilidade da justificativa — decisão do proprietário

O proprietário autorizou expressamente o motivo público por transparência. A aba se chama **Canceladas**. Visitantes, outros jogadores e participantes podem ler o motivo, com autoria por apelido e data já públicas. Antes de confirmar, o modal avisa: “O motivo será público na aba Canceladas, inclusive para visitantes. Não inclua dados pessoais ou sensíveis.” O texto é validado, preservado no histórico e escapado no HTML. Nenhum e-mail de Auth, ID privado de conta ou oferta de terceiro é acrescentado a essa leitura. Texto livre não é incluído em logs de aplicação.

O controle de quem pode cancelar não mudou: criador da proposta aberta; criador ou aceitante do acordo; interessado ainda não aceito só retira a própria oferta. Idempotência, prazos, termos e histórico permanecem preservados.

Validação sobre main `9ae8c2b`: testes Node e gateway locais, além de navegador para os quatro perfis (anônimo, terceiro, criador, aceitante), listas/detalhes, contratos v3/v4, aviso explícito e XSS sintético. Evidências em `cancellation-visibility-browser-evidence.json` e `cancellation-visibility-screenshots/`. O diagnóstico de e-mail é separado, sem código de envio nem infraestrutura implantada.

## Revisão final da V2 sobre `faf9114`

O proprietário autorizou correções e publicação da V2 em 19/10/2026. O legado foi recuperado antes da release; propostas e acordos existentes permanecem no contrato original. A atualização usa uma transação com fechamento da flag, barreira para requests em curso e nova cópia privada imediatamente antes do upgrade. Falha SQL desfaz também o fechamento da flag. A cópia anterior permanece intacta. Isso é uma cópia privada no mesmo banco, sem afirmar backup externo/PITR.

O aviso de manutenção/falha de consulta agora substitui a listagem; não informa que inexistem registros. A criação permanece desabilitada até uma resposta válida com feature aberta. Os três estados (manutenção, falha e vazio real) passaram em 320/390/768/1280, com respostas sintéticas.

A suíte final direcionada nesta base teve 107 testes aprovados, sem falhas. O wrapper transacional foi testado em PostgreSQL descartável: erro forçado mantém o legado aberto e sem upgrade; sucesso mantém snapshot privado e feature fechada para validação. As evidências anteriores de gateway e fluxo continuam registradas acima. Nenhuma proposta real foi criada, aceita, cancelada ou liquidada por QA.

O avatar de quem aceitou foi espelhado para a extremidade direita, preservando texto e identidade; o criador permanece com avatar à esquerda. A ordem de leitura do DOM foi mantida, assim como o fallback e a quebra de nomes longos. Evidências em `participant-symmetry-browser-evidence.json` e capturas locais de quatro larguras.

A release não altera os alertas preexistentes de Pick’em, `rls_auto_enable()` ou proteção contra senhas vazadas; também não adiciona e-mail/WhatsApp nem muda SMTP/Auth.
