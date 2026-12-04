# Pick’em CJ7: pontuação por posição ainda sem contrato confirmado

Investigação de 19/10/2026. O usuário confirmou que 5º e 6º também fazem parte da pontuação pretendida do Pick’em. Isso autoriza registrar a classificação completa, mas não define o valor de cada posição nem as demais regras de apuração.

## Fontes encontradas

- `FEATURES.md`, seção 4.3: documenta `+2 pontos` por posição exata e `+2 pontos` por classificado. A mesma seção descreve oito times em dois grupos de quatro; a seção 4.4 descreve dupla eliminação. Trata-se de um formato legado. Esses pesos não foram adotados para a CJ7.
- `CJ7_COMPETICAO.md`: define seis times, quinze confrontos MD2, classificação após cinco rodadas e semifinais/final MD3. Um ponto por mapa vencido é a pontuação das equipes na competição, não o peso do palpite posicional dos participantes.
- `SPEC_DESENVOLVIMENTO.md`, atualização do Pick’em de 12/10/2026: descreve confrontos, ordem manual dos empates e payloads; não confirma pesos para as seis posições da CJ7.
- Regra atual confirmada de **Acertos**: uma unidade por confronto correto da fase de grupos, até três em cada rodada e quinze no acumulado. Posições não entram nessa coluna. Acertos não equivale à pontuação ponderada.

## Estado implementado e lacuna

`cj7_pickem_settings.group_standings` armazena a ordem oficial completa, ou `NULL` enquanto não homologada. Os primeiros quatro continuam iguais a `playoff_seeds`. A publicação administrativa de seis posições e a compatibilidade com o publisher legado estão implementadas.

A leitura do código e das funções PostgreSQL relacionadas ao Pick’em não encontrou consumidor de pontuação posicional que use `group_standings`. O leitor existente serve ao formulário administrativo. Portanto, disponibilizar 5º/6º não conclui o cálculo de seus pontos. Nenhuma classificação real foi preenchida, nenhum palpite ou resultado foi alterado e nenhum peso foi inventado nessa entrega.

## Decisão pendente

Aguardar definição específica da CJ7: valor por posição exata, eventual prêmio por classificação independentemente da posição, cumulatividade e momento de homologação. Não importar automaticamente a regra legada de oito times. Qualquer implementação futura deve usar somente a classificação oficial homologada, manter os desempates previstos e preservar a coluna Acertos como contagem independente.
