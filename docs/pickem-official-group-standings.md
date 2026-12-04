# Classificação oficial completa do grupo CJ7

Contrato aditivo: `cj7_pickem_settings.group_standings` contém os seis IDs canônicos em ordem do primeiro ao sexto, ou `null` enquanto não homologado. Não há preenchimento automático, backfill nem inferência por partidas parciais. `playoff_seeds` mantém exatamente quatro posições e os RPCs anteriores continuam compatíveis.

`cj7_pickem_publish_standings(p_standings jsonb)` é um wrapper invoker para o core privado. Exige os seis times distintos da CJ7. Reutiliza, na mesma transação, o publisher existente dos quatro seeds: autorização por UID e email JWT verificado do administrador, corte de publicação de 23/11/2026 21h BRT, bloqueio da linha de settings e proibição de mudar os seeds depois de palpites dos playoffs salvos. A nova coluna tem validação que exige os seis IDs e os primeiros quatro iguais aos seeds. Não há permissão direta de escrita para anon/authenticated.

Publicação legada de quatro seeds iguais preserva as seis posições. Uma mudança permitida nos quatro seeds limpa explicitamente `group_standings` para `null`; a classificação completa deverá ser homologada novamente. A troca de quinto/sexto continua permitida com os mesmos quatro seeds, pois não muda confrontos existentes. Não altera pontuação ponderada, desempates manuais de usuários, palpites salvos ou payloads/views públicos de playoffs.

Cliente:

- `loadSettings()` retorna `group_standings_supported: true` quando a coluna existe. Apenas erro PostgreSQL `42703` usa leitura legada, com `group_standings: null` e capability `false`; falhas de autorização/rede continuam erros.
- `setGroupStandings(array6)` chama somente o novo RPC. Nunca descarta quinto/sexto enviando quatro ao RPC antigo.
- `validateOfficialGroupStandings(value)` retorna boolean.
- `resolveOfficialGroupStandings(settings)` retorna cópia dos seis IDs se válidos e consistentes com os quatro seeds; caso contrário `null`.

A UI deve desabilitar publicação completa em backend sem a capability. O SQL foi preparado em arquivo criado pelo CLI `supabase migration new`; nenhuma execução remota foi feita.

Validação: `node --test tests/pickem-official-standings.test.mjs tests/pickem-client.test.mjs` (12 testes). Teste PostgreSQL: `node --test tests/pickem-standings-database.test.mjs`. O harness usa exclusivamente cluster local temporário; somente o corte futuro é ajustado no teste sintético para exercitar publicação. Na primeira execução, o host bloqueou a inicialização de PostgreSQL por esgotamento de IDs SysV (`shmget`, 56 bytes, `No space left on device`), antes de executar qualquer SQL. A tentativa com mmap teve o mesmo bloqueio. Após liberação do slot exclusivo, a execução passou: classificação completa, compatibilidade do publisher legado, autorização, prazo, atomicidade e imutabilidade dos seeds. O cluster foi encerrado e a ausência dos PIDs e IPCs próprios foi confirmada; nenhum SQL remoto foi executado.
