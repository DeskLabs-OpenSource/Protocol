# 03. Eventos

Schemas: `event` (envelope) e um por tipo, listados em `schemas/events/catalog.json`.

## Forma e entrega

O corpo é um CloudEvent 1.0.2 em JSON estruturado, enviado por HTTP POST com
`content-type: application/cloudevents+json` e os três cabeçalhos do Standard Webhooks. (contrato)

| Cabeçalho | Valor |
|---|---|
| `webhook-id` | o `id` do evento |
| `webhook-timestamp` | segundos Unix do envio, renovado a cada tentativa |
| `webhook-signature` | `v1,` e o HMAC-SHA256 em base64 de `id.timestamp.corpo`; várias, separadas por espaço, na troca de segredo |

- `source` é `urn:desklabs:<produto>:<installation_id>:<link_id>`. O par `source` e `id` é único.
- `type` é `desklabs.<produto>.<entidade>.<fato>.vN`; os genéricos dispensam o produto.
- `time` é quando o fato ocorreu.
- `subject` e `data` levam id opaco. Nome, telefone e texto de conversa ficam para a consulta.
  (identidade)

## Quem emite

1. Grava o evento na transação do fato, com o corpo já pronto. Remontar o corpo no reenvio produz
   outra mensagem com o mesmo id. (comprovada)
2. Entrega depois, por fila própria. 2xx encerra. Outra resposta ou tempo esgotado repete, com o mesmo
   corpo e carimbo novo, respeitando `Retry-After`. 410 desliga o destino.
3. A soma das esperas cabe em sete dias, que é a janela de deduplicação de quem recebe.
4. Sem segredo legível, não envia e avisa uma pessoa. (comprovada)

## Quem recebe

1. Confere a assinatura sobre os **bytes recebidos**, em tempo constante, com tolerância de 300 s.
   Aceita se uma das assinaturas confere.
2. Confere que `webhook-id` é o `id` e que `source` é do vínculo dono do segredo.
3. Descarta repetido por `source` e `id`, respondendo 2xx.
4. Grava antes de responder 2xx. Processa depois.
5. Ignora campo desconhecido. Tipo desconhecido recebe 2xx, fica registrado e não gera reação: o outro
   lado atualizou primeiro, e recusar só faria a fila dele crescer. (contrato)
6. `hop` acima do teto: guarda, responde 2xx e não reage.

Não há garantia de ordem. Quem precisa do estado atual consulta.

## Tipos genéricos

| Tipo | Observação |
|---|---|
| `desklabs.execution.started`, `input_required`, `completed`, `failed`, `canceled`, `rejected` | acompanham `state` |
| `desklabs.execution.outcome_resolved` | um `unknown` passou a ser conhecido; o estado terminal continua o mesmo |
| `desklabs.approval.requested`, `approved`, `denied`, `expired`, `canceled` | levam `content_hash` |
| `desklabs.link.revoked` | aviso; a credencial já deixou de valer |
| `desklabs.subject.erased` | pede que a cópia local também seja apagada |

`subject.erased` não tem resposta própria: 2xx significa recebido, não apagado. Quem apagou a cópia
pode emitir o seu, com `causationid` igual ao `id` recebido. Quem recebe um que ele mesmo causou só
registra.

Tipos de domínio em 0.1.0: `deskvoice.call.reported` e `deskcomm.appointment.created`,
`rescheduled`, `canceled`. Os fatos já são emitidos pelos produtos em formatos próprios; a passagem
para este formato está por fazer.
