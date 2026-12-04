# Regras por aba

Última revisão: 21/10/2026. Inventário conferido no código `b835344` e, nas superfícies públicas citadas nos guias, em https://www.copajunge.games. A base documental anterior era `5ee568c`. Divergências que pedem decisão estão em [auditoria-regras-2026-10-21.md](../auditoria-regras-2026-10-21.md).

O projeto distribui abas por módulos JavaScript e arquivos HTML compartilhados. Este diretório reúne os guias por aba, sem criar módulos ou rotas novas. As 11 abas aceitas por `dashboard.js` estão abaixo; as áreas internas da Pastola e do Histórico têm documentos próprios. Rotas dedicadas e de apoio são identificadas como tais. “Stats” usa a rota dedicada `/stats?season=COPA_JUNGE_7`, com procedimento próprio reconciliado no guia da release.

## Como interpretar e atualizar

- **Regra confirmada:** decisão de produto registrada na fonte canônica ou confirmação vigente de 20/10/2026.
- **Comportamento implementado:** observado no código da base consultada; não certifica intenção de produto, serviço ativo ou publicação.
- **Pendência/proposta:** requer evidência, decisão ou integração antes de ser tratada como concluída.
- Ao mudar uma regra aprovada, atualizar primeiro a fonte responsável e então o guia. Manter aqui o procedimento, isolamento e links; não duplicar tabelas de elencos, fórmulas financeiras, datasets ou coeficientes de rating.
- Em conflito, usar a regra confirmada mais recente com escopo correto. Textos antigos “HLTV”, “snake draft” ou “PIN” não substituem decisões atuais nem comprovam código vigente. Registrar divergência e evitar consertos de app implícitos numa tarefa de documentação.

Confirmações de 20/10/2026: demos pós-partida alimentam Stats/KAST CJ7/Rating Léo; Pastola recebe link e rating FACEIT exclusivamente para pontos/valorização. Stats preserva 30 oficiais, exclui completes da saída pública e mantém Junge sem participação. Detalhes e gates: [Stats](stats.md). Em 21/10/2026 a página pública `/stats` e o arquivo `data/cj7-rating-leo.json` (hash `5bb600c4bfb2bd59390a29c6c19f5aea5d449939cde4a83cf0f97cabdc2cba7b`) já estão no ar, iguais a este repositório.

## Fontes canônicas

- [Competição CJ7](../../CJ7_COMPETICAO.md): elencos, calendário, pontos e desempates.
- [Spec Pastola](../../FANTASY_CJ7_SPEC.md), [economia](../../FANTASY_CJ7_ECONOMY.md) e [servidor](../../FANTASY_CJ7_SERVER.md): regras e operação do fantasy. Tickets, review e validation são evidências/plano, sem substituir a spec vigente.
- [Dados pendentes CJ6](../../DADOS_PENDENTES.md): lacunas e previews; registros datados não são nova verificação de disponibilidade.
- [Arquitetura/escopo](../../README.md), [spec de desenvolvimento](../../SPEC_DESENVOLVIMENTO.md), [features](../../FEATURES.md) e [contratos](../../API_ENDPOINTS.md): consultar com atenção a versões, exemplos e seções mais recentes.
- [Design System](../../DESIGN_SYSTEM.md) e [navegação](../../modules/portal-header.js): contexto e continuidade visual. Este guia não replica instruções operacionais privadas de assistentes.
- [Referência técnica Demo/KAST/Rating Léo v1.0](https://chatgpt.com/api/library/files/libfile_e03a798cabd4819193b6e81652b7b85f/download): documento existente na Library, lido pelo serviço; download local bloqueado por falha de transferência. Não há cópia presumida no Mac nem duplicação no repo.

## Isolamento comum

Seletor de competição/temporada governa o contexto. Liga abre Ranking da liga; `draft`, `community`, `pickem`, `cj7`, `times`, Scout e Pastola pertencem à Copa. `community` é interno ao simulador e fixado em CJ7. Não transferir elencos, IDs de partidas ou resultados entre edições.

Ausência de dado é estado explícito; preview/mock permanece identificado. Null não vira desempenho zero sem regra específica (por exemplo, zero ponto de fantasy por ausência de mapa é regra própria da Pastola). Código local, exemplo de API e especificação aprovada não comprovam homologação/deploy. Nenhuma demo foi extraída por esta documentação.

## Inventário e acesso

### Dashboard

| Guia | Superfície real / escopo |
|---|---|
| [Ranking](ranking.md) | `/?tab=ranking` |
| [Destaques](destaques.md) | `/?tab=destaques` |
| [Stats Globais](global-stats.md) | `/?tab=global-stats` |
| [Classificação & Playoffs](grupos-playoffs.md) | `/?tab=grupos-playoffs` |
| [Partidas & Clipes](matches.md) | `/?tab=matches` |
| [Pick’ems](pickem.md) | `/?tab=pickem&season=COPA_JUNGE_7` |
| [Simulador CJ7](draft.md) | `/?tab=draft&season=COPA_JUNGE_7` |
| [Tendências da comunidade](community.md) | `/?tab=community&season=COPA_JUNGE_7` |
| [Hub CJ7](cj7.md) | `/?tab=cj7&season=COPA_JUNGE_7` |
| [Times](times.md) | `/?tab=times&season=COPA_JUNGE_7; /times; /times/[id]; /confronto` |
| [Hub CJ6](cj6.md) | `/?tab=cj6` |

### Procedimento transversal

| Guia | Superfície real / escopo |
|---|---|
| [Stats — demos, KAST e Rating Léo](stats.md) | `/stats?season=COPA_JUNGE_7` |

### Pastola

| Guia | Superfície real / escopo |
|---|---|
| [Pastola](pastola.md) | `/fantasy` |
| [Pastola — Meu Time](pastola-time.md) | `/fantasy?area=time` |
| [Pastola — Mercado](pastola-mercado.md) | `/fantasy?area=mercado` |
| [Pastola — Rodadas](pastola-rodadas.md) | `/fantasy?area=rodadas` |
| [Pastola — Ranking](pastola-ranking.md) | `/fantasy?area=ranking` |
| [Pastola — Mais escalados](pastola-populares.md) | `/fantasy?area=populares` |
| [Pastola — Regras](pastola-regras.md) | `/fantasy?area=regras` |

### Histórico

| Guia | Superfície real / escopo |
|---|---|
| [Histórico — Visão Geral & Pódio](historico-visao-geral.md) | `/historico?ed=[edição]&tab=visao-geral` |
| [Histórico — Times & Formações](historico-times.md) | `/historico?ed=[edição]&tab=times` |
| [Histórico — Partidas & Chaveamento / Confrontos Agendados](historico-partidas.md) | `/historico?ed=[edição]&tab=partidas` |
| [Histórico — Estatísticas dos Atletas](historico-leaderboard.md) | `/historico?ed=[edição]&tab=leaderboard` |

### Rotas dedicadas

| Guia | Superfície real / escopo |
|---|---|
| [Apostuca — Concluídas](apostuca.md) | `/apostuca?season=COPA_JUNGE_7&area=completed` (leitura e frontend publicados; ver comprovantes) |
| [Scout CJ7](scout.md) | `/scout` |
| [Power Ranking](power-ranking.md) | `/ranking-oficial` |
| [Perfil e diretório de jogadores](jogadores.md) | `/player; /player/[id]` |
| [Wrapped](wrapped.md) | `/wrapped` |

### Rotas de apoio

| Guia | Superfície real / escopo |
|---|---|
| [Conta e preferências](conta.md) | `/conta; /preferencias` |
| [Administração](admin.md) | `/admin` |

## Limites do inventário

Os filtros de rodada, mapa, período, modo campo/lista e controles de simulação são controles internos, não abas globais novas. Hall of Fame pertence ao histórico existente. `/match/[id]` é coberto por [Partidas & Clipes](matches.md); `/confronto` e páginas de time por [Times](times.md). `/design-system/` é referência visual. HTMLs de arquivo/experimento não foram promovidos a telas de produto. Novas superfícies de outras worktrees só devem entrar após integração e inspeção.

## Checklist de manutenção documental

1. Confirmar abas/rotas reais no header, `dashboard.js`, `modules/fantasy.js`, `modules/historico.js` e rewrites de `vercel.json`.
2. Conferir regras com as fontes acima e as confirmações vigentes; localizar a implementação que sustenta cada afirmação.
3. Atualizar propósito, regra, comportamento, procedimento, validação, isolamento e pendências do guia afetado; datar a revisão.
4. Checar links locais e escopo do diff. Manter a mudança documental sem dados privados, credenciais ou evidências brutas de completes.
5. Registrar checagens realmente executadas; suites citadas nos guias são orientação para futuras mudanças funcionais, não alegação de execução nesta revisão.
