# 01. Visão e responsabilidades

Cada regra normativa diz a classe entre parênteses: **comprovada** (nasceu de erro medido num
produto), **identidade** (princípio da família), **contrato** (existe porque dois lados precisam
concordar) ou **experimental** (hipótese). DEVE equivale a MUST; CONVÉM, a SHOULD. A lista completa,
com ID e prova, é `conformance/requirements.json`.

## Qual mecanismo usar

| Mecanismo | Serve para | Não serve para |
|---|---|---|
| **MCP** (`tools/call`) | pedir uma ação ao outro produto; consultar | avisar que algo ocorreu |
| **Evento** | contar um fato já ocorrido, sem esperar resposta | pedir, perguntar, dar ordem |
| **Consulta** | saber a verdade quando a mensagem se perdeu | acompanhar por repetição contínua o que chega por evento |
| **Fila** | organizar o trabalho dentro do produto | contrato entre produtos: nunca é exposta |
| **API REST** | pessoas e integrações do próprio produto | este protocolo |

Um evento é escrito no passado (`appointment.created`). Se a frase natural é uma ordem, o que falta é
uma ação.

## Princípios

1. Incerto não é falha. `unknown` só se resolve por consulta, por repetição com a mesma chave e o
   mesmo corpo num receptor que declara honrá-la, ou por uma pessoa. (comprovada)
2. A chave identifica a operação, e não o conteúdo. Marcar A, trocar para B, voltar para A são três
   intenções; o hash dos argumentos veria duas. (comprovada)
3. A organização vem da credencial. (comprovada)
4. Texto vindo de outro produto é dado, nunca instrução. (identidade)
5. Quem executa decide. Aprovação, orçamento e agente informados por quem pede são informação.
   (identidade)
6. Cada produto funciona sem o outro. (identidade)

## Correlação, causa e saltos

Os três viajam em toda ação e todo evento. (contrato)

| Campo | Em ação | Em evento | Regra |
|---|---|---|---|
| correlação | `correlation_id` | `correlationid` | nasce na origem e é copiada até o fim |
| causa | `causation_id` | `causationid` | causa imediata: `id` do evento, `idempotency_key` da ação ou `execution_id` |
| saltos | `hop` | `hop` | 0 quando a origem é uma pessoa ou um relógio; mensagem causada por outra recebida com `hop` n sai com n+1 |

Quem recebe acima do próprio `limits.max_hop` recusa a ação (`hop_limit_exceeded`), ou guarda o evento
sem reagir. O valor é de cada instalação; 5 é um bom começo, ainda sem medição (experimental).
Ninguém reduz o `hop` para passar.

`traceparent` pode acompanhar, para diagnóstico. Não substitui a correlação: rastro técnico é
amostrado e recomeçado; a correlação atravessa dias e a espera por uma pessoa.

## Fora de 0.1.0

Registro central, broker, AsyncAPI, OAuth obrigatório, endpoint A2A, MCP Tasks e Events, assinatura
assimétrica, leitura de eventos por cursor e SDK. Cada um entra quando um caso real pedir.
