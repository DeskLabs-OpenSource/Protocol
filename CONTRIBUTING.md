# Contribuir

Uma mudança no protocolo começa por um caso real: qual produto pede ou recebe o quê, e o que hoje dá
errado. Abra uma issue com o caso antes de propor schema.

1. Faça um fork. Node 22 ou mais novo, `npm ci`, `npm test`. Nada aqui pede credencial, serviço ou acesso à DeskLabs,
   e a CI do pull request roda os mesmos comandos, sem segredo.
2. Siga a seção "Se você vai alterar" do [`AGENTS.md`](AGENTS.md).
3. Mudança de regra atualiza, no mesmo pedido, a spec, o schema, os exemplos, a exigência e o teste.
4. Escolha entre alternativas vira arquivo em `decisions/`, com a condição que faria revê-la.

Falha de segurança não vai em issue nem em pull request: veja [`SECURITY.md`](SECURITY.md). Exemplo e teste usam só
dado inventado. O que você envia entra sob a licença [MIT](LICENSE).

Commits em português, no formato Conventional Commits. O que entra e quem decide está em
[`GOVERNANCE.md`](GOVERNANCE.md).
