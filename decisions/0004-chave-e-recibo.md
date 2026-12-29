# 0004. Chave por operação e consulta do recibo

Estado: aceita em 0.1.0. Classe: comprovada.

**Contexto.** O MCP avisa que, perdida a resposta, a ferramenta pode já ter rodado. Os dois produtos usam chaves, em
formatos diferentes: UUID em um, SHA-256 dos argumentos em parte do outro.

**Problema.** Repetir sem duplicar, e saber o que ocorreu sem repetir.

**Alternativas.**

- Hash dos argumentos: confunde duas intenções iguais e muda se o corpo é remontado.
- Só repetir com a mesma chave: não serve a receptor que a ignora nem depois do prazo.
- Só consultar o domínio, como ler a agenda: funciona às vezes e não prova autoria.

**Decisão.** Chave UUID por operação lógica, com escopo no vínculo, e `desklabs_get_receipt` obrigatório para quem
executa ações. A resposta traz `absence_is_proof`, porque não achar só prova algo se a reserva é
gravada antes do efeito. O recibo é consultado antes de qualquer pré-condição.

O receptor compara os argumentos como chegaram. Conflito de chave volta sem recibo, e recusa com recibo é
gravada antes da resposta.

**Consequências.** Quem chama tem uma árvore de decisão única. O protocolo não transmite hash de corpo e por isso não
precisa de JSON canônico.

**Custos.** Guardar recibo por 24 h ou mais, e sem prazo quando incerto. Reservar antes do efeito.

**Rever quando.** o MCP definir chave e consulta próprias.

**Evidência.** No DeskcommCRM, a ferramenta que procura vaga e marca consultava a vaga antes do recibo, e a repetição
podia responder indisponível pelo próprio compromisso (PR 7320). No mesmo
produto, a sala escolhida entrava no corpo comparado: a repetição escolhia outra sala e recebia conflito com um
recibo `not_applied`, com o compromisso já gravado. As funções de JSON canônico dos dois
produtos, executadas com a mesma entrada, deram textos diferentes.
