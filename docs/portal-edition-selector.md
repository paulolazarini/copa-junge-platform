# Seletor contextual de edição

O label da segunda linha do header abre as edições da Copa Junge ou temporadas da CJ League disponíveis na fonte compartilhada. O módulo `portal-header.js` transforma os labels das cópias estáticas em controles; os HTMLs continuam com o mesmo header canônico.

`#portal-season` permanece como fonte de estado e emite o mesmo `change` consumido pelo dashboard e demais componentes. Seu label nativo fica oculto; o badge de status continua na barra superior. A seleção atual é sincronizada por `setSeasonStatus`, inclusive no histórico. Os IDs técnicos de temporadas e menus são preservados; somente o título visível do menu `portal-cj7-menu` passa a Outros.

O menu oferece clique/toque, Tab, setas, Home, End e Escape, reutilizando fechamento externo, foco, popover e layout móvel do header. Somente temporadas existentes são listadas: `SEASON_2`, `SEASON_1`, `SEASON_0` recebem nomes visíveis CJ League 2, 1 e 0; as Copas são completadas pelo histórico oficial.

Seleções no dashboard criam entradas de histórico. `popstate` restaura temporada e aba compatível com a competição, sem consultar localStorage para sobrescrever o destino. Mudanças em rotas secundárias preservam parâmetros não contextuais e hash; Copas 1–4 continuam abrindo o arquivo histórico. A visibilidade dos patrocinadores continua vinculada ao estado efetivo da edição.

Ao restaurar uma rota secundária pelo BFCache (`pageshow.persisted`), o header recupera a edição efetiva resolvida originalmente para aquele documento. Isso impede que uma seleção feita antes de sair da página deixe o label e patrocinadores em uma edição diferente da URL ao voltar. O dashboard mantém sua restauração por `popstate`; o diretório de jogadores mantém a seleção local própria. A restauração não altera query, hash ou filtros da rota nem reinstala listeners.

O histórico permite trocar edição sem navegar para outro documento: na restauração BFCache dessa rota, a edição é resolvida novamente pelos parâmetros atuais `ed`/`season`, validada contra as temporadas disponíveis; a edição original é apenas fallback. Assim, CJ3 → seletor interno CJ4 → CJ League → voltar conserva URL, conteúdo e header em CJ4.

QA independente cobriu 38 estados de navegador. Há overflow preexistente nos cards do Scout em 320/390px, fora deste ajuste do header; esses cards não foram alterados. O header e seus novos seletores permanecem dentro da viewport.

Até 680px, o painel de edição é inline dentro da navegação e do shell: remove o atributo popover antes de abrir, evitando que o top-layer transforme sua largura em toda a viewport. Acima desse breakpoint, recupera popover manual e posicionamento desktop. A troca responde ao resize sem alterar o comportamento dos outros menus.

Verificação automatizada: `node --test tests/portal-editions.test.mjs tests/portal-menu-pointer.test.mjs tests/cj7-sponsors.test.mjs tests/portal-section-icons.test.mjs`.
