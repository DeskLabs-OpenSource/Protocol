# 04. Execuções, cancelamento e delegação

Uma execução é um trabalho durável com objetivo, dono, estado e desfecho. Use quando o resultado não
cabe na resposta de uma ação. Schema: `execution`.

## Ciclo

```text
submitted -> working <-> input_required
submitted -> rejected
submitted, working, input_required -> completed | failed | canceled
```

Os estados têm o mesmo sentido do A2A 1.0.1. Os quatro terminais são imutáveis; só `outcome` ainda pode
sair de `unknown`. (contrato)

- `desklabs_submit_execution` devolve logo, com a execução já gravada. Resposta perdida: repetir com a
  mesma chave devolve a mesma execução.
- `input_required` quer dizer que **quem pediu** precisa responder. Espera por alguém da casa de quem
  executa é `working`, com `approval` se for o caso.
- **O estado interno é traduzido ao sair.** Biblioteca, fila ou motor de fluxo podem usar os mesmos nomes
  com outro sentido, e quem lê de fora só tem o desta spec. O caso comum é a aprovação interna guardada
  como `input_required`: exposta assim, o par conclui que é ele quem deve responder, e os dois esperam para
  sempre. (contrato)

  | Por dentro, a execução espera | Por fora |
  |---|---|
  | resposta de quem pediu | `input_required`, com `input_request` |
  | aprovação ou resposta de alguém da casa | `working`, com `approval` |
  | horário, vaga na fila, nova tentativa, outro sistema | `working` |

  A tradução vale para `desklabs_get_execution`, para o recibo e para o evento: espera interna não emite
  `desklabs.execution.input_required.v1`.
- A resposta a `input_required` ainda não tem ferramenta própria: cancele e submeta outra, ou use uma
  ferramenta do produto. (experimental)
- Entrada estruturada pede uma ferramenta própria do produto, com schema próprio, que devolva
  `execution_id` no recibo. `desklabs_submit_execution` é para objetivo em texto.
- Quem morre avisa: `failed` definitivo cria pendência visível a uma pessoa, na mesma transação.
  (comprovada)

## Cancelamento

Cancelar é um pedido. (contrato)

- Se dá para parar já, volta `canceled`. Senão, volta o estado atual com `cancel_requested_at`, e a
  execução para no próximo ponto seguro.
- Repetir não é erro. Em execução terminal, devolve o estado como está.
- `outcome` diz o que ficou feito. Cancelar não desfaz.

## Delegação (experimental)

Nenhum produto usa. Confirma a regra um caso real em que um agente de um produto entregue trabalho a
outro; derruba, se todos os casos couberem em ações simples.

- `actor.execution_id` de quem delega vira `parent_execution_id` na execução criada, com a mesma
  correlação.
- O orçamento da filha é uma fatia: mesma unidade, valor nunca maior que o do contexto. Reserva antes
  do gasto; na dúvida, conta como gasto. Acabou, para com `budget_exceeded`.
- O teto de `hop` também é o teto de profundidade, e impede ciclo entre produtos.
- Cancelar a mãe pede o cancelamento das filhas. A mãe continua responsável pelo resultado.
