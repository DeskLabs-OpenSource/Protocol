# Compatibilidade

As regras estão em [`specs/07-versoes.md`](../specs/07-versoes.md). Aqui fica o que as confere.

| Arquivo | Conteúdo |
|---|---|
| [`matrix.json`](matrix.json) | o que acontece em cada par de versões |
| [`fixtures/old-pair.json`](fixtures/old-pair.json) | chamador e receptor anteriores ao protocolo |
| [`fixtures/future-pair.json`](fixtures/future-pair.json) | pedido, manifesto e evento de versões que ainda não existem |
| `frozen/<versão>/` | cópia dos schemas de cada versão publicada, com `SOMAS` |
| [`compare.mjs`](compare.mjs) | compara a cópia com os schemas atuais |

O comparador é conservador: passa campo opcional, definição, tipo de evento e código de erro novos, e
texto. Qualquer outra diferença reprova, mesmo as que alargam. Ele olha a forma; mudança de sentido
depende de revisão.

Ao publicar uma versão da mesma linha: `npm run somas`, copiar `schemas/` para `frozen/<versão>/` e
incluir a pasta em `tests/compatibility.test.mjs`. As cópias anteriores continuam sendo comparadas.
