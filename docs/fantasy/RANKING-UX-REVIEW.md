# Ranking Pastola — revisão local de UX/UI

Base: `b6a9f772d4678f4a74266a82f37357b1af7dc7f5`. Auditoria e capturas realizadas antes da release. Header/menu/notificações não foram editados. A aplicação da migração privada está registrada em MY-SCORE-SUMMARY.md.

## Captura e achados

1. **Ranking parcial atual (desktop): funcional, hierarquia fraca.** Captura no navegador local do Mac, em 1440×1000. Fundo dos nomes mais claro que os demais campos, números alinhados à esquerda e cinco colunas com pouca distinção entre pontos e dinheiro. Aviso, explicação e caption repetem o estado parcial. Evidência: `/tmp/pastola-ranking-ux-before-desktop.png`.
2. **Ranking parcial atual (mobile): contexto excessivo e comparação difícil.** Em 390×844, a explicação longa antecede os dados e a largura dos cabeçalhos empurra valores para rolagem horizontal local. O documento respeita a shell. Evidência: `/tmp/pastola-ranking-ux-before-mobile.png`.
3. **Proposta local: leitura direta, sem mudar a classificação.** Uma superfície neutra; nome branco; pontos em destaque, tabulares e à direita; patrimônio com variação assinada abaixo, sem uma quinta coluna. Posição centralizada em 48px no desktop e 32px no mobile, suficiente para dois dígitos. Contexto parcial único, cobertura e coleta visíveis, explicação em disclosure nativo. Evidências após: `/tmp/pastola-ranking-ux-after-desktop.png` e `/tmp/pastola-ranking-ux-after-mobile.png` (escalações sintéticas).

## Validação

- 320/390/820/1440px: largura do documento igual à viewport; tabela cabe no contêiner. Numerais à direita, posição centralizada, fundos das células transparentes sobre uma superfície comum.
- Modo homologado separado; ausência de snapshot conserva “Sem projeção disponível”; nenhuma nota, posição ou valor recalculado no frontend.
- Teclado abre a explicação; atualização conserva o disclosure aberto. Renderização usa `replaceFantasyHtml`, componente existente que preserva foco e evita substituir markup idêntico.
- Axe: zero violações no Ranking. Um resultado inconclusivo de contraste no `select` canônico, conferido por estilos computados: texto/fundo 18,49:1. Estados positivos/negativos conservam sinal além de cor.
- Não houve teste com leitor de tela físico; a revisão visual e automatizada não equivale a certificação WCAG completa. Redução de movimento herda o sistema existente; não há animação nova.

- Regressão consolidada: 129 testes passaram, incluindo banco PostgreSQL real e integração do resumo autenticado. Advisor de segurança executado somente no banco temporário: sem apontamentos. O resumo de pontos passou axe após correção da lista de definições (zero violações).

## Escopo separado

Campinho público foi excluído desta release: proposta e protótipo permanecem na frente de preparação, aguardando confirmação específica. Nenhum payload público ou RLS de tabelas foi ampliado. O novo resumo privado de Meu time usa a migração autenticada de leitura documentada em MY-SCORE-SUMMARY.md. Sem essa RPC, a interface mostra “Pendente” e mantém o fluxo oficial disponível.

## Release e rollback

Rebase/cherry-pick dos commits desta frente sobre o main liberado; repetir testes afetados e conferir header/notificações. O refinamento do Ranking é apenas apresentação e pode ser publicado independentemente da migração de Meu time. Para desfazer, reverter apenas os commits escolhidos desta frente, sem reset, sem tocar snapshots, pontos, preços ou saldo. Não publicar o protótipo sintético como rota do produto.
