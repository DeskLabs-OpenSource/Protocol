# 06. Vínculo, autenticação e autorização

## O vínculo

Um vínculo liga uma organização de uma instalação a uma organização de outra. (contrato)

- Nasce por ato de pessoa autorizada **nos dois lados**. O endereço do outro é digitado; não há
  descoberta automática.
- Concede **capacidades nomeadas** (`appointments.book`), e não um papel. Papel dá mais do que a
  integração usa. (comprovada)
- Tem um segredo por direção: a credencial de ação que cada lado emite e o segredo `whsec_` com que
  cada lado assina os eventos que envia.
- Pode ter validade. Pode ser revogado por qualquer lado, com efeito já na chamada seguinte; o evento
  `desklabs.link.revoked.v1` só avisa.

O fluxo de criação ainda não tem ferramenta comum: em 0.1.0 cada produto tem a sua tela, e a troca é
manual.

## Autenticação

- Ação e consulta: `Authorization: Bearer`, só por HTTPS. Onde o produto já tem OAuth, ele pode emitir
  esse token; o protocolo não exige.
- Evento: assinatura Standard Webhooks ([`03-eventos.md`](03-eventos.md)).
- O segredo aparece uma vez, é guardado em hash (quando só se confere) ou cifrado (quando é preciso
  usá-lo), e não entra em log.
- Troca sem parada: o novo passa a valer junto com o anterior por um prazo curto; em evento, as duas
  assinaturas vão no mesmo cabeçalho.

## Autorização

1. A organização e o vínculo saem da credencial. Argumento com outra organização é ignorado ou
   recusado. (comprovada)
2. A capacidade precisa estar em `granted`; senão, `forbidden`.
3. A política da casa decide: limite, horário, aprovação, orçamento.
4. Recurso de outro vínculo responde como inexistente (`not_found`, `found: false`).

`actor` serve à auditoria e pode restringir, nunca ampliar.

## Nomes de capacidade

O nome é o que os dois lados comparam em `granted` e no manifesto. A ferramenta MCP vai em `tool`, e cada
produto usa a sua. (contrato)

| `name` | Ação |
|---|---|
| `appointments.book` | marca num horário informado |
| `appointments.check_and_book` | confere a disponibilidade e marca na mesma chamada |
| `appointments.reschedule` | muda o horário de um compromisso existente |

Nome fora da tabela é válido: a lista só evita dois nomes para a mesma ação. Entra aqui a ação que um
segundo produto passa a pedir. Quem chama escolhe pelo `name` e lê a ferramenta em `tool`, sem deduzir um
do outro.

## Manifesto

`desklabs_get_manifest` devolve o que **esta credencial** alcança: versões, perfis, capacidades e
limites. É a única chamada que atende qualquer `protocol_version`, porque é nela que se descobre a
versão em comum. Não fica em `/.well-known` nem sem autenticação: revelaria versão e capacidades de
cada instalação a quem varrer a rede, e nome novo ali exige registro (RFC 8615).

`profiles` pode ser vazio: o produto fala as mensagens e ainda não provou um perfil inteiro. É melhor que
declarar o que não cumpre. As capacidades valem do mesmo jeito, cada uma com o que diz de `idempotency`.

## Rede

Dois produtos na mesma máquina podem não se alcançar por endereço privado, porque a guarda de saída de
cada um recusa. O caminho previsto é o endereço público com HTTPS. Não afrouxe a guarda por causa do
protocolo.
