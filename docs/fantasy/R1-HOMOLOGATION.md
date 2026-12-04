# R1 homologada e mercado R2 aberto

Execução autorizada em 20/10/2026, pelo fluxo administrativo existente: importação R1, homologação R1 e abertura R2, cada ação com chave idempotente própria. Nenhuma migração intermediária da parcial foi necessária.

- R1: FINALIZADA, versão 1, lock 1; três MD2, seis mapas, 58 ratings observados por mapa e um zero administrativo de série para Junge, cuja ausência estava confirmada. Estatísticas de completes não foram atribuídas a atletas oficiais.
- Resultado: 59 registros, 30 preços calculados pela fórmula vigente e 34 pontuações. A prévia homologada coincide com a validada; nenhuma divergência de preço ou score.
- R2: ABERTA, versão 0, lock 0; fechamento preservado em 25/10/2026 às 18h30 de Brasília (21h30 UTC), primeiro jogo às 19h.
- Snapshots R1, escalações, saldos, ledger, revisão 1 da parcial e confirmação de início preservados por comparação de fingerprints. A R2 não tem snapshot nem liberação pública das escolhas.
- Ranking usa os pontos oficiais uma vez, sem parcial da R1 na rodada atual. As 30 notas da R2 permanecem pendentes, sem zeros inventados.
- O trigger existente criou exatamente uma notificação interna de abertura da R2. Emails continuam desligados. Nenhuma regra ou dado da Apostuca foi alterado.

Backup consistente de recuperação verificado antes das ações, armazenado localmente fora do Git com diretório 0700 e arquivo 0600. Dados privados e credenciais não integram este documento nem a publicação.

Payload revisado SHA256: `13519b1d5fc622c54e56726bbf3a649d3a581b37b8931da7d5c880f984c86514`. Prévia canônica MD5: `2717253b27d337d14ddd9ab1056e8017`. Validação prévia: 58 testes offline e oito cenários SQL descartáveis distintos, incluindo replay, capitão, preços, proteção de escolhas e notificação deduplicada.

Ajuste de apresentação associado: o resumo da aba Jogadores só apresenta uma parcial da rodada selecionada e marca o histórico finalizado como Homologada. O controlador versionado permanece intacto.

Correção posterior em preparação, por decisão explícita de 20/10: agregado oficial da série e preço congelado por não participação. Este documento mantém o histórico da homologação v1; consultar [dry-run novo, sem aplicação](R1-OFFICIAL-SERIES-CORRECTION.md).
