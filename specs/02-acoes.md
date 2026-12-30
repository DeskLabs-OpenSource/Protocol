# 02. Ações, recibo e resultado incerto

Schemas: `context`, `receipt`, `get-receipt.input`, `get-receipt.output`. Onde cada um viaja está em
[`mcp/README.md`](../mcp/README.md).

## O pedido

Quem pede manda o contexto com uma `idempotency_key` (UUID em minúsculas) por **operação lógica**.
(contrato)

- A mesma chave vale para toda repetição daquela operação, sempre com o mesmo corpo e a mesma
  correlação. Por isso chave e corpo são gravados antes do envio. (comprovada)
- Nova intenção, chave nova, mesmo que os argumentos sejam iguais.
- `expires_at` diz até quando o receptor pode iniciar o efeito. CONVÉM mandar sempre que uma ação
  atrasada for pior que nenhuma.
- `budget` limita o gasto que o pedido pode causar na casa do outro.

## Ordem no receptor

1. Credencial: vínculo, organização e capacidade concedida.
2. Versão, forma do contexto, cabeçalho igual à chave, `hop`.
3. **Recibo da chave.** Se existe com o mesmo corpo, devolve; se o corpo ou a ação diferem,
   `idempotency_conflict`; se está em curso, `idempotency_in_progress`.
4. `expires_at`, orçamento, aprovação, disponibilidade e outras pré-condições.
5. Grava a reserva da chave de forma durável.
6. Executa e grava o recibo. Efeito no próprio banco fica na mesma transação do recibo.

O passo 3 vem antes do 4 porque a repetição de uma marcação encontra o horário ocupado por ela mesma.
Conferir a agenda primeiro responde "indisponível" a quem já marcou. (comprovada)

O escopo da chave é o vínculo: a mesma chave em outra ação é conflito, já que a consulta recebe só a
chave. (contrato)

"Mesmo corpo" compara a ação e os argumentos **como chegaram**. O que o receptor escolhe depois (sala,
profissional, revisão do serviço) fica fora da comparação, senão a repetição escolhe outro recurso e vira
conflito com ela mesma. (comprovada) O contexto também fica fora: repetir depois de `expires_at` devolve o
recibo guardado.

`idempotency_conflict` **nunca leva recibo**. O recibo daquela chave é o da operação anterior, e um segundo,
com `not_applied`, a contradiria. Vai só o erro, em `_meta["desklabs.protocol/error"]`. (contrato)

Consulta com chave fora da forma é `invalid_request`, nunca `found: false`: a ausência seria prova de uma
chave que ninguém usou. (contrato)

## O recibo

`state` é o trabalho; `outcome` é o efeito.

| `state` | `outcome` possível |
|---|---|
| `submitted`, `working`, `input_required` | o que se sabe até agora |
| `completed` | `applied` ou `not_applied` |
| `failed` | qualquer um; `error` obrigatório |
| `canceled` | qualquer um: parte pode ter ocorrido |
| `rejected` | `not_applied`; `error` obrigatório |

- Aceito não é feito. Mensagem na fila do provedor é `working`, não `completed`. (comprovada)
- Estado terminal não muda. A exceção é `outcome`, que pode passar de `unknown` a um valor conhecido.
- Recibo `unknown` não vence enquanto não for resolvido. Os outros duram ao menos `ttl_seconds`, com
  mínimo de 24 h.
- O recibo não leva o corpo do pedido nem dado pessoal: só ids opacos.
- `deduplicated: true` avisa que a resposta veio do recibo guardado.

## Quando a resposta se perde

Tempo esgotado depois do envio, conexão cortada, HTTP 5xx e resposta fora da forma têm o mesmo
significado: `unknown`. DNS que não resolve, conexão recusada e recusa local antes do envio são
`not_applied`, porque nada saiu. (comprovada)

Isso classifica a **tentativa**. A operação só é `not_applied` se nenhuma tentativa dela ficou sem
resposta: conexão recusada na repetição não desfaz a dúvida da primeira. (contrato)

```text
resposta chegou com recibo?
├─ sim: applied, ou not_applied já terminal ... fim
│       not_applied com state aberto .......... ainda pode sair: acompanhar pelo recibo
│       outcome unknown ....................... consultar mais tarde
└─ não: o efeito é unknown
   ├─ o receptor tem desklabs_get_receipt? consultar pela chave
   │  ├─ found: true .......................... usar o recibo
   │  ├─ found: false, absence_is_proof: true . nada começou até agora, e isso não encerra: repetir com a mesma chave
   │  │                                         e o mesmo corpo, ou desistir (ver abaixo)
   │  └─ found: false, absence_is_proof: false  seguir
   ├─ a capacidade declara honored: true, dentro de ttl_seconds?
   │  └─ sim .................................. repetir com a mesma chave e o mesmo corpo
   ├─ o domínio permite conferir por leitura? .. ler (por exemplo, a agenda) e concluir
   └─ não .................................... continua unknown: uma pessoa resolve
```

Nunca: repetir com chave nova, repetir em receptor que não honra a chave, dizer à pessoa que falhou.

**Desistir com segurança.** `absence_is_proof` descreve o instante da consulta. Um pedido atrasado na
rede ainda pode chegar depois dela. Para concluir `not_applied` em definitivo, quem pede espera passar
o `expires_at` que mandou e consulta de novo. Quem não mandou `expires_at` não tem como desistir: repete
com a mesma chave ou fica em `unknown`. (contrato; ACTIONS-CALLER-10)

**Quando declarar `absence_is_proof: true`.** Só se a reserva é gravada antes de qualquer efeito e
nenhum recibo pode ter sido apagado por prazo ou limpeza. Na dúvida, `false`. Quem pede também não
confia na ausência depois de `ttl_seconds` contados do primeiro envio.

## Repetir conforme `error.retry`

| Valor | Quem pede |
|---|---|
| `never` | para |
| `same_key` | repete a mesma operação, com espera crescente; se `outcome` é `unknown`, consulta antes |
| `after_fix` | corrige a causa antes de pedir de novo |

Toda recusa é de um destes dois tipos, e o receptor escolhe qual antes de responder. (contrato)

| Recusa | O receptor | A mesma chave depois |
|---|---|---|
| com recibo `rejected` | grava o recibo **antes** de responder, com o prazo dos demais | devolve a mesma recusa, mesmo que a condição tenha mudado. Tentar de novo pede chave nova |
| sem recibo, só o erro | não grava nada; a chave não foi gasta | pode executar, com o mesmo corpo, corrigida a causa |

Receptor que não guarda recusa usa sempre a segunda forma. Recibo `rejected` que não foi gravado é
promessa falsa: quem pediu encerra o caso, e uma cópia atrasada do pedido ainda executa.

A recusa sem recibo fala só da tentativa que a recebeu. Se uma tentativa anterior da mesma operação ficou
sem resposta, a operação continua `unknown`.

## Aprovação do lado de quem executa

Se a casa exige aprovação, o recibo volta `submitted`, `not_applied` e
`approval: {required: true, state: "pending", approval_id}`. O receptor executa quando a pessoa
aprovar, e quem pediu acompanha pelo recibo. `input_required` fica para quando a pergunta é a quem
pediu.

**Efeito feito, confirmação pendente.** É outro caso: a casa grava a reserva na hora e confirma depois,
como o horário que já saiu da agenda e a equipe ainda vai aceitar. (contrato)

| Quando a pessoa decide | `state` | `outcome` | `approval.state` |
|---|---|---|---|
| antes do efeito | `submitted` | `not_applied` | `pending` |
| depois do efeito, que já existe | `completed` | `applied` | `pending` |

- No segundo caso, quem pediu diz "reservado, falta a confirmação", nunca "confirmado". Por isso lê
  `approval` sempre, mesmo com `requires_approval: false` no manifesto: aquele campo fala só da decisão
  anterior ao efeito.
- A decisão muda `approval.state` no recibo guardado. `state` e `outcome` ficam: o pedido causou a
  reserva, mesmo que a casa a desfaça. `denied`, `expired` e `canceled` querem dizer que a reserva não
  vale mais.
- O estado atual do compromisso se lê por consulta ou evento do domínio. O recibo conta o que o pedido
  causou.
