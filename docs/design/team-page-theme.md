# Tema das páginas individuais de times CJ7

As seis rotas `/times/[teamId]?season=COPA_JUNGE_7` compartilham `times/index.html` e `modules/cj7-team-page.js`. O renderizador da equipe atribui `data-cj7-team` ao conteúdo principal, reutilizando a paleta comum de `styles/cj7-team-theme.css`. O confronto não recebe esse atributo.

- Nome da equipe: variante acessível `--cj7-team-heading-color`, com logo oficial existente à esquerda. Em 320 px a marca permanece ao lado do nome, que pode quebrar linha.
- Retratos oficiais: moldura quadrada de 1 px com `--cj7-team-color`, tamanho 80 × 80 px e padding zero. Imagem quadrada completa em `object-fit: contain`, rente à moldura, com `sizes="80px"` e `srcset` existente. Sem faixas de letterbox ou recorte do rosto.
- Métricas individuais e análise agregada: mesma borda de 1 px e interior transparente. Texto, valores e semântica `dl/dt/dd` preservados. Tabelas densas e cards de mapas mantêm sua apresentação atual.
- Sem tema conhecido, as primitivas usam os tokens neutros do Design System. Nenhuma cor é selecionada por nickname ou inferida do histórico.

O CSS de adaptação da rota é `styles/cj7-team-page-theme.css`. Não exige migração, novos dados ou alteração de header, seleção de edição, hinos ou lógica tática. Evidências e matriz de QA ficam em `evidence/team-page-theme/`.


Os summaries de estatísticas e dossiê reutilizam `cj-disclosure` do Design System: chevron ciano em slot próprio, padding8 e foco nativo. Expansões existentes e seus conteúdos são preservados.
