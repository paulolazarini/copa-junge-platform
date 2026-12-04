# Feedback de resultados do Pick’em

Os cards próprios e os detalhes públicos dos picks já disponibilizados usam uma projeção somente de apresentação de `CJ7MatchResults`. A comparação exige a fixture canônica, a orientação dos times, `status: completed` e os dois mapas válidos do BO2. Rodadas oficialmente encerradas não são requisito para avaliar um confronto já concluído; prévias de Pastola e classificações parciais nunca entram na comparação.

Uma seleção válida recebe **Correto** ou **Incorreto**. Em erro, aparece **Resultado correto: TIME DA CASA placar–placar TIME VISITANTE**, preservando a orientação home–away. O fundo usa 9% dos tokens de sucesso/perigo; o texto branco e os rótulos acompanham a cor. Sem seleção, o resultado oficial aparece neutro. Sem resultado validado, o card mostra **Aguardando resultado oficial**. Dados parciais, cancelados, inválidos ou indisponíveis não classificam o pick como incorreto.

Se o registry ou suas funções não estiverem disponíveis, o card mostra **Resultado oficial indisponível**, também neutro. Um registry disponível sem resultado válido para a fixture continua em espera; o contrato atual não fornece um estado público de anulação, portanto a interface não inventa esse estado.

O feedback usa `aria-describedby` exclusivo por card/entrada e não anuncia todos os resultados por uma região live. Não modifica picks, salvamento, desempates manuais, pontuação, PDF ou a disponibilidade pública dos playoffs.

## Ranking de acertos

A navegação interna separa **Meus palpites** de **Ranking**; as etapas grupos/playoffs continuam dentro dos palpites. As previsões públicas aparecem somente em Ranking após o bloqueio da fase de grupos. A coluna Acertos conta uma unidade por confronto da fase de grupos concluído oficialmente cujo resultado foi previsto corretamente. Ordenação decrescente de acertos, com username em ordem alfabética no empate. Ausentes, pendentes, indisponíveis, semifinais, campeão e posições projetadas não acrescentam acertos.

A regra confirmada é **1 acerto por confronto correto, até 3 por rodada e 15 na fase de grupos**. O limite de três vale para cada uma das cinco rodadas, não para o total acumulado: duas rodadas completas podem somar seis acertos. A coluna usa somente confrontos homologados; posições de 1º a 6º não entram nela. A pontuação das posições permanece inalterada, e esta contagem não introduz pesos de pontuação nem pesos para playoffs. O salvamento, os dados públicos disponíveis e a privacidade permanecem no fluxo original.

Os testes usam registros sintéticos validados pelo mesmo contrato canônico para cobrir três confrontos corretos em cada rodada, seis nas duas primeiras e 15 no grupo completo. Resultados pendentes, inválidos, cancelados, ausentes, escolhas vazias/inválidas, IDs extras e posições da classificação não aumentam a contagem. Os resultados oficiais reais permanecem intactos.

## Classificação oficial no Admin

Um painel único oferece as seis posições. Com `group_standings_supported: true`, exige seis times diferentes e publica pelo método `setGroupStandings`; o contrato atômico mantém os quatro primeiros como seeds dos playoffs. Quando existem apenas quatro seeds, 5º e 6º continuam vazios: a interface não deduz a ordem dos dois times restantes.

No servidor legado, 5º e 6º ficam vazios e desabilitados, acompanhados de aviso. O botão **Publicar quatro classificados** mantém o fluxo explícito `setPlayoffSeeds`, e a confirmação informa que 5º e 6º não foram salvos. O cliente não degrada uma tentativa de publicação de seis posições para quatro. Os gates de prazo e verificação administrativa existentes são mantidos. A disponibilidade do novo contrato depende da migração correspondente; esta entrega de interface não executa SQL remoto.

Semifinais e campeão permanecem neutros: `playoff_seeds` identifica classificados, não vencedores. Uma integração futura mínima precisa de resultado oficial por fixture `semifinal1`, `semifinal2` e `final`, com edição CJ7, participantes confirmados, estado completed, vencedor participante e fonte oficial validada. Somente após esse contrato existir a apresentação deve comparar vencedores; não deduzir campeão de seeds, da classificação ou da final prevista.

Testes: `node --test tests/pickem-results.test.mjs tests/pickem-core.test.mjs tests/pickem-client.test.mjs tests/cj7-match-results.test.mjs`.
