# Changelog

O número segue as regras de [`specs/07-versoes.md`](specs/07-versoes.md): em 0.y, só a mesma linha (`0.1`) é compatível.

## 0.1.0 (experimental)

Primeira versão pública.

- Schemas JSON Schema 2020-12 de contexto, recibo, erro, manifesto, vínculo, execução, aprovação e eventos, com
  exemplos válidos e inválidos.
- Oito perfis e 85 exigências com identificador, das quais 64 têm prova automática. `delegation` é experimental dentro
  do experimental: nenhum produto usa.
- Verificador de conformidade com adaptador, vetores em JSON e um par de referência em memória.
- Cópia congelada dos schemas e comparador que reprova qualquer mudança que não seja acréscimo opcional.

Conhecido e não resolvido:

- O prefixo `desklabs` e os `$id` em URN são provisórios ([decisão 0005](decisions/0005-urn-provisoria.md)).
- Responder a `input_required` e criar o vínculo ainda não têm ferramenta comum.
- Nenhum produto declara um perfil, e nenhum evento sai no formato daqui.
