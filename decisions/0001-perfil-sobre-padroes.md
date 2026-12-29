# 0001. Perfil sobre padrões abertos, sem transporte próprio

Estado: aceita em 0.1.0. Classe: contrato.

**Contexto.** DeskVoice e DeskcommCRM são instalados em separado, cada um com seu banco. Os dois já falam MCP e já
entregam webhooks, com corpos, assinaturas e formatos de chave diferentes.

**Problema.** Fazer os dois se entenderem sem criar mais uma peça para o dono da instalação operar.

**Alternativas.**

- Protocolo próprio completo: refaz o que MCP, CloudEvents e A2A já definem.
- Só MCP: não conta fatos entre servidores com suporte amplo, e não define repetição segura de `tools/call`.
- A2A completo: descreve tarefas e estados, mas a repetição do envio é opcional e não há estado para efeito desconhecido; nenhum produto o usa.
- Um acordo por par de produtos: é o que existe, e já divergiu.

**Decisão.** MCP para ação e consulta; CloudEvents 1.0.2 com Standard Webhooks `v1` para fatos; JSON Schema 2020-12
e RFC 9457 para dados e erros. O perfil só acrescenta contexto, recibo, manifesto, vínculo e catálogo.

**Consequências.** Bibliotecas existentes servem. O vocabulário de estados é o do A2A, o que deixa aberta uma extensão
futura.

**Custos.** Acompanhar a evolução de quatro especificações. Dois caminhos, ação e evento, em vez de um.

**Rever quando.** houver um caso real de delegação longa ou de conversa entre produtos; então o perfil vira extensão A2A,
e não um segundo protocolo de tarefa.

**Evidência.** Leitura das especificações e do código dos dois produtos em dezembro de 2026. A distância do webhook
assinado do DeskcommCRM ao Standard Webhooks são nomes de cabeçalho, ordem da base assinada, base64 e
formato do segredo. O DeskVoice ainda não assina.
