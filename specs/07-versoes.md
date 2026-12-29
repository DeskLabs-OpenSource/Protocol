# 07. Versões e compatibilidade

Os dois lados atualizam em dias diferentes, e ninguém coordena. (contrato)

## O que tem versão

| Coisa | Onde aparece | Sobe quando |
|---|---|---|
| protocolo | `protocol_version`, `protocol.version`, `compatible` | muda qualquer schema ou regra comum |
| tipo de evento | `.vN` no `type` | muda o sentido ou a forma de `data` |
| capacidade | `version` no manifesto | muda o sentido ou a forma dos argumentos |

`dataschema` identifica o schema usado por quem emitiu. Quem recebe escolhe pelo `type`.

`format` é só anotação em JSON Schema 2020-12, e muitos validadores não a conferem. Por isso id e
instante levam `pattern`, e nenhuma regra do perfil depende de `format`. (contrato)

## Negociação

Compara-se a **linha**, e não o número inteiro: `0.y` enquanto a versão for 0; o número maior a partir
de 1.0. `0.1.0` e `0.1.7` são a mesma linha.

1. Quem chama lê `compatible` no manifesto e usa uma linha que também fala.
2. Sem linha em comum, `unsupported_version`, sem efeito.
3. Receptor sem as ferramentas `desklabs_*` é anterior ao protocolo: vale o comportamento de antes, e
   resposta perdida é `unknown`.

CONVÉM aceitar a linha atual e a anterior por prazo escrito nas notas do produto.

## O que é compatível

| Mudança | Na mesma linha? |
|---|---|
| campo opcional, tipo de evento ou código de erro novo | sim |
| texto de descrição | sim |
| remover, renomear ou tornar obrigatório | não |
| estreitar ou alargar valor aceito, inclusive `enum` | não |
| mudar o sentido mantendo a forma | não, e nenhum teste pega: depende de revisão |

Alargar também quebra: quem lê com a versão antiga encontra um valor que não conhece. O perfil é
rígido onde o valor decide o que fazer (`state`, `outcome`, `retry`) e aberto onde dá para ignorar
(perfil, tipo de evento) ou tratar como `internal` (`code`).

Quem produz não manda campo fora do schema da linha declarada, salvo opcional novo. Quem consome ignora
o que não conhece.

Versão publicada não se altera. `compatibility/frozen/` guarda uma cópia, e o teste compara.
