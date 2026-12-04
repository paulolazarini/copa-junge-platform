# Cancelamento e período — decisões para o usuário

> Histórico da preparação anterior. As regras foram confirmadas e a implementação completa está em `PASTUCOMETRO-CJ7-ENTREGA.md`; decisões pendentes descritas abaixo refletem a etapa anterior. SQL/publicação continuam sem execução nesta entrega.

Análise do candidato47c3d7a, sem alterar a regra proposta nem ativar saldo/volume. A validação SQL passou8/8 no candidato que CONGELA desde o primeiro resultado informado. Não testamos/implementamos uma política alternativa como se estivesse aprovada.

## Comportamento exato

No legadoV5/V6, criador pode cancelar proposta aberta e, depois do aceite, qualquer um dos dois participantes pode cancelar com motivo de1a1.000caracteres. Não existe limite de horário para cancelar acordo aceito. O comando tranca a proposta, preserva original/termo acordado, participantes e evento; não apaga dados.

| Momento | Candidato: congela ao informar resultado | Alternativa: unilateral até homologar |
| --- | --- | --- |
| Aceito, sem resultado | Qualquer participante cancela com motivo | Igual ao legado |
| Resultado proposto, aguardando outro | Cancelamento bloqueado; outro confirma ou contesta | Qualquer participante poderia encerrar sem confirmação, inclusive ao ver que perdeu |
| Contestado | Cancelamento bloqueado; decisão Admin necessária | Qualquer participante poderia cancelar e evitar a decisão Admin |
| Homologado por confirmação/Admin | Cancelamento bloqueado | Também precisa ser bloqueado; motivo não apaga resultado nem eventual saldo realizado |

Mudar somente a condição do trigger para statusfinal é INSUFICIENTE: cancelamento mudaria proposta para cancelled, mas deixaria resultado pending/disputed; confirm/dispute/adjudicate exigem proposta accepted e falhariam. Ficaria pendência sem resolução. Se a escolha for preservar cancelamento unilateral antes de homologar, implementar uma transição terminal explícita de resultado encerrado por cancelamento, com ator/motivo/data/auditoria e notificação na MESMA transação. Preservar o resultado proposto/contestação como evidência, sem vencedor nem contabilização, sem reaproveitar confirmation/Admin para fingir consenso. Essa transição demanda alteração de constraints/triggers e testes; não está no candidato.

As corridas devem usar a mesma trava da proposta. Se confirmação/Admin homologar primeiro, cancelamento falha e a contabilização futura só pode ocorrer uma vez. Se cancelamento permitido vencer primeiro, confirmação/Admin falha como estado encerrado, a auditoria fica preservada e nenhum saldo realizado é lançado. Replay devolve a resposta original, sem duplicar evento/lançamento. Não basta filtrar saldo por proposal.state: isso permitiria sumir pontuação; futuro ledger realizado deve ser imutável e único por resultado/participante. Correção excepcional futura exige lançamento compensatório auditado e regra própria, não DELETE/reset.

O candidato conserva tudo desde o início do resultado e evita evasão unilateral de derrota/contestação, mas também impede saída unilateral quando a outra pessoa não responde. Isso precisa de escolha explícita; não existe SLA automático, prazo de recurso nem expiração inventada. Admin decide contestados; pendente parado não vira homologado automaticamente.

Pergunta simples sugerida: **“Depois que alguém informa o resultado, qualquer participante ainda pode cancelar com motivo até a confirmação, ou o acordo fica bloqueado para cancelamento e segue para confirmação/contestação?”** Mostrar que a primeira opção também permitiria cancelar durante contestação e evitar pontuação; após homologação nenhuma opção permite apagar resultado.

## Pastucômetro: período natural recomendado

Recomendação para aprovação: **por edição da Copa Junge, começando por CJ7**, usando uma chave canônica imutável `COPA_JUNGE_7`, não nome/username ou temporada ativa do navegador. A classificação acompanha toda a edição; resultado validado depois de encerrado o campeonato permanece na edição do acordo. Não atribuir à edição/temporada da data de homologação. Não misturar CJLeagueSeason1/2, CJ6, futurasCJ8 ou janelas móveis30dias.

Hoje `matches.edition` é restrita aCJ7 e a área inteira éCJ7; propostas livres não têm colunaedition própria. Antes de admitir outras edições, fazer migração explícita para registrar edição imutável também na proposta livre e nos futuros lançamentos, validar edição da partida no servidor e filtrar todas as consultas por edição. Não confiar em parâmetroseason do frontend. Não implementar este DDL ainda. A janela pública de30dias do permalink é política de acesso, não período autorizado do agregado; totais públicos podem revelar informação além dela e precisam de aprovação de exposição/período.

**Volume/“Total Apostado” continua sem definição.** Opções diferentes: quantidade recebida pelo vencedor, risco próprio por lado, número de acordos ou soma de ambos. Não escolher uma, somar riscos assimétricos nem incluir/excluir cancelados silenciosamente. Pergunta separada: “No volume da edição, você quer contar número de acordos ou qual quantidade de Pastucas por participante?” Fórmula do saldo realizado, empate/cancelado/inconclusivo e exposição pública continuam pendentes; flags/endpoint/ledger/UI seguem desligados. “Pastucas” são pasteis reais; não há carteira, pagamento, entrega ou transferência no site.
