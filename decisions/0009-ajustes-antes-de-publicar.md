# 0009. Ajustes na cópia congelada antes de publicar 0.1.0

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** A cópia de `compatibility/frozen/0.1.0/` foi feita antes da revisão fria. A versão ainda não foi
publicada: não há tag nem produto que a declare como publicada.

**Problema.** A revisão achou defeitos que só se corrigem estreitando valor aceito. Depois de publicar, cada um
pediria outra linha de versão.

**Alternativas.**

- Publicar como está e corrigir em 0.2: nasce com um defeito conhecido em consulta de recibo.
- Afrouxar o comparador: ele deixaria de pegar o mesmo erro na próxima vez.

**Decisão.** Refazer a cópia congelada e `SOMAS`, uma única vez, com o que está listado aqui:

- as quatro entradas de consulta (`get-receipt`, `get-execution`, `cancel-execution`, `get-approval`) e o
  `expires_at` de `request-approval` usam os tipos comuns `uuid` e `timestamp`, em vez de só `format`;
- `timestamp` tem `pattern` completo, e não só o `Z` final;
- `approval` do recibo virou o tipo comum `approval_status`, sem mudar a forma, e `execution` ganhou o mesmo
  campo, que a spec 04 já citava e o schema não tinha;
- só texto: as descrições de `requires_approval`, `profiles` e `approval`.

A partir da publicação, vale a regra do `AGENTS.md`: cópia congelada não se edita.

**Consequências.** Id em maiúsculas é recusado como `invalid_request` em qualquer linguagem. Antes, a consulta
podia responder `found: false, absence_is_proof: true` para uma ação aplicada.

**Custos.** Quem copiou os schemas durante o desenvolvimento precisa copiar de novo, com `SOMAS`.

**Rever quando.** nunca: a exceção termina na publicação.

**Evidência.** `jsonschema` em Python, com a configuração padrão, aceitou `lixo` como chave, porque `format` ali é
anotação. O par de referência deu prova falsa de ausência com a chave em maiúsculas.
