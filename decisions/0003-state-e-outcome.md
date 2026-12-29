# 0003. `state` separado de `outcome`

Estado: aceita em 0.1.0. Classe: comprovada.

**Contexto.** Uma ação pode terminar mal e mesmo assim ter produzido efeito: o provedor aceita a mensagem e a
confirmação não chega.

**Problema.** Um campo só de estado transforma "não sei" em "falhou", e alguém repete.

**Alternativas.**

- Só os estados do A2A: `failed` esconde a dúvida.
- Um estado `uncertain` a mais: confunde trabalho encerrado com efeito conhecido, e afasta o vocabulário do A2A.
- Só o status HTTP: não descreve efeito.

**Decisão.** Dois campos. `state` diz como está o trabalho; `outcome` diz `applied`, `not_applied` ou `unknown`. Estado
terminal não muda; `outcome` pode sair de `unknown`.

**Consequências.** Todo recibo e todo erro obrigam quem escreve a dizer o que houve com o efeito. Conferir depois tem onde
ser registrado.

**Custos.** Combinações a proibir por schema (`completed` com `unknown`, `rejected` com `applied`) e uma ideia a mais
para explicar.

**Rever quando.** não previsto.

**Evidência.** Os dois produtos já tiveram de criar o conceito em separado (`outcome: "unknown"` no DeskVoice,
`resultado_incerto` no DeskcommCRM). Leitura de código mostrou caminhos que ainda registram como falha um
envio que pode ter saído, inclusive um recibo guardado por 24 h.
