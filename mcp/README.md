# O perfil no MCP

## Onde viaja

| O quê | Onde |
|---|---|
| contexto | `params._meta["desklabs.protocol/context"]` |
| chave, para receptor anterior ao protocolo | cabeçalho HTTP `Idempotency-Key`, UUID sem aspas |
| recibo | `result._meta["desklabs.protocol/receipt"]` |
| erro sem recibo possível | `result._meta["desklabs.protocol/error"]`, com `isError: true` |
| saída das ferramentas `desklabs_*` | `result.structuredContent` |

- `_meta` em vez de argumento porque receptor antigo o ignora, e argumento novo seria recusado por quem
  valida a entrada de forma estrita ([decisão 0002](../decisions/0002-contexto-em-meta.md)).
- Contexto e cabeçalho com chaves diferentes: `invalid_request`. Só o cabeçalho, sem contexto: vale o
  comportamento anterior do produto.
- O erro vai em `error` do recibo quando há recibo. Fica em `_meta["desklabs.protocol/error"]` quando
  não há um: contexto inválido, versão recusada, ferramenta de consulta, recusa que o receptor não guarda
  e, sempre, `idempotency_conflict`. Quem chama lê os dois lugares.
- Ferramenta `desklabs_*` e ação com contexto nunca devolvem `isError: true` sem o erro do protocolo num
  dos dois lugares.
- Credencial recusada pode ser HTTP 401 ou 403 do transporte, sem corpo do protocolo.
- `outcome: "unknown"` não usa `isError: true`: um cliente genérico leria como convite a repetir.
- `content` leva também um texto curto, para cliente que não lê `structuredContent`.

## Ferramentas

[`tools.json`](tools.json) traz nome, descrição, perfil, dicas e o `$id` dos schemas de entrada e saída.
Sirva só as do perfil que cumpre.

O schema servido em `inputSchema` é uma cópia sem `$id`, com o `$ref` de `uuid` trocado por
`{"type": "string", "format": "uuid"}` e o de `timestamp` por `{"type": "string", "format": "date-time"}`.
Ela fica num subconjunto plano: objeto com
propriedades `string`, `number`, `integer`, `boolean` ou lista delas, sem objeto aninhado, `$ref`,
`oneOf`, `pattern` nem `minimum`. É o que o cliente mais restrito da família aceita; fora disso, ele
descarta a ferramenta inteira. A validação completa, pelo schema original, continua no receptor: `format` sozinho não recusa nada em
muitos validadores. Convém seguir o mesmo limite
nas ferramentas do próprio produto que outro vá chamar.

`outputSchema` é opcional. Quem servir precisa embutir as referências, porque o cliente não busca URN.

`annotations` são dicas. Preencha as quatro, e não as use para autorizar.

Exemplo de pedido e resposta:

```json
{"method": "tools/call", "params": {
  "name": "crm_book_appointment",
  "arguments": {"starts_at": "2027-01-05T13:00:00Z"},
  "_meta": {"desklabs.protocol/context": {
    "protocol_version": "0.1.0",
    "idempotency_key": "8e03978e-40d5-43e8-bc93-6894a57f9324",
    "correlation_id": "5f0c2c1e-7a0b-4e55-8a57-0d5f6f1b9a10",
    "hop": 0,
    "actor": {"product": "deskvoice", "installation_id": "7d1c0c5e-1f7e-4b53-8f0a-3b1f7f5f2a10"}}}}}
```

```json
{"content": [{"type": "text", "text": "Marcado."}],
 "_meta": {"desklabs.protocol/receipt": {
    "protocol_version": "0.1.0",
    "receipt_id": "c1a5b7d2-3e4f-4a6b-8c9d-1e2f3a4b5c6d",
    "idempotency_key": "8e03978e-40d5-43e8-bc93-6894a57f9324",
    "correlation_id": "5f0c2c1e-7a0b-4e55-8a57-0d5f6f1b9a10",
    "state": "completed", "outcome": "applied", "deduplicated": false,
    "occurred_at": "2026-12-29T14:31:02Z"}}}
```

## Revisões do MCP

O perfil usa só o que é igual nas revisões 2025-06-18, 2025-11-25 e 2026-07-28: `tools/list`,
`tools/call`, `_meta` e `structuredContent`. Não depende de sessão.

O que a
[2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog) muda para quem
implementa:

| Mudança | Efeito aqui |
|---|---|
| sem `initialize` nem `Mcp-Session-Id`; cada pedido leva `io.modelcontextprotocol/protocolVersion` e `clientCapabilities` em `_meta` | as chaves convivem com a do contexto. Quem lê `_meta` ignora as que não são suas |
| `server/discover` obrigatório | versão do MCP, não do perfil. O manifesto continua sendo ferramenta |
| cabeçalhos `Mcp-Method` e `Mcp-Name` | exigidos pelo transporte. `Idempotency-Key` continua valendo |
| `resultType` nos resultados | `complete`, ou `input_required` do próprio MCP, que não é o `input_required` do perfil |
| cliente que fecha a conexão cancela o pedido | o receptor não abandona um efeito entre a execução e o recibo: termina e grava. Para quem chama, conexão fechada é `unknown` |
| Tasks fora do núcleo, como extensão | não usada; a execução tem ferramentas próprias |

O texto do MCP avisa que, perdida a resposta de um `tools/call`, a ferramenta pode já ter rodado. É essa
lacuna que o recibo fecha.

Exercitado: o par de referência, em memória, sem transporte MCP; e, em bancada, o servidor MCP do DeskcommCRM por
HTTP, chamado pelo DeskVoice, com contexto, recibo e consulta. Não exercitado: servidor na revisão 2026-07-28.
