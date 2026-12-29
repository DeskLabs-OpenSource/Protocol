# 05. Aprovações

Uma aprovação é a decisão de uma pessoa sobre um conteúdo exato. Schemas: `approval` e
`request-approval.input`.

Há dois casos, e só o segundo usa as ferramentas deste perfil:

1. **Quem executa exige aprovação na própria casa.** Aparece no recibo
   ([`02-acoes.md`](02-acoes.md)).
2. **Um produto pede que uma pessoa do outro decida.** Por exemplo, o pedido nasce num produto e a
   equipe acompanha pendências no outro. Usa `desklabs_request_approval` e `desklabs_get_approval`.

## Regras

- `content` é o texto inteiro que a pessoa vai ler, e `content_hash` é `sha256:` seguido do SHA-256
  dos bytes UTF-8 dele. Quem recebe recalcula e recusa se diferir. Conteúdo que não cabe na tela ou no
  canal é recusado, nunca cortado. (comprovada)
- O hash é do texto, e não de um JSON: os dois produtos já têm JSON canônico, e eles divergem.
  (comprovada)
- Todo pedido tem prazo. Sem resposta, `expired`, e o efeito não ocorre. Não há aprovação por silêncio.
  (comprovada)
- Decisão tomada não muda.
- Só pessoa autorizada decide. Agente não aprova o próprio pedido. (identidade)
- Quem executa confere, no ato, hash, prazo e estado, e grava `consumed_at` na mesma transação que
  inicia o efeito. Vale uma vez. Mudou um byte do conteúdo, pede de novo. (comprovada)
- `decided_by` é um id opaco da casa onde a pessoa decidiu.

O outro lado informa que uma pessoa aprovou. Se isso basta para executar é decisão local de quem
executa.
