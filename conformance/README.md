# Conformidade

| Arquivo | Conteúdo |
|---|---|
| [`requirements.json`](requirements.json) | exigências: `id`, `profile`, `level`, `class`, `text`, `proof` |
| [`vectors/signatures.json`](vectors/signatures.json) | assinatura: válida, vencida, alterada, rotação |
| [`vectors/actions.json`](vectors/actions.json) | passos contra quem executa ações |
| [`vectors/events.json`](vectors/events.json) | passos contra quem recebe eventos |
| [`vectors/versions.json`](vectors/versions.json) | negociação de versão |
| [`check.mjs`](check.mjs) | o verificador |
| [`reference/peer.mjs`](reference/peer.mjs) | par mínimo em memória, que também é um exemplo de adaptador |

Os JSON bastam para testar em outra linguagem. Neles, `k1` e `e1` são apelidos de UUID novos a cada
vetor, `$max_hop+1` é um acima do teto do manifesto e `$past` é um instante já vencido.

## Rodar

```bash
node conformance/check.mjs --profile <perfil> --target <adaptador.mjs> [--json]
```

Confere `core` e o perfil pedido.

| Saída | Veredito | Significa |
|---|---|---|
| 0 | `conforme` | toda exigência MUST de prova automática passou ou não se aplica |
| 1 | `não conforme` | alguma exigência falhou |
| 2 | | erro de uso |
| 3 | `incompleto` | nada falhou, mas alguma MUST de prova automática não foi medida |

O veredito cobre só a prova automática. As MUST de prova manual saem listadas (`manual` no JSON), e o
perfil só vai ao manifesto depois da prova de cada uma.

| Resultado | Significa |
|---|---|
| `passou` | conferido agora |
| `falhou` | a exigência não é cumprida |
| `não se aplica` | o produto não tem o caso |
| `não medido` | o adaptador não oferece o meio, ou a prova é do produto. **Não é aprovação** |

Use uma instalação de teste: o verificador cria, repete e cancela trabalho de verdade.

## O adaptador

Um módulo cujo `default` é uma função, assíncrona ou não, que devolve um objeto. Tudo é opcional; o que
falta vira `não medido`. Só `action.exclusive`, `otherAction`, `uncertainAction` e `causedActions`
aceitam `false`, que declara que o produto não tem o caso e vira `não se aplica`: por exemplo,
`uncertainAction: false` quando todo efeito é no próprio banco.

| Membro | O que faz | Perfis |
|---|---|---|
| `callTool(name, args, {meta, headers, credential})` | chama a ferramenta MCP com `params._meta = meta` e devolve o `result`, ou `{httpStatus}` se o transporte recusou. `credential`: `valid`, `none`, `other` (outro vínculo) ou `revoked` | todos |
| `credentials` | lista das credenciais além de `valid` que o adaptador sabe usar | `core`, receptor, execuções |
| `action` | `{tool, args(), effects(), exclusive}`. `args()` devolve `{first, second}`, dois corpos válidos, diferentes e nunca usados. `effects()` conta os efeitos no mundo. `exclusive: true` se repetir o corpo com outra chave deve ser recusado, como em horário já ocupado; `false` se não há recurso que se esgote | receptor |
| `uncertainAction` | `{tool, args(), effects()}` de uma ação cujo provedor não confirma | receptor |
| `otherAction` | `{tool, args(), effects()}` de uma segunda ação, para provar que a chave não vale em duas. `false` se o produto só tem uma. Pode ser a mesma de `uncertainAction` | receptor |
| `deliverEvent({headers, body})` | entrega os bytes na rota do produto e devolve `{status}` | consumidor |
| `consumer` | `{secret, source, event(), reactions()}`. `event()` devolve `{type, dataschema, data, subject?}` de um fato a que o produto reage; `reactions()` conta as reações já processadas | consumidor |
| `captureEvents({failures, cause})` | faz o produto emitir um evento para um receptor que responde 500 nas primeiras `failures` tentativas, e devolve `[{headers, body}]` de todas. `cause`: `{correlation_id, causation_id, hop}` da mensagem que o causou | produtor |
| `producer` | `{secret}` | produtor |
| `runAction(peer, {cause})` | faz o produto pedir uma ação usando `peer.callTool` no lugar da rede e devolve `{outcome}`: o que o produto concluiu | chamador |
| `callerTool`, `callerReply(args, name)` | nome da ferramenta e resposta de domínio que o produto espera do outro lado | chamador |
| `callerResource` | `{type, id}` que o recibo `applied` do outro lado leva em `resource`, para o produto que só conclui sabendo qual registro foi criado | chamador |
| `causedActions` | `false` se nenhuma ação do produto nasce de mensagem recebida de outro produto | chamador |
| `execution` | argumentos de `desklabs_submit_execution` para um trabalho que não termine sozinho em segundos | execuções, delegação |
| `restart()` | reinicia o produto | execuções |
| `budget` | orçamento aceito; padrão `{unit: "usd_cents", limit: 500}` | delegação |
| `decideApproval(id, state)` | decide como uma pessoa | aprovações |
| `approvalTtlMs` | prazo do pedido que vai vencer; padrão 2000 | aprovações |
| `close()` | encerra | todos |

`effects()` e `reactions()` precisam ler o resultado de verdade, como uma contagem no banco. Se o
produto processa depois de responder, a função espera a fila esvaziar.
