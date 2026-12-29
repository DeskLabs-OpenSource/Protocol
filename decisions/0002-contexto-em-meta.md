# 0002. Contexto e recibo em `_meta`

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** Os produtos são atualizados em dias diferentes. Um lado novo vai falar com um antigo por muito tempo.

**Problema.** Levar chave, correlação e saltos numa chamada MCP sem quebrar quem não os conhece.

**Alternativas.**

- Argumentos da ferramenta: visíveis no schema, mas receptor de validação estrita recusa a chamada inteira, e receptor frouxo ignora a chave sem avisar.
- Cabeçalhos HTTP: não existem em todo transporte MCP e misturam contrato com infraestrutura.
- `structuredContent` para o recibo: mistura-se ao resultado de domínio e ao `outputSchema` dele.

**Decisão.** `params._meta["desklabs.protocol/context"]` e `result._meta["desklabs.protocol/receipt"]`. A chave vai
também em `Idempotency-Key`, para receptor anterior que já a honra. Erro sem recibo vai em
`_meta["desklabs.protocol/error"]`.

**Consequências.** Receptor antigo atende como antes. O modelo de linguagem não vê nem preenche o contexto: quem o monta é
o código.

**Custos.** Cliente MCP genérico não mostra `_meta`; por isso o resultado leva também texto. Dois lugares para a
chave obrigam a recusar divergência.

**Rever quando.** todos os produtos em uso falarem o perfil, para retirar o cabeçalho.

**Evidência.** A especificação MCP 2026-07-28 mantém `_meta` para dados de terceiros com prefixo próprio. O DeskVoice já
manda a chave da agenda no cabeçalho para não quebrar versão antiga do DeskcommCRM.
