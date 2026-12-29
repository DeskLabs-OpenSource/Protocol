# 08. Erros

Forma da RFC 9457, com quatro membros a mais. (contrato) Schema: `error`. Códigos:
`schemas/errors/codes.json`, com status, `retry` e `outcome` padrão de cada um.

| Membro | Para quê |
|---|---|
| `code` | o que o programa compara. Desconhecido vale como `internal` |
| `retry` | se repetir resolve: `never`, `same_key`, `after_fix` |
| `outcome` | o que houve com o efeito |
| `errors` | campo a campo, em erro de validação |

O valor na mensagem vale mais que o padrão do catálogo: o receptor sabe mais.

Pontos que confundem:

- `idempotency_conflict` diz respeito a **este** pedido, que não teve efeito. O anterior, com a mesma
  chave, pode ter tido. Volta sempre sem recibo ([`02-acoes.md`](02-acoes.md)): para saber do anterior,
  consulte a chave.
- `idempotency_in_progress` é `unknown`: há um efeito a caminho.
- `peer_unavailable` só vale quando nada saiu. Saiu e não voltou, é `outcome_unknown`.
- `internal` é `unknown` por padrão. Só diga `not_applied` se a transação foi desfeita com certeza.
- Em recibo, `error.outcome` é igual a `outcome`.

`detail` é para pessoas: sem dado pessoal, sem rastro interno. Quem recebe não o interpreta por programa
nem o entrega a um modelo como instrução.

Rotas que já existem no produto mantêm o formato delas. Esta forma vale para o que é do protocolo.
