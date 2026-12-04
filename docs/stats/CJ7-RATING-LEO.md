# Rating Léo e KAST CJ7 v1 — contrato Stats

Escopo exclusivo de `/stats?season=COPA_JUNGE_7`. O módulo `services/cj7-rating-leo.mjs` não é importado por Auth, Apostuca, Pastola ou serviços FACEIT. A revisão primária `data/cj7-stats.json` e os campos existentes dos jogadores permanecem intactos. O resultado é um overlay de demo, com origem e janela próprias.

## Fórmula e janela

KPR = kills/rounds individuais; DPR = deaths/rounds; APR = assists/rounds; ADR = dano HP elegível/rounds. Impacto = 2.13×KPR + 0.42×APR − 0.41.

Rating Léo = 0.405022×KPR − 0.6×DPR + 0.524246×(KAST/100) + 0.3×Impacto + 0.00490341×ADR + 0.11.

Sem clamp ou arredondamento intermediário; duas casas apenas na apresentação. O exemplo K20/A5/D15/rounds20/KAST75/dano1600 resulta em1.3979793. Um zero observado é válido; nenhum round ou entrada desconhecida produz Rating null. KAST conhecido permanece disponível se faltar outro numerador do Rating. Os totais são recalculados das somas de todos os mapas selecionados, nunca da média simples dos ratings. Ausência de um mapa impede o total completo.

Numeradores de Rating devem usar a mesma janela lógica do KAST: até o processamento do fim competitivo do round; cleanup excluído. Kills somente contra inimigos; assists pelo contador creditado pelo jogo; deaths incluem morte competitiva por world/suicídio; dano efetivo à vida de inimigos, sem armor, friendly fire, dano próprio ou excesso além da vida restante. A auditoria temporal concluída comprovou essa semântica nas seis demos da revisão:936 kills,347 assists,929 deaths,103.121HP; cleanup excluído12/4/14/927HP. Foram4.207 confrontos de dano bruto,4.080 deltas K/A/D e1.360 reconciliações do contador de dano já atualizado. O contador imediato damage_total atrasava em907 rounds internos e não foi usado como dano live. As174 comparações K/A/D completas e58 ADRs arredondados reconciliaram FACEIT. Dados integrais FACEIT continuam em sua janela original e não são usados como fallback para fabricar o Rating.

KAST CJ7 v1 (`kast-cj7-v1-logical-live-5s`): OR triestado de K/A/S/T por round elegível, incluindo OT. K é kill inimiga; A é delta positivo de assists_total até o fim lógico; S é vivo no instante exato do fim; T é morte para inimigo trocada por outro colega em até5s inclusive, no mesmo round e antes do fim lógico. Troca simultânea sem ordem comprovada permanece null. Outro componente true resolve KAST=true. Nenhum true com componente desconhecido produz KAST=null. Política própria, sem equivalência reivindicada a HLTV ou ao KAST histórico CJ5.

## Projeção e identidade

Snapshot `data/cj7-rating-leo.json`: schemaVersion1, edição COPA_JUNGE_7, definitionId rating-leo-cj7-v1, kastDefinitionId, window logical-round-end, updatedAt ISO e mapas. Chave do mapa: edição + matchId + mapIndex + map. Proveniência exige SHA256 da demo, parser e versão iguais ao complemento validado.

Cada jogador contém somente SteamID64 string e rounds/kills/deaths/assists/damage/kastRounds (inteiros não negativos ou null; rounds positivo). `roundsAudit`, quando presente, publica somente roundNumber e K/A/S/T/kastRound boolean/null. O validador recalcula OR e confere a contagem de positivos. Nenhuma identidade, apelido ou estatística de complete é enviada ao cliente. Whitelist dos30 e participação oficial no mapa são obrigatórias. QGZERA nunca é transferido a Junge; Junge fica sem observação, Rating/KAST N/D com motivo Sem participação.

O merge substitui mapas pela chave estável, valida ambos os lados e é idempotente. Não altera temporadas, aliases ou snapshots primários. O importador recebe JSON já auditado; não executa parser no navegador do visitante e não usa credenciais.

## Dependências e atualização

Fluxo: demos originais imutáveis → extrator e auditoria técnica local → suplemento KAST + numeradores lógicos auditados → projeção whitelist → normalização/merge → snapshot Stats → `modules/cj7-stats.js`. Serviço FACEIT e `data/cj7-demo-stats.json` são dependências de validação de identidade/participação/proveniência, sem escrita pelo overlay.

Para cada partida nova: manter hashes e manifesto, incluir eventos de todos os participantes na camada técnica, validar participação/placar/clock, reconciliar K/A/D/dano e fronteiras temporais, gerar candidato em staging, executar importação repetida, comparar checksum e conferir whitelist, cobertura e isolamento. Somente então revisar e publicar. Eventos brutos e auditorias internas de completes ficam fora do Git e da projeção pública. Este procedimento complementa o checklist FACEIT sem alterar a documentação geral de outras frentes.

## Ativação e recuperação

`LEO_ENABLED` em `services/cj7-rating-leo.mjs` é a flag exclusiva do overlay. A revisão ativa é o snapshot versionado no mesmo commit do código. Desativar o overlay ou restaurar somente os arquivos Stats da revisão anterior e publicar por commit normal, preservando mudanças alheias e sem force push. Nenhum SQL ou migração é necessário.

Backup externo pré-alteração: rating-leo-prechange-d30f74b.tar.gz, SHA2564a78406aa853938e97918e8f13459d1a1c4a0bbb9d5234b111e52c486b4e81e5. Restauração em diretório temporário conferida; sem .env, credenciais ou account_auth. Baseline de produção conferido antes da integração: commit447b552ec88bb18e747482a2c03e1e70969b9fbf, Vercel dpl_8o9yajg2tt447EgBM4rEjG9ozrMT READY. Esse baseline é referência de recuperação, não autorização para sobrescrever trabalhos posteriores.

Documento fonte: Library libfile_e03a798cabd4819193b6e81652b7b85f, lido integralmente pela API Library. Download pelo helper oficial falhou com download failed, inclusive na execução autorizada fora do sandbox; nenhum caminho remoto foi presumido como arquivo local. A leitura não constitui evidência de publicação ou validação dos dados.


## Importação desta revisão

O importador exige as quatro entradas JSON já auditadas: --kast, --logical, --kast-rounds e --input-rounds; --output deve ser um snapshot cj7-rating-leo*.json separado. --existing faz upsert por chave e valida o snapshot anterior. As entradas são ligadas pelos hashes de KAST, FACEIT e candidato demo; os limites de cada round e a soma de seus numeradores precisam coincidir. O resultado público retém somente o whitelist de campos, não os contadores/eventos técnicos. Neste release:6mapas/58player-maps/1.319rounds,29participantes; reimportação repetida byte idêntica. Hash canônico do snapshot:5bb600c4bfb2bd59390a29c6c19f5aea5d449939cde4a83cf0f97cabdc2cba7b.

As evidências de release ficam em evidence/cj7-stats/rating-leo/. Os relatórios fonte privados completos permanecem na pasta local do extrator; somente sumário sanitizado, hashes e projeção pública foram adicionados ao Git.


## Esclarecimento de proveniência após auditoria oficial FACEIT

As174 comparações K/A/D da revisão original foram contra data/cj7-stats.json obtido do StatsCJ, não uma extração autenticada do scoreboard FACEIT. A captura oficial posterior encontrou14 diferenças de assists (15 no total), com K/D iguais. Não alterar retrospectivamente os numeradores da demo por isso: Rating Léo continua fórmula e janela próprias, snapshot5bb600c4 preservado. O FACEIT Rating passa a uma fonte oficial separada, sem alimentar Pastola a partir do Rating Léo.

A correção exclusiva de rating/proveniência muda o hash do arquivo Stats primário, preservando seus campos físicos K/A/D, identidade, placar e participação. Para reproduzir os inputs antigos, fornecer o arquivo de referência original de hash97414e6e pela opção --reference do importador de Rating Léo. O CLI exige o hash auditado e compara todo o recorte físico com o primário atual; mudança de identidade/KDA bloqueia, não cai em fallback. Sem essa referência original, o importador falha em vez de ignorar a divergência de hashes. O teste de reprodução preservou byte a byte o snapshot Rating Léo.


## Apresentação pública

O rótulo de tabela, cards, seletor e detalhes é **KAST**. A identificação técnica `kast-cj7-v1-logical-live-5s`, a versão da política, a proveniência e a matemática permanecem nos dados e nesta auditoria. Rating Léo é a ordenação padrão decrescente da Stats; valores desconhecidos ficam ao fim nas duas direções. O desempate seguinte é `nickname.localeCompare` sem locale e depois o SteamID (`services/cj7-rating-leo.mjs:84-86`).

A apresentação de 21/10/2026 usa `toLocaleString('pt-BR')` com `roundingMode` `halfExpand`: Rating Léo em 2 casas e KAST em 1, sem sinal de porcentagem na grelha. O `%` entra só no texto do mapa (`modules/cj7-stats.js:17` e `:66`). O número cheio ordena; a casa exibida não. Entrada observada toda zero em 20 rounds produz −0,013, exibido −0,01. Não há clamp. Um `kastRound` null no `roundsAudit` força `kastRounds` do mapa a null (`services/cj7-rating-leo.mjs:52-53`); o total do jogador fica N/D. O rating não é coluna do JSON: abrir `/stats` recalcula a partir dos inteiros. Mudar coeficiente no `.mjs` recalcula os seis mapas já publicados.

No snapshot vigente, LEON1D4S (`76561197986221353`) agrega 41 rounds, 45 kills, 22 deaths, 5 assists, 4.107 de dano e 33 `kastRounds`, o que a fórmula devolve como 1,7394247041463418 e a tela mostra 1,74. O arquivo público em 21/10/2026 tem o hash `5bb600c4bfb2bd59390a29c6c19f5aea5d449939cde4a83cf0f97cabdc2cba7b`.
