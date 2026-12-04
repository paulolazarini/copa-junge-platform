# Ícones de navegação — ajuste isolado

- Comunidade: `messages-square` (conversa).
- Times: `shield` (equipe).
- Pick’ems: `target` (palpite).
- Pastola: `clipboard-list` (escalação/fantasy).
- Apostuca: asset canônico `/assets/pastuca.png`, com o espaço transparente recortado apenas pelo slot CSS.

A captura Library fornecida pelo usuário foi materializada pelo fluxo suportado e inspecionada: mostra a repetição de Comunidade/Times e ausência de símbolos em Pastola/Pick’ems. Não é um novo desenho de Pastuca. O bitmap existente foi preservado, sem edição ou nova marca.

Os quatro SVGs novos vêm do mesmo commit Lucide já fixado no projeto, com a licença existente. O sprite foi regenerado pelo script oficial local; não há pacotes novos. O texto de Pick’ems agora é sincronizado sem apagar seu ícone.

Verificação: cinco assets distintos, todos decorativos com `aria-hidden=true`, bitmap com `alt` vazio, rótulos preservados; menu aberto e foco conferidos em desktop 1280 e mobile 390, sem overflow. A auditoria axe-core do header retornou zero violações, com checagens de contraste incompletas nos controles antigos (select/chevron/logout). Foram aprovados 14 testes direcionados de ícones, menu, rotas e cliente Pick’em. Screenshots locais: `icons-desktop.png` e `icons-mobile.png`.

Este ajuste está em commit separado. Não inclui publicação e não deve entrar no push de fotos/contador sem autorização específica.
