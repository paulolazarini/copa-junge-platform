# Correções compatíveis com Apostuca v3

Avatar do aceitante na extremidade direita e texto à esquerda, espelhados ao criador. Preserva ordem do DOM, identidade, quantidades, fallback e nomes longos. Manutenção/falha de consulta mostra mensagem própria em vez de afirmar inexistência de registros; criação bloqueada até resposta válida com feature aberta.

Sem mudança de schema, contrato, proposta, acordo, resultado, Auth ou SMTP. V2 permanece separada até migração confirmada.

Validação: 32 testes Node sem falhas; navegador com RPC sintético de manutenção/falha/vazio real e acordo v3 em PostgreSQL local, em 320/390/768/1280, sem overflow persistente. Capturas e relatórios neste diretório. Nenhuma ação sobre aposta real durante QA.

Publicação deste patch específico foi rejeitada pela revisão automática por faltar autorização explícita para o patch separado na main. Resultado preparado localmente para revisão. A main remota permanece faf9114; legado aberto.
