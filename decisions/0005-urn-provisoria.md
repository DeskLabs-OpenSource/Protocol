# 0005. URN nos `$id` e prefixo `desklabs`

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** CloudEvents recomenda DNS reverso no `type`, e JSON Schema pede `$id` absoluto. A posse de um domínio
para isso não está confirmada.

**Problema.** Publicar identificadores que não apontem para um domínio de outra pessoa.

**Alternativas.**

- URL de um domínio não confirmado: risco de identidade alheia.
- URL do repositório: prende o nome ao lugar de hospedagem.
- UUID em URN: único, e ilegível.

**Decisão.** `urn:desklabs:protocol:0.1:<nome>` nos `$id`, `urn:desklabs:<produto>:…` no `source` e `desklabs.` no
`type`.

**Consequências.** Nada é buscado pela rede: os schemas são copiados para dentro do produto.

**Custos.** `desklabs` não é um espaço de nomes URN registrado na IANA. Trocar depois será outra linha de versão.

**Rever quando.** o dono confirmar o domínio, de preferência antes de haver dois produtos em uso.

**Evidência.** Nenhuma medição. É uma escolha provisória e reversível enquanto não há adoção.
