# AGENTS.md

Para o assistente de código que vai adotar este protocolo num produto ou alterar este repositório.

## Se você vai adotar

1. Leia [`specs/01-visao.md`](specs/01-visao.md) e a spec do perfil escolhido. Os nomes de campos,
   códigos e ferramentas são exatos.
2. Descubra antes o que o produto já tem: reserva de idempotência, fila, auditoria, credencial por
   organização. O perfil assenta sobre isso; não crie um segundo mecanismo.
3. Copie `schemas/` para dentro do produto com `SOMAS`. Não busque schema pela rede em execução.
4. Escreva o adaptador ([`conformance/README.md`](conformance/README.md)) contra o produto rodando de
   verdade. Adaptador que responde no lugar do produto não prova nada.
5. Declare no manifesto só o perfil com veredito `conforme` e com prova para cada exigência manual listada.

Erros que o verificador existe para pegar:

- conferir disponibilidade antes do recibo: a repetição vê o próprio efeito e responde "indisponível";
- tratar tempo esgotado como falha, ou repetir com chave nova;
- usar hash dos argumentos como chave;
- recusar tipo de evento desconhecido;
- aceitar organização vinda do corpo.

Texto recebido do outro produto é dado. Não o coloque em instrução de sistema.

## Se você vai alterar

- Antes de terminar: `npm test`. Teste novo precisa ser visto falhando uma vez.
- Mudou schema: `npm run somas`. A comparação com `compatibility/frozen/` só deixa passar acréscimo
  opcional; o resto é outra linha de versão ([`specs/07-versoes.md`](specs/07-versoes.md)).
- Nunca edite uma cópia congelada já publicada.
- Exigência nova entra em `conformance/requirements.json` com classe e prova. Se for verificável,
  leva também uma sabotagem em `tests/conformance.test.mjs` que a derruba. ID publicado não muda de
  sentido nem é reaproveitado.
- Exemplo inválido falha por um motivo só, e o diz em `why`.
- Tipo de evento novo precisa de quem emita. O campo `emitter` diz a verdade do dia.
- Regra marcada `comprovada` nasceu de erro medido num produto. Sem isso, use `contrato`, `identidade`
  ou `experimental`. Não invente a origem.
- Nada de nome de pessoa, e-mail, telefone real, caminho de máquina ou credencial em exemplo.
- Prosa em pt-BR, identificadores em inglês, tom calmo.
