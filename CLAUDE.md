# Blush: regras do projeto para o Claude

Plataforma de agenda, clientes e caixa para profissionais de beleza. Cada profissional tem um espaço
(tenant) isolado. O funcionamento e os passos manuais estão no `README.md`: leia antes de propor mudanças.

Este repositório é **público**. Nunca coloque nele, nem neste arquivo: chaves, senhas, `.env`, backups,
UIDs, e-mails ou telefones de pessoas reais, nem o número do suporte.

## Bancos

| Projeto Firebase | Dados | O que pode |
|---|---|---|
| `blush-testes` | fictícios | usar no desenvolvimento |
| `blush-producao` | reais, do site no ar | nada é gravado, alterado ou apagado sem autorização explícita para aquela ação |
| `amaquiagem-system` | reais, cópia antiga | nunca alterar nem apagar |

- O `frontend/.env.local` aponta sempre para o `blush-testes`. Nunca copie dados reais para ele.
- Testes que gravam rodam no emulador, com o projeto `demo-blush`.
- Chaves de conta de serviço ficam fora do repositório, nunca são mostradas e são apagadas depois do uso.

## Como trabalhar

- Uma mudança por vez, cada uma na própria branch e no próprio PR.
- Antes de programar algo maior, apresente o plano (arquivos, modelo de dados, regras) e espere a aprovação.
- Nunca faça merge na `main` (ela publica o site), nunca publique regras do Firestore
  e nunca mude a Vercel nem a Cloudflare.
  Quem faz isso é o responsável pelo projeto.
- Passos manuais no Firebase, na Vercel, na Cloudflare ou no GitHub vão num bloco único e destacado, pronto para copiar e
  enviar ao Claude no navegador, com as autorizações necessárias. Quando precisar de senha ou e-mail,
  o bloco manda parar e pedir para a pessoa digitar.
- No fim, mostre o que mudou, o resultado dos testes e o que ainda depende de passo manual.
- O autor dos commits precisa ser o mesmo dos anteriores (`git log`), ou a Vercel pode recusar a publicação.

## Código

- Plano grátis do Firebase (Spark): sem Cloud Functions. A lógica fica no app e nas regras. As exceções são
  dois servidores pequenos na Cloudflare: cobrança (`cobranca/`) e páginas públicas (`pagina/`). A chave do Asaas fica só
  no de cobrança, nunca no app nem no repositório. Dados de clientes nunca vão para o de páginas.
- A cota de leituras é do projeto inteiro: leia por período ou por cliente, nunca a coleção toda.
- Todo caminho do banco sai de `frontend/src/lib/paths.ts`.
- Contas e decisões são funções puras em `frontend/src/lib/domain`, com testes.
- Código simples, sem dependência nova sem necessidade. O app é usado no celular: confira em 360 px de largura.
- Textos em português, neutros quanto ao gênero de quem usa e das clientes. Use hífen (-), nunca travessão.
- Mudou o que o app guarda, quem recebe dados, um prazo ou a devolução? Atualize junto os termos e a privacidade, em `site/textos`.
- O nome da plataforma fica só em `frontend/src/lib/brand.ts`. A página de apresentação (`site/`) também lê de lá.

## Comandos

```bash
node preparar.mjs    # prepara um computador novo e confere um já preparado

cd frontend          # antes de cada PR, rode os quatro
npm run typecheck && npm run lint && npm test && npm run build

cd site              # página de apresentação
npm run previa && npm test

cd cobranca          # servidor de cobrança
npm test

cd pagina            # servidor das páginas públicas
npm test

cd tools             # regras do Firestore, migração e servidores, no emulador (Java 21)
npm test
```

No PowerShell do Windows, rode um comando por vez: o `&&` só existe no PowerShell 7.

## Pendências conhecidas

- O endereço antigo, na Vercel, fica no ar congelado até as profissionais mudarem para o novo (veja "Endereço antigo" no `README.md`).
  Até lá, nenhuma mudança nas regras ou no formato dos dados pode quebrar a versão antiga.
- Antes de abrir o cadastro: preencher as variáveis `RESPONSAVEL_*` do `blush-site` (veja "Página de apresentação" no `README.md`).
- A saudação em Hoje mostra só a primeira palavra do nome.
