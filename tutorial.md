## 🛠️ Como rodar o projeto com integração STRIPE em Homologação

Para executar o projeto completo com integração de pagamentos Stripe em ambiente de **homologação**, abra **terminais separados** e execute os comandos abaixo.
---
#### ⚠️ Pré-requisitos
##### Docker Desktop deve estar aberto e em execução.
---

### 🔵 1. Rodar o projeto Frontend
```bash
npm run dev
```

### 🟡 2. Rodar o projeto no backend supabase com Docker
```bash
npx supabase start
```

### 🟢 3. Rodar as functions no supabase Docker local (serve para rodar as suas Edge Functions (funções do servidor))
```bash
npx supabase functions serve --env-file ./supabase/functions/.env --no-verify-jwt
```

### 🔵 4. Rodar a integração da STRIPE ambiente homologação - (roda para processar os pagamentos)
```bash
./stripe listen --forward-to localhost:54321/functions/v1/stripe-webhook
```

📦 Arquivo necessário
Certifique-se de que o arquivo stripe.exe esteja presente no projeto para desenvolvimento e testes.

✔️ Resultado

Após executar todos os comandos em terminais distintos, todo o ambiente estará configurado para desenvolvimento e homologação da integração Stripe.