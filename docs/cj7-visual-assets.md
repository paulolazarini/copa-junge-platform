# Ativos oficiais CJ7

## Originais e rastreabilidade

Os PNGs fornecidos foram materializados pela Library neste Mac, verificados como arquivos locais legíveis e inspecionados em fundo escuro. `assets/sponsors/cj7/sources.json` e `assets/brand/cj7/sources.json` preservam IDs Library, IDs de arquivo, nomes, versão e tamanho originais. As pastas `originals/` preservam os bytes enviados e os metadados de transferência. Não há URLs de download temporárias no repositório.

## Mapa de uso

| Família | Material recebido | Uso atual |
| --- | --- | --- |
| ClansBR | branco, cor e preto | Variante branca no rodapé CJ7, sem link |
| Flabicar Veículos | verde, branco e preto | Variante verde no rodapé CJ7, sem link |
| Marca Copa Junge 7 | cinco versões logo1 | `logo1-fundoescuro-cor.png` no hero do Hub CJ7 |
| Assinatura fina | azul e branco | Preservada para usos futuros, sem inserção em telas densas |
| Selo circular | seis arquivos, incluindo variante repetida | Preservado; sem associação a equipes |
| Troféu oficial | PNG transparente | Hero CJ7, com legenda “O troféu em disputa” |

Os seis PNGs de patrocinadores representam **duas marcas com três variantes cada**, e não seis patrocinadores distintos. Os treze logos da competição representam variantes da mesma identidade; nenhum substitui escudos de times. Pastola, header global e troféus históricos foram preservados.

## Otimização e layout

Redimensionamento proporcional com `sips`: patrocinadores a 480px de largura (~33 KiB combinados), logo principal a 768px (~67 KiB). Troféu: recorte apenas das margens laterais transparentes, sem cortar o objeto, e redução proporcional a 360px de altura (~79 KiB). A transparência é preservada. Dimensões HTML reservam espaço e `height:auto` mantém proporções; imagens do rodapé usam carregamento tardio. O hero usa o CSS canônico; o rodapé usa `.shell` e tokens existentes.

## Contexto e integração

O rodapé recebe o objeto de temporada efetivamente resolvido por `setSeasonStatus` no header compartilhado, inclusive quando o dashboard reflete uma troca de aba. Exige exatamente `key=COPA_JUNGE_7` e `type=tournament`. Não infere contexto apenas pelo URL ou por armazenamento local. Enquanto a seleção está carregando, ausente ou indisponível, não monta patrocinadores. Trocar para liga/CJ1–CJ6 oculta imediatamente o componente; voltar reutiliza o mesmo rodapé. Nenhum destino externo foi inventado.

Os assets de marca/troféu no hero também exigem `seasonKey=COPA_JUNGE_7`. Sem edição explícita, o header continua decidindo o contexto efetivo pelas regras existentes; a nova UI não muda esse fallback.

Aplicar primeiro o commit dos patrocinadores; depois o commit de marca/troféu. Arquivos compartilhados: `modules/portal-header.js` (uma importação e duas sincronizações), `modules/cj7-hub.js` (hero) e `styles/design-system.css` (classes do hero). Não há mudança de dados, banco, auth ou serviços. O trecho do hero deve ser conciliado com eventuais alterações paralelas na agenda, preservando ambas.

## Release de assets integrada com agenda

Branch preparada: `codex/cj7-assets-release`, sobre main `1375a78f120402b2a41956f71dee366eb43bfea1`, incluindo agenda `53af56a` e a correção de Mais escalados. Contém somente patrocinadores e identidade/troféu; o commit de hinos permanece na branch anterior, aguardando a resposta do usuário e fora desta release. Não há novos links de YouTube ou scripts de hinos nesta branch.

A correção móvel de Natus Vintchere vem integralmente do CSS publicado pela frente de agenda. Nenhuma regra equivalente foi adicionada ao Design System; `styles/dashboard.css`, `modules/cj7-team-page.js` e `index.html` permanecem idênticos à base publicada. A marca **Pastola** e sua capitalização foram preservadas.

Validação após integração: 60 testes Node direcionados passaram, incluindo Stats, resultados/agenda, navegação, perfis, Pick’em, Pastola e os novos testes de edição/marca. A matriz de navegador aprovou 33 estados: Home CJ7, Pastola, equipe, Stats CJ7, Apostuca e Stats Globais da liga em 320/390/768/1280px; CJ1–CJ6; troca CJ7→liga→CJ7 e recarga. O rodapé seguiu sempre a seleção efetiva, sem overflow do documento ou do próprio componente. Natus foi conferido em 320px, sem corte do nome e sem links de hinos. Os 20 originais foram comparados por SHA-256 com os PNGs materializados, sem divergências.

Evidências locais: `../cj7-evidence/assets-release-context-matrix.json` e `assets-release-natus-320.png`. A fila técnica foi liberada para publicar somente esta release de assets. O push deve ser fast-forward sobre a base confirmada; hinos permanecem fora da publicação e nenhum SQL, flag ou configuração de email faz parte da entrega.
