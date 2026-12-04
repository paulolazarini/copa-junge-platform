# Hinos CJ7

Verificação em 19/10/2026 pelo endpoint público YouTube oEmbed: todos os seis vídeos pertencem ao canal **Copa Junge** (`https://www.youtube.com/@CopaJunge`). Os títulos abaixo são os metadados oficiais consultados, não associações inferidas pela ordem dos links.

| Destino | ID estável do time | Vídeo | Título oficial |
| --- | --- | --- | --- |
| GNUS GLADIATORS | iagolas | https://www.youtube.com/watch?v=UPNSCIh1tnU | Hino da Gnu Gladiators |
| NATUS VINTCHERE | jubalecsttv | https://www.youtube.com/watch?v=PjeDuAltsE0 | Hino da Natus Vintchêre |
| SEMXOCAH | imb4 | https://www.youtube.com/watch?v=PQaISooHsUo | Hino da SX |
| Competição CJ7 | competition | https://www.youtube.com/watch?v=HbS6aAJgMjU | Hino Copa Junge 7 |
| PINA | lbasqueira | https://www.youtube.com/watch?v=vQPJ9N3oN-8 | Hino PINA GAMING |
| REFLUXO | daftzera | https://www.youtube.com/watch?v=5pkwEwN2ZI8 | Hino do Refluxo |

## Divergência de contagem

Há cinco hinos de equipes diferentes e um da competição. Entre as seis equipes atuais, somente **LUMINOIA (umone1)** não tem link no material. O relato de “dois hinos ainda não lançados” não coincide com estes metadados e o elenco atual. Não foi atribuído um segundo time sem evidência, nem afirmada data de lançamento. A página de Luminoia informa apenas “Hino ainda não disponível”.

A confirmação posterior do usuário foi: “exatamente, vincule aos que ja tem hino, os dois que nao tem mantenha sem por enquanto, assim que sair eu te aviso.” A entrega segue os cinco vínculos de times e o vínculo oficial verificados acima; a divergência aritmética permanece documentada, mas não bloqueia os disponíveis. Nenhum segundo time ou URL foi inventado.

## QA da integração sobre `b78adea`

Em 19/10/2026, na branch isolada `codex/cj7-anthems-release`, os 30 testes direcionados de hinos, patrocinadores, marca/troféu, Stats, agenda/resultados, rotas de equipes e Pastola passaram. A matriz local de navegador cobriu 50 estados: hub, seis equipes, Stats, Pastola, agenda e Liga em 320/390/768/1280px, além das seis edições CJ1–CJ6. Sem overflow; os cinco vínculos e o oficial foram conferidos; Luminoia permaneceu sem link. Hinos e patrocinadores CJ7 ficaram ausentes das outras edições/Liga. Marca e troféu do hub carregaram, e os patrocinadores publicados foram preservados.

Os controles novos mantêm alvo de 44px, nome acessível com destino/nova aba, `noopener noreferrer`, sem mídia incorporada ou autoplay. Auditoria axe do link da equipe: zero violações e zero verificações incompletas. No hub: zero violações; contraste ficou inconclusivo para a ferramenta pelo fundo em gradiente, sem falha confirmada. Foco por Tab/Shift+Tab retornou ao hino com contorno sólido de 2px. Troca explícita do hub para Liga removeu o hino visível e o reload manteve o contexto da Liga sem hinos CJ7. Evidências locais: `../cj7-evidence/anthems-release-matrix.json`, `anthems-release-team-a11y.json`, `anthems-release-hub-a11y.json`, `anthems-release-keyboard-navigation.json` e screenshots `anthems-release-*`. Nenhum vídeo/áudio foi aberto. Sem push nesta etapa.

## Uso

O Hub CJ7 exibe “Ouvir hino da CJ7”. As cinco páginas de equipes correspondentes exibem “Ouvir hino”. As URLs vêm exclusivamente do material enviado. Não há cópia de áudio, iframe, requisição de mídia nem autoplay; o usuário abre a página oficial em nova aba. O rótulo acessível identifica o time, YouTube e a nova aba. Alvos têm altura mínima de 44px, foco compartilhado e quebra de linha responsiva.

O catálogo exige `COPA_JUNGE_7` e retorna vazio para outras edições/IDs desconhecidos. As páginas `/times/[id]` já pertencem ao contexto fixo CJ7; trocar a competição no header navega para o dashboard correspondente. A integração preserva IDs de times, escudos e regras. Aplicar este commit depois do commit de identidade; reconciliar o acréscimo de ação no hero com alterações paralelas da agenda.
