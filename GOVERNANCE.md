# Governança

A DeskLabs mantém este repositório. Quem mantém decide versão, prefixo de nomes, licença e publicação.

| Mudança | O que exige |
|---|---|
| texto que não muda regra | revisão de quem mantém |
| campo opcional, evento ou código novo | caso real, exemplos, teste, e a versão sobe no último número |
| exigência nova em perfil existente | o mesmo, mais prova em um produto ou classe `experimental` |
| remoção, novo obrigatório ou mudança de sentido | outra linha de versão e registro em `decisions/` |

Para sair de experimental (1.0.0), o protocolo precisa de dois produtos reais conformes em
`actions-caller` e `actions-receiver`, um evento produzido e consumido entre produtos, e uma
atualização feita com versões diferentes nos dois lados sem perda.

Cada produto continua dono do seu domínio, dos seus dados e da decisão final. O protocolo não autoriza
nada na casa de ninguém.
