# 0006. Leitor tolerante e comparador conservador

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** Não há servidor central que atualize os dois lados juntos.

**Problema.** Permitir que um lado cresça sem parar o outro, e perceber quebra antes de publicar.

**Alternativas.**

- Schemas fechados (`additionalProperties: false`): pegam erro de digitação e quebram a cada campo novo.
- Sem regra: cada mudança vira uma negociação.
- Conferir compatibilidade semântica por teste: não é possível em geral.

**Decisão.** Schemas abertos. Quem lê ignora o que não conhece, inclusive tipo de evento, com registro. O teste compara
com a cópia congelada e só aceita acréscimo opcional; alargar um valor aceito também reprova.

**Consequências.** Campo, evento e código novos cabem na mesma linha. Estados e `retry` só mudam em outra linha.

**Custos.** Campo digitado errado passa como desconhecido, salvo se for obrigatório. O comparador recusa mudanças que
seriam seguras em um dos sentidos.

**Rever quando.** o comparador recusar com frequência mudança que os dois lados aceitariam.

**Evidência.** O DeskcommCRM já usa cópia congelada para o contrato de módulos, separando quebra de acréscimo. O corpo
estrito do relatório de ligação do DeskVoice serve a quem emite e quebraria quem lê.
