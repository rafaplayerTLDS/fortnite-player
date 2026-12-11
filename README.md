# Fortnite Player Stats — StreamElements + Render

API intermediária em Node.js para o comando `!player NICK` no StreamElements.

## O que faz

1. Recebe o nick Epic pelo parâmetro `name`.
2. Resolve o nick para Epic Account ID.
3. Consulta as estatísticas disponíveis para a conta.
4. Devolve uma linha de texto para o chat.
5. Mantém cache curto para reduzir chamadas repetidas.

A integração usa a API de terceiros `api-fortnite.com`. Ela não é oficial nem afiliada à Epic Games. A disponibilidade dos campos depende da resposta da API, do plano contratado e das configurações de privacidade do jogador.

## Arquivos

- `server.js`: servidor e integração com a API Fortnite.
- `package.json`: dependências e inicialização.
- `.env.example`: exemplo de configuração local.
- `render.yaml`: configuração de deploy no Render.
- `.gitignore`: impede envio de `.env` e `node_modules`.

## 1. Criar chave da API

Crie uma conta em https://www.api-fortnite.com/ e gere uma API Key no painel.

**Nunca publique a chave no GitHub.**

## 2. Publicar no GitHub

Crie um repositório vazio e envie o conteúdo desta pasta. Não envie seu arquivo `.env` real.

## 3. Publicar no Render

1. Entre em https://dashboard.render.com/
2. Selecione **New > Blueprint** (se quiser usar `render.yaml`) ou **New > Web Service**.
3. Conecte o repositório do GitHub.
4. Se usar Web Service manualmente:
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Health Check Path: `/`
5. Em **Environment**, adicione:
   - Key: `FORTNITE_API_KEY`
   - Value: sua chave privada da API.
6. Faça o deploy.

O Render fornece a variável `PORT`; o servidor já escuta em `0.0.0.0`.

## 4. Testar

Abra:

- `https://SEU-SERVICO.onrender.com/`
- `https://SEU-SERVICO.onrender.com/health`
- `https://SEU-SERVICO.onrender.com/fortnite/player?name=Ninja`

O último endereço deve devolver texto simples para o chatbot. Se o jogador não existir, não tiver dados acessíveis ou a API não autorizar a consulta, será devolvida uma mensagem de erro.

## 5. Comando StreamElements

Crie um comando `!player`, permissão `Everyone`, e use esta resposta, substituindo o domínio:

```text
$(customapi https://SEU-SERVICO.onrender.com/fortnite/player?name=$(queryescape $(1:)))
```

Exemplo de uso no chat:

```text
!player RAFATLDS
```

## Observações importantes

- O endpoint de estatísticas usa Epic Account ID; por isso o servidor primeiro resolve o display name.
- `$(customapi)` precisa acessar uma URL pública HTTPS. `localhost` não funciona no StreamElements.
- O plano gratuito do Render pode suspender o serviço após inatividade e causar atraso na primeira consulta.
- K/D, vitórias, partidas e horas são exibidos somente se os campos correspondentes vierem na resposta da API. Se a API não fornecer minutos jogados, horas aparecerá como `N/D`.
- O código tenta reconhecer nomes comuns de campos. A estrutura real da resposta deve ser validada após configurar a API Key; se a API usar outros nomes, ajuste os aliases em `makeChatMessage`.
- A API e os limites de uso podem mudar. Consulte https://www.api-fortnite.com/docs.
