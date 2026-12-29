# 0007. Vínculo por par, com capacidades, sem OAuth obrigatório

Estado: aceita em 0.1.0. Classe: comprovada.

**Contexto.** A integração atual usa um token por organização, colado à mão, com papel amplo.

**Problema.** Conceder o mínimo, revogar de qualquer lado e não exigir servidor de autorização em cada instalação.

**Alternativas.**

- Papel do produto: alcança muito além do que a integração usa.
- OAuth 2.1 obrigatório: exige servidor de autorização dos dois lados, e o fluxo entre máquinas não existe hoje no produto que já tem OAuth.
- Documento em `/.well-known`: público e sujeito a registro na IANA.

**Decisão.** Vínculo por par de instalações e organização, criado por pessoa nos dois lados, com capacidades nomeadas,
segredo por direção, validade e revogação imediata. O manifesto é autenticado e mostra só o que a
credencial alcança.

**Consequências.** O outro lado comprometido alcança só o concedido. OAuth pode emitir o token onde já existir.

**Custos.** A criação é manual em 0.1.0, e cada produto precisa de tela e de tabela de concessões.

**Rever quando.** houver três ou mais produtos ligados na mesma instalação, ou terceiros pedindo vínculo.

**Evidência.** Leitura do conector do DeskVoice: usa sete ferramentas e quatro rotas do DeskcommCRM, e a tela oferece
só papéis que alcançam muito mais, como configurar automações.
