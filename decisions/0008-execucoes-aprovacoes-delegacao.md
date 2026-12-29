# 0008. Execução e aprovação em ferramentas próprias; delegação experimental

Estado: aceita em 0.1.0. Classe: experimental.

**Contexto.** Trabalho que dura minutos ou espera uma pessoa não cabe numa resposta de `tools/call`.

**Problema.** Acompanhar e cancelar esse trabalho entre produtos, com os clientes MCP que existem.

**Alternativas.**

- MCP Tasks: extensão ainda com pouco suporte em clientes, e com outro ciclo por revisão.
- Endpoint A2A: obriga a implementar todas as operações do núcleo dele.
- Só eventos: não há como perguntar o estado nem cancelar.

**Decisão.** Cinco ferramentas `desklabs_*` com os estados do A2A. A aprovação amarra o hash do texto mostrado. A
delegação acrescenta mãe, orçamento e teto de saltos, e fica marcada como experimental.

**Consequências.** Qualquer cliente MCP consegue usar. A passagem para A2A ou MCP Tasks é tradução de nomes.

**Custos.** Mais uma forma de tarefa no mundo, e consulta repetida até haver evento.

**Rever quando.** um produto usar delegação de verdade, ou MCP Tasks estiver nos clientes que a família usa. Se em três
casos reais ninguém precisar de `desklabs_submit_execution`, retirar.

**Evidência.** Aprovação: um produto prende a decisão ao conteúdo de forma durável e o outro tem pedido, prazo e canal;
um caminho mostra até 1000 caracteres e executa o resto. Execução e delegação entre produtos: não
exercitadas.
