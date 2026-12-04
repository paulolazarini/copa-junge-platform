# Ações sólidas laranja com texto branco

Referência inspecionada: Library `libfile_bc5e8b41796c819194ac00efadb3ddbe`, botão “Visão completa”. A variante real é `.gp-preview-tabs button[aria-pressed="true"]`, gerada por `modules/grupos-playoffs.js`.

Use texto branco nas ações com **fundo laranja sólido**. A marca `--color-faceit-orange: #FF5500` permanece intacta: esse tom só alcança 3,21:1 com branco, insuficiente para texto pequeno. A variante de ação usa os tokens abaixo, sem alterar tipografia, raio ou estrutura do componente.

| Token | Cor | Contraste com branco |
| --- | --- | --- |
| `--action-orange-bg` | `#D44400` | 4,54:1 |
| `--action-orange-hover` | `#BF3F00` | 5,35:1 |
| `--action-orange-active` | `#AA3800` | 6,41:1 |
| `--action-orange-disabled` | `#71341C` | 9,50:1 |
| `--action-orange-text` | `#FFFFFF` | — |

O foco preserva o outline ciano e o afastamento existentes; não muda o fundo normal. Os botões sólidos têm altura mínima de 44 px. Disabled mantém texto branco opaco, sem reduzir a opacidade de todo o botão; fundo mais apagado, cursor e semântica nativa continuam indicando indisponibilidade. Embora controles desabilitados sejam isentos de contraste WCAG, o texto continua legível.

Escopo: `.btn-primary`, CTA Wrapped, controles ativos de competição/rodada e ferramentas CJ6/CJ7, ações principais Pick’em e variantes sólidas da Pastola (primária, compartilhamento, visualização ativa, CTA móvel). O hover sólido de compra também usa branco; o estado inicial conserva sua aparência. Ícones decorativos que usam `currentColor` acompanham o texto.

Não aplique este par a badges de capitão/usuário, chips, links, tints, bordas temáticas de times, botões ciano ou ao laranja da marca. Novas ações sólidas devem preferir `.btn-primary`; variantes existentes usam os mesmos tokens. Preserve rótulos, handlers, `aria-pressed`, foco e semântica de desabilitação.

A cascata da Pastola tem uma regra genérica com várias exclusões e alta especificidade. As variantes sólidas repetem essas exclusões para vencer a regra sem `!important` nem alterar os controles compartilhados `.cj-sort-button`/`.cj-disclosure`.

## Validação local

`node --test tests/orange-action-contrast.test.mjs`: seis testes, todos aprovados. Fórmula WCAG usa linearização sRGB e luminância relativa; cobre fundo, hover, ativo, disabled, foco e preservação da marca/ciano.

Chrome em sessão própria `orange-actions-qa`, fixture sem conta e sem ações reais: cores computadas branco sobre `rgb(212,68,0)` no normal, `rgb(191,63,0)` no hover e `rgb(113,52,28)` no disabled; opacidade 1. Tab chega ao controle seguinte e mantém outline ciano de 2 px. A página real `/?tab=grupos-playoffs&season=COPA_JUNGE_7` também confirmou “Visão completa” branca no novo fundo e controles inativos inalterados.

Capturas em `evidence/orange-actions/`: fixture em 320/390/768/1280, foco e competição real em 320/1280. Fixture sem overflow do documento nas quatro larguras; referência com altura de 44 px. Axe WCAG A/AA: zero violações automáticas. Isto não substitui revisão humana de acessibilidade.

Nenhum dado, header, autenticação, migração ou handler alterado. Sem publicação nesta etapa.
