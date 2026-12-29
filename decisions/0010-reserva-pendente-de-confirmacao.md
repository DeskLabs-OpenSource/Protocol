# 0010. Reserva feita e pendente de confirmação é efeito aplicado

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** Há casas que gravam o compromisso na hora e o confirmam depois. O horário já saiu da agenda.

**Problema.** A especificação só previa a aprovação anterior ao efeito (`submitted`, `not_applied`). Quem segue a
regra para uma reserva já gravada nega um efeito que existe.

**Alternativas.**

- `submitted` e `not_applied`: falso, e faz quem pediu procurar outro horário e ocupar dois.
- `working` e `applied`: diz que o trabalho do pedido não acabou, e obriga a acompanhar um recibo que só depende
  de uma pessoa da casa.
- Estado novo: alarga `state`, que é fechado de propósito.

**Decisão.** `completed`, `applied` e `approval: {required: true, state: "pending"}`. A decisão muda só
`approval.state`. `requires_approval` no manifesto fala da decisão anterior ao efeito.

**Consequências.** Quem lê só `outcome` sabe que não deve repetir. Quem fala com uma pessoa precisa ler também
`approval`.

**Custos.** Um campo a mais para conferir antes de dizer "confirmado". O verificador não ouve o que o produto diz,
e por isso não confere este ponto.

**Rever quando.** um segundo produto tiver confirmação posterior com outro ciclo.

**Evidência.** Por leitura do código, o DeskcommCRM grava o compromisso como pendente e devolve recibo com esta
forma. Entre os dois produtos, com confirmação da equipe: não exercitado.
