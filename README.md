# DeskLabs Protocol

Versão 0.1.0, **experimental**: a forma pode mudar na linha 0.2. O que foi medido e o que não foi está em
[Estado](#estado).

Um conjunto pequeno de regras para dois produtos, instalados em separado, pedirem ações um ao outro,
contarem fatos e descobrirem o que aconteceu quando a resposta se perde.

## O que é

Um **perfil** de padrões abertos: diz quais partes de cada um são obrigatórias entre produtos e
fecha o que eles deixam em aberto.

| Necessidade | Padrão usado | O que o perfil acrescenta |
|---|---|---|
| pedir ação e consultar | MCP `tools/call` | contexto, recibo, consulta do recibo |
| contar um fato | CloudEvents 1.0.2 com Standard Webhooks `v1` | correlação, causa, saltos, catálogo de tipos |
| descrever dados | JSON Schema 2020-12 | os schemas de `schemas/` |
| dizer o erro | RFC 9457 | `code`, `retry`, `outcome` |

O centro do perfil é uma distinção: **o trabalho pode ter falhado e o efeito ter ocorrido**. Por isso
`state` (o trabalho) e `outcome` (o efeito: `applied`, `not_applied`, `unknown`) são campos separados.

## O que não é

- Não é transporte, servidor, registro central nem SDK. A DeskLabs não opera nada entre os produtos.
- Não é dependência de execução: o produto copia schemas e vetores, e usa a linguagem que quiser.
- Não é requisito para o produto funcionar. Sem o outro lado, cada produto segue inteiro.

## Perfis

O produto declara no manifesto só os perfis que cumpre; a lista pode ser vazia. Todos incluem `core`.

| Perfil | Para quem | Exigências | Conferidas pelo verificador |
|---|---|---|---|
| `core` | todos: manifesto, erros, versão, vínculo | 11 | 8 |
| `events-producer` | emite eventos | 9 | 6 |
| `events-consumer` | recebe eventos | 13 | 10 |
| `actions-receiver` | executa ações pedidas por outro | 20 | 17 |
| `actions-caller` | pede ações | 10 | 8 |
| `executions` | aceita trabalho longo | 9 | 7 |
| `approvals` | mostra pedidos a uma pessoa | 8 | 5 |
| `delegation` | recebe trabalho delegado, com orçamento (experimental) | 5 | 3 |

O que o verificador não alcança tem a prova descrita em
[`conformance/requirements.json`](conformance/requirements.json) e fica por conta do produto.

## Como adotar

Precisa de Node 22 ou mais novo só para rodar o verificador e os testes. Comece pela versão publicada, e não pela
`main`:

```bash
git clone --branch v0.1.0 https://github.com/DeskLabs-OpenSource/Protocol.git
cd Protocol && npm ci && npm test
node conformance/check.mjs --profile actions-receiver --target conformance/reference/peer.mjs  # o par de referência
```

1. Leia [`specs/01-visao.md`](specs/01-visao.md) e escolha o menor perfil que resolve o seu caso.
2. Copie `schemas/` da versão escolhida para dentro do produto, com o arquivo `SOMAS`, e confira a
   soma num teste (`cd schemas && shasum -a 256 -c SOMAS`).
3. Implemente. Para ações, comece por [`specs/02-acoes.md`](specs/02-acoes.md) e
   [`mcp/README.md`](mcp/README.md).
4. Escreva um adaptador e rode o verificador contra o produto em execução:

   ```bash
   node conformance/check.mjs --profile actions-receiver --target /caminho/adaptador.mjs
   ```

5. Chegue ao veredito `conforme` (saída 0; a 3 é `incompleto`), anexe a prova de cada exigência manual
   listada e só então publique o perfil no manifesto. CORE-07 confere a declaração, então a instalação de teste já
   o declara durante a prova; a versão que vai aos usuários, só depois.

A interface do adaptador está em [`conformance/README.md`](conformance/README.md). Quem não usa
Node pode seguir os vetores JSON de `conformance/vectors/` no próprio teste.

## Estado

- Schemas, exemplos, vetores e verificador: exercitados por `npm test`, contra um par de referência em
  memória e variantes sabotadas dele.
- Entre dois produtos reais: **adoção parcial, só na agenda**, e nenhum perfil declarado. O DeskcommCRM devolve
  recibo e manifesto desde a 1.182.0 ([PR 7375](https://github.com/melgarafael/DeskcommCRM/pull/7375)), e o
  DeskVoice manda o contexto e consulta o recibo desde a 0.77.0
  ([PR 868](https://github.com/DeskLabs-OpenSource/DeskVoice/pull/868)). Nenhum exige o outro. Os dois
  conversaram por HTTP numa bancada com banco de verdade e dados sintéticos: resposta perdida, repetição, token
  revogado e processo morto. Em instalação de uso diário: não medido. O estado de cada adoção está no pull request.
- Verificador contra produto real, em 30/12/2026. **DeskVoice 0.77.0,** conector de agenda com o receptor falso:
  passou nas provas automáticas de quem chama (`ACTIONS-CALLER`; a 06 não se aplica). Nem todas as do `core` foram
  medidas, e faltam as manuais: o veredito é `incompleto`. **DeskcommCRM,** agenda, no código que saiu na 1.182.0:
  não cumpre três. CORE-07 (não declara o perfil) e ACTIONS-RECEIVER-13 (o recibo é da organização, e não do
  vínculo) estão nos
  [limites do produto](https://github.com/melgarafael/DeskcommCRM/blob/v1.182.0/docs/integracao/protocolo-desklabs.md).
  Na 12, a repetição não executa de novo; falta o recibo incerto poder ser consultado depois, na agenda externa.
  Nenhum produto tem veredito `conforme`.
- Outra linguagem: os exemplos deram o mesmo resultado num validador em Python. Não há implementação fora do JavaScript.
- Eventos: nenhum produto emite no formato do perfil. O campo `emitter` de
  [`schemas/events/catalog.json`](schemas/events/catalog.json) diz o que existe hoje para cada tipo.
- `delegation` não tem uso em produto. A forma pode mudar.
- O prefixo `desklabs` e os `$id` em URN são provisórios
  ([decisão 0005](decisions/0005-urn-provisoria.md)).

## Onde está cada coisa

| Pasta | Conteúdo |
|---|---|
| `specs/` | as regras, em prosa |
| `schemas/` | JSON Schema, catálogo de eventos e de erros |
| `mcp/` | como o perfil viaja no MCP |
| `compatibility/` | regras de versão, matriz, fixtures e a cópia congelada |
| `conformance/` | exigências, vetores e verificador |
| `examples/` | mensagens válidas e inválidas, com o motivo |
| `decisions/` | por que é assim |

O que muda em cada versão está no [`CHANGELOG.md`](CHANGELOG.md). Para propor mudança, [`CONTRIBUTING.md`](CONTRIBUTING.md);
para relatar falha de segurança, [`SECURITY.md`](SECURITY.md). Licença [MIT](LICENSE).
