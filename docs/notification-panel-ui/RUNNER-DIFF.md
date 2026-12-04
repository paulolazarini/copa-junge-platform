# Retomada coordenada — runner corrigido

A parent autorizou uma execução do runner que estava no commit 1e6c52a, após a negativa anterior confirmadamente não executada. Não houve repetição dessa negativa sem nova autorização.

O ajuste em relação ao último runner executado antes da negativa foi:

```diff
 b('set','viewport',String(width),String(height));
 evaluate('window.dispatchEvent(new Event("resize"));true');
+// The shared header closes open popovers while changing its responsive layout.
+b('hover','.portal-notifications-toggle');
+if(evaluate(`${panel}.hidden`))b('click','.portal-notifications-toggle');
+wait(`${panel}.hidden===false&&${panel}.getBoundingClientRect().right<=innerWidth-12`);
 ...
+assert.equal(evaluate(`${panel}.hidden`),false);
 b('screenshot',out+`/screenshots/after-${width}.png`);
```

Essa execução **foi permitida**, concluiu as quatro capturas, verificações de viewport/axe e os fluxos de teclado/menu de conta/leitura sintética. Depois ocorreu timeout técnico em `panel-browser.mjs:33`, aguardando exatamente 30 elementos. Não foi negativa de acesso.

Diagnóstico posterior somente de leitura confirmou 30 itens de fixture, 31 itens renderizados, convite Apostuca anterior retido e duas leituras sintéticas interceptadas. O comportamento de merge já existe em cf517ee: na sobreposição, itens anteriores ausentes da página atual são preservados. O runner é que estava errado.

Correção nova aplicada, **ainda não executada**:

```diff
+// The existing merge contract preserves the older Apostuca notice alongside 30 fresh portal notices.
 evaluate(`window._items=Array.from({length:30},...);window.dispatchEvent(new Event('online'));true`);
-wait('document.querySelectorAll(".portal-notification-item").length===30');
+wait('document.querySelectorAll(".portal-notification-item").length===31');
```

Nenhuma alteração de produto foi feita para atender à asserção. As falhas anteriores de geometria e esta falha de contagem são falhas técnicas de QA; somente a mensagem de auto-review registrada no REVIEW.md era negativa de acesso.

Próxima execução deve ser coordenada com a parent. Capturas foram inspecionadas e aceitas nos quatro tamanhos; vazio/carregando/erro e checagens restantes continuam pendentes. Revisão independente precisa ser concluída pela parent ou por revisor delegado autorizado antes de integrar/publicar.

## Conclusão posterior

A parent esclareceu que falhas técnicas de asserção podem ser diagnosticadas/corrigidas dentro do QA sintético e autorizou a continuação. O runner corrigido com 31 itens executou integralmente com sucesso. Estados vazio/carregando/erro, rolagem e recuperação sem reload estão aprovados; browser-evidence.json é a evidência final. Não houve nova negativa de acesso.
