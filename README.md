# Blush · Gestão para maquiadora

App web (feito para o navegador do celular) para uma maquiadora autônoma: agenda, clientes e caixa.
Roda como **site estático** na Vercel (https://maquiagem-system.vercel.app) e usa o Firestore e o Authentication
no **plano gratuito (Spark)** do Firebase.

## Funcionalidades

- **Hoje**: a agenda do dia primeiro, com a próxima cliente em destaque, WhatsApp e **Feito** a um toque.
  Avisa atendimentos de outros dias que ficaram sem desfecho e lembra do backup semanal.
- **Agenda**: faixa da semana com a carga de cada dia, lista do dia com horários livres (**Encaixar**)
  e o mês como mapa de calor (tocar num dia abre a lista).
- **Novo agendamento** (botão **+**): busca de cliente com as recentes, cadastro rápido, serviço com preço,
  só horários livres, sinal já pago e forma de pagamento. Data passada já registra como **Feito** ou **Faltou**.
- **Fechar o dia**: Feito, Faltou e forma de pagamento de cada atendimento, com o total recebido do dia.
  Também lista os atendimentos de outros dias que ficaram como Agendado.
- **Clientes**: uma busca só (nome, @ ou telefone), **Chamar de volta** (sem visita há 60 dias ou mais)
  e **Aniversariantes**. Perfil com ações, visitas, ficha (pele, alergias, preferências, aniversário) e histórico.
- **Caixa**: recebido no mês, a receber, saídas e saldo; entradas e saídas por dia, todas editáveis;
  **Compras** (antigo Estoque) e **Resumo** (antigos Relatórios) com exportação CSV para o contador.
- **Ajustes**: serviços, formas de pagamento, intervalo entre atendimentos, mensagens prontas,
  perfil e senha, backup em arquivo e modo escuro.
- **Mensagens prontas**: lembrete, chamar de volta e aniversário pelo WhatsApp (link wa.me, sem custo de API).
  No Instagram e no Facebook a mensagem é copiada para colar na conversa.
- **Instalável na tela inicial** e abre sem internet (o Firestore guarda uma cópia no aparelho; gravações
  feitas sem internet sobem quando a conexão volta).

## Como rodar

Pré-requisitos: Node.js 22 ou mais novo e o projeto no [Firebase Console](https://console.firebase.google.com/)
com **Authentication** (Email/Senha) e **Firestore** ativos.

1. Crie `frontend/.env.local` a partir de `frontend/.env.example`, com as credenciais do app Web
   (Configurações do projeto › Geral › Seus apps).
2. Instale e rode:

```bash
cd frontend
npm install
npm run dev        # http://localhost:3000
```

Outros comandos (dentro de `frontend/`):

| Comando | O que faz |
|---|---|
| `npm test` | testes das contas (receita, sinal, datas, horários livres, mensagens) |
| `npm run typecheck` | confere os tipos (TypeScript em modo strict) |
| `npm run lint` | confere o código |
| `npm run build` | gera o site estático em `frontend/out/` |

O GitHub Actions roda os quatro a cada push (`.github/workflows/ci.yml`).

## Publicar

A Vercel está ligada a este repositório: cada push na branch `main` gera o build de `frontend/`
e publica em https://maquiagem-system.vercel.app (leva 1 a 2 minutos).

- Se o build falhar, a versão anterior continua no ar.
- Para voltar uma versão: painel da Vercel › Deployments › versão anterior › Instant Rollback.
- As credenciais do app Web do Firebase ficam nas variáveis de ambiente do projeto na Vercel
  (os mesmos seis `NEXT_PUBLIC_FIREBASE_*` de `frontend/.env.example`).

O site é só arquivos estáticos (sem servidor nem Cloud Functions), então o Firebase continua no plano Spark.
Alternativa também sem custo: o `firebase.json` já deixa o site pronto para o Firebase Hosting
(`firebase deploy --only hosting`, projeto `amaquiagem-system` em `.firebaserc`).

## Segurança: duas configurações feitas à mão no Console

Nada disso é publicado junto com o site, para nenhuma regra do banco mudar sem você ver.

1. **Regras do Firestore**: abra `firestore.rules`, troque `UID_DA_DONA` pelo UID da sua conta
   (Authentication › Usuários) e cole o texto em Firestore Database › Regras › Publicar.
   Assim só a sua conta lê e grava os dados. Se outra pessoa usa o sistema, inclua o UID dela.
2. **Criação de contas desligada**: em Authentication › Configurações › Ações do usuário,
   desmarque a criação de contas. Novas pessoas são cadastradas por você em Authentication › Usuários.

## Backup

Em **Ajustes › Backup**, o botão **Baixar backup** lê todas as coleções e baixa um arquivo `.json`
(só leitura: nada é alterado). O app lembra na tela Hoje quando passa uma semana sem backup.
A exportação automática do Firestore exige o plano Blaze, por isso o backup é manual.

## Como o app economiza leituras (cota grátis: 50 mil por dia)

- Clientes, serviços, formas de pagamento e ajustes são lidos uma vez por sessão e reaproveitados em todas as telas.
- Atendimentos e lançamentos são lidos por período (dia, semana, mês) ou por cliente, nunca a coleção inteira.
- As telas usam leituras ao vivo (`onSnapshot`) com o cache do aparelho: voltar para uma tela não relê tudo,
  e não há atualização automática a cada minuto.
- Nenhuma consulta precisa de índice composto: só faixa de data com ordenação na mesma data,
  ou igualdade em um campo (cliente, status), com a ordenação feita no aparelho.

## Estrutura

```
maquiagem-system/
├── frontend/                  # Next.js 14 (export estático) + TypeScript + Tailwind
│   ├── public/                # manifesto, ícones e service worker
│   └── src/
│       ├── app/
│       │   ├── (auth)/login/
│       │   └── (admin)/       # dashboard (Hoje), schedule, close-day, clients, cliente, financial, settings
│       ├── components/        # folhas (sheets), agenda, clientes, caixa, ajustes
│       ├── hooks/useAuth.ts
│       ├── lib/
│       │   ├── domain/        # regras puras com testes: datas, dinheiro, receita, horários, mensagens
│       │   ├── firestore.ts   # leituras e gravações (sem índice composto)
│       │   ├── live.ts        # leituras ao vivo
│       │   └── refdata.tsx    # cadastros lidos uma vez por sessão
│       └── types/
├── firebase.json              # alternativa: Firebase Hosting (frontend/out)
├── firestore.rules            # regras sugeridas (colar no Console)
└── .firebaserc
```

A versão antiga com backend (Express + Prisma) e Docker foi movida para a pasta
`maquiagem-system-legado`, ao lado deste projeto, e continua no histórico do git.
