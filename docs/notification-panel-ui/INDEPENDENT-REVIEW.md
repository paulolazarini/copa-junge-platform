# Revisão independente

Revisor: agente notification_review, distinto do implementador, delegado explicitamente pela parent. Revisão somente leitura; sem navegador, contas reais ou mutações de arquivos/serviços. Base 5cbb54c, HEAD de implementação inicial f8e5338, seguida de reavaliação do ajuste CSS/teste descrito abaixo.

## Escopo

Acessibilidade, comportamento do popover e troca de rota, privacidade de destinatário, callbacks tardios, Auth/recuperação, dependências ESM Fantasy e testes/evidências conectados. Bugs introduzidos foram separados dos comportamentos preexistentes.

## Achado inicial e correção

P2 em styles/portal-notifications.css: com viewport 768×240, as partes fixas (título/status/paginação/rodapé) podiam consumir toda a altura enquanto somente a lista encolhia; overflow:hidden do painel impedia recuperar as mensagens.

Correção: em max-height:480px, painel usa overflow-y:auto e ol usa flex:none/overflow-y:visible. O painel inteiro rola nessa condição; a rolagem local normal da lista fica preservada nas demais alturas.

Teste de regressão em panel-browser.mjs: cenário 768×240 com 31 elementos confirma panel.scrollHeight>clientHeight, lista com altura positiva, painel dentro da viewport e último botão alcançável por foco. Runner completo após ajuste: PASS. Métricas: painel 146px de altura útil, conteúdo 5516px, lista 5394px, fim do painel 228px numa viewport de 240px. Captura short-768x240.png foi aberta e aceita.

Um primeiro teste desse cenário tentou apontar para o sino quando o painel aberto já o cobria. Foi falha técnica de interação; o runner foi corrigido para fechar o painel com Escape antes de redimensionar e reabrir, sem forçar clique ou contornar restrições. A execução seguinte passou.

## Resultado independente

O revisor confirmou que o P2 foi resolvido e não encontrou novos achados concretos. Veredicto: limpo após o ajuste, condicionado ao PASS do runner, que depois foi obtido.

Não encontrou regressões introduzidas em privacidade, links, callbacks tardios, Auth ou recuperação. Confirmou independentemente que somente os dois módulos de notificações diferem entre snapshots Fantasy; demais dependências são byte-idênticas. Troca de rota foi revisada estaticamente; não foi declarada validada por browser no parecer independente.

O revisor executou 38 testes Node, todos passando, e prepare-fantasy-entry.mjs --check. O ajuste posterior foi exclusivamente CSS/teste e foi reavaliado por ele somente leitura; o implementador executou o runner completo afetado.

Nenhum achado de revisão independente permanece aberto. Sem push/deploy/SQL nesta tarefa.
