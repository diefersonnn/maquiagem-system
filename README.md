# Blush

App web (feito para o navegador do celular) para profissionais autônomas de beleza: agenda, clientes e caixa.
Cada profissional tem o próprio espaço, do tipo maquiagem ou estética.
Roda como **site estático** na Cloudflare (https://app.meubrush.com.br) e usa o Firestore e o Authentication
no **plano gratuito (Spark)** do Firebase.

## Funcionalidades

- **Hoje**: a agenda do dia primeiro, com a próxima cliente em destaque, WhatsApp e **Feito** a um toque.
  Avisa atendimentos de outros dias que ficaram sem desfecho e lembra do backup semanal.
- **Agenda**: faixa da semana com a carga de cada dia, lista do dia com horários livres (**Encaixar**)
  e o mês como mapa de calor (tocar num dia abre a lista). No computador, a semana é uma grade com os sete dias por horário:
  clicar num atendimento abre o detalhe, e num horário vazio, o agendamento já com dia e hora (`lib/domain/weekGrid.ts`).
- **Duração por serviço** (Ajustes › Serviços): cada atendimento ocupa a agenda do início até o fim da duração. Sem duração
  (e nos atendimentos antigos), vale o intervalo entre atendimentos. Horários livres, Encaixar e o aviso de conflito usam o fim real.
- **Horário de trabalho e bloqueios** (Ajustes › Horário de trabalho e botão **Bloquear horário** na Agenda): dias de atendimento,
  começo e fim de cada dia, almoço e bloqueios avulsos (dia todo ou uma faixa, com motivo). O app só sugere horários dentro
  do expediente e avisa antes de agendar fora dele, mas deixa agendar. Sem horário salvo, vale todo dia das 6h às 21h.
- **Novo agendamento** (botão **+**): busca de cliente com as recentes, cadastro rápido, um ou mais serviços (preço e duração somam),
  só horários livres, sinal já pago e forma de pagamento. Data passada já registra como **Feito** ou **Faltou**.
- **Fechar o dia**: Feito, Faltou e forma de pagamento de cada atendimento, com o total recebido do dia.
  Também lista os atendimentos de outros dias que ficaram como Agendado.
- **Clientes**: uma busca só (nome, @ ou telefone), **Chamar de volta** (sem visita há 60 dias ou mais)
  e **Aniversariantes**. **Etiquetas** ("noiva 2027", "indicação") filtram a lista e montam uma mensagem para o grupo,
  enviada uma pessoa por vez. **Importar contatos** (Ajustes) lê um .vcf do celular ou um .csv (Google Contatos, Outlook
  ou planilha com nome e telefone), mostra quem entra e deixa de fora quem já está cadastrado. Perfil com ações, visitas, ficha (pele, alergias, preferências, aniversário), anotações com data e histórico.
- **Caixa**: recebido no mês, a receber, saídas e saldo; entradas e saídas por dia, todas editáveis;
  **Compras** (antigo Estoque) e **Resumo** (antigos Relatórios) com exportação CSV para o contador.
  Compra com unidades entra no **Estoque** (compras do mesmo produto somam), com **Usei 1** e aviso na tela Hoje
  quando chega no número escolhido.
- **Ajustes**: serviços, formas de pagamento, horário de trabalho, intervalo entre atendimentos, mensagens prontas,
  Minha página, Google Agenda, importar contatos, perfil e senha, backup em arquivo e modo escuro.
- **Mensagens prontas**: lembrete, chamar de volta e aniversário pelo WhatsApp (link wa.me, sem custo de API).
  No Instagram e no Facebook a mensagem é copiada para colar na conversa.
- **Google Agenda** (Ajustes): conecta a conta Google e manda os atendimentos para a agenda dela ou para a compartilhada
  da clínica, num sentido só. Veja "Google Agenda".
- **Minha página**: um endereço público para cada profissional, com foto, serviços e contatos, para pôr no Instagram.
  Com **Mostrar horários livres**, a página lista os horários vagos dos próximos 14 dias (de hora em hora, no horário de trabalho), depois dos serviços:
  os 3 primeiros dias com horário ficam abertos, e o resto em **Ver mais dias**. Só liga depois de salvar o horário de trabalho;
  tocar num deles abre o WhatsApp com o dia e a hora. O app manda só dia e hora (`PUT /api/horarios`, tabela `free_times` no D1).
- **Cadastro**: qualquer pessoa cria a conta, confirma o e-mail e espera a aprovação do suporte.
- **Assinatura**: 14 dias grátis e, depois, Pix ou cartão pelo Asaas. O suporte também pode mudar a data.
  O app avisa antes de vencer e, passada a tolerância, a conta fica só para consulta, com o backup liberado.
- **Aviso de versão nova**: quem deixa o app aberto vê "Tem versão nova do app" ao voltar para ele (o app compara a própria versão,
  o commit do build, com `/versao.json`). Nunca recarrega sozinho.
- **Instalável na tela inicial** e abre sem internet (o Firestore guarda uma cópia no aparelho; gravações
  feitas sem internet sobem quando a conexão volta).

## Como rodar

Pré-requisito: Node.js 26 (a versão está em `.nvmrc`).

```bash
node preparar.mjs  # confere os programas, cria o .env.local e instala tudo
cd frontend
npm run dev        # http://localhost:3000
```

O `preparar.mjs` pede o texto do `frontend/.env.local`. São os campos de `frontend/.env.example` com as
credenciais do app Web do **projeto de testes**, `blush-testes` (Firebase Console › Configurações do projeto ›
Geral › Seus apps). Guarde esse texto no cofre de senhas para o próximo computador.

Entre com a conta fictícia do projeto de testes. Se aparecer no terminal o aviso **BANCO REAL**,
pare e troque o `.env.local`: o que for salvo ali muda os dados da cliente.

Outros comandos (dentro de `frontend/`):

| Comando | O que faz |
|---|---|
| `npm test` | testes das contas (receita, sinal, datas, horários livres, mensagens) |
| `npm run typecheck` | confere os tipos (TypeScript em modo strict) |
| `npm run lint` | confere o código |
| `npm run build` | gera o site estático em `frontend/out/` |

As regras do banco e a migração têm testes próprios, que rodam no emulador do Firebase, neste computador
e só com dados fictícios. Precisam do Java 25 (por exemplo, o Temurin) e, na primeira vez, de internet:

```bash
cd tools
npm ci
npm test
```

**Testes de tela**: abrem o app de verdade num navegador de 360 px, ligado ao emulador, com uma conta e um espaço
fictícios (`tools/exemplo.mjs`) e as regras de `firestore.rules`. Entram, agendam, fecham o dia e conferem a
acessibilidade (axe) e o console. Ficam em `tools/telas/`. Na primeira vez, baixe o navegador:

```bash
cd tools
npx playwright install chromium
npm run telas      # faz o build do app sozinho; o relatório de uma falha fica em tools/telas/resultados
```

O app só usa o emulador com `NEXT_PUBLIC_FIREBASE_EMULATOR=1` e um projeto `demo-`, e o build da Cloudflare para se essa variável existir.

O GitHub Actions roda tudo isso em cada PR (`.github/workflows/ci.yml`).
Falha conhecida numa dependência aparece de dois jeitos, sem ninguém abrir PR sozinho: o alerta do Dependabot (Security ›
Dependabot) e o `npm audit` do CI. A correção entra num PR comum, com o autor de sempre (`npm audit fix` ou `npm install pacote@versão`).

## Espaços

Cada profissional tem um espaço próprio, e uma conta nunca vê o espaço de outra.
A exceção é a conta de suporte (veja "Suporte").

| Caminho no Firestore | O que guarda |
|---|---|
| `users/{uid}` | `role` ("admin" ou "suporte"), `tenantId` (só para admin), `nome` e `email`: diz qual é o espaço da conta. `pagoAte` é o vencimento da assinatura; sem ele, o acesso não vence. `precoMensal` é o preço combinado, e `renovaSozinha` diz se o cartão está salvo no Asaas. `ultimoAcesso` é a hora, do servidor, em que a profissional abriu o app pela última vez |
| `signupRequests/{uid}` | pedido de cadastro: `nome`, `email`, `whatsapp`, `negocio`, `type`, `termos` (versão aceita), `status` ("pendente", "aprovado" ou "recusado"), `createdAt`, `reviewedBy` e `reviewedAt` |
| `tenants/{tenantId}` | `name`, `type` ("maquiagem" ou "estetica") e `createdAt` |
| `tenants/{tenantId}/<coleção>` | `clients`, `appointments`, `financials`, `inventory`, `services`, `paymentMethods` e `settings` |
| `tenants/{tenantId}/supportLog/{id}` | cada entrada do suporte: `uid`, `nome` e `at`. Só se cria, nunca muda nem se apaga |
| `tenants/{tenantId}/supportAccess/{uid}` | a última entrada do suporte: `at` (o acesso vale 8 horas a partir daí) e `logId` |

- O id do espaço é o UID da conta dona, para nunca existirem dois espaços da mesma conta.
- Ao entrar, o app lê `users/{uid}`. Sem espaço, mostra em que pé está o cadastro (veja "Cadastro e aprovação").
- Todo caminho do banco é montado em `src/lib/paths.ts`. Sem espaço aberto, ele dá erro em vez de usar a raiz.
- Pelo app, a profissional muda só o nome do espaço (Ajustes › Perfil e senha). O resto de `tenants/{tenantId}`
  e todo o `users` vêm da aprovação do cadastro ou do script de migração. A exceção é o `ultimoAcesso`, que a própria conta grava. O suporte, dentro do espaço, muda também o tipo.

### Tipo do espaço

O tipo muda só textos e sugestões: mensagens prontas, categorias de compra e os exemplos dentro dos campos.
As telas são as mesmas. Tudo fica em `src/lib/domain/tenantType.ts`; para criar um tipo novo, inclua o nome em
`TENANT_TYPES` (`tenant.ts` e `tools/migracao.mjs`) e preencha os textos.

### Cadastro e aprovação

1. **Criar conta** (link no login): nome, WhatsApp, nome do negócio, tipo, e-mail, senha de pelo menos 8 caracteres
   e o aceite dos termos de uso e da política de privacidade.
2. **Confirmar o e-mail**: o Firebase envia o link. Até lá, o que foi preenchido fica no aparelho, sem a senha.
   Em outro aparelho, o app pede esses dados de novo.
3. **Em análise**: com o e-mail confirmado, o app grava o pedido em `signupRequests/{uid}` e mostra o botão para avisar
   o suporte pelo WhatsApp. A pessoa não acessa mais nada, e não consegue mudar nem refazer o pedido.
4. **Aprovar ou recusar**: os pedidos aparecem na primeira tela do suporte. A aprovação cria o espaço vazio, grava
   `users/{uid}` e fecha o pedido de uma vez só: as regras recusam qualquer parte sozinha. Um recusado pode ser aprovado depois.
5. **Primeira abertura**: num espaço ainda vazio (sem clientes, serviços nem formas de pagamento), o app grava Pix, Dinheiro,
   Cartão de crédito e Cartão de débito (`domain/starter.ts`). Enquanto não houver serviço ativo, a tela Hoje mostra
   **Comece pelos seus serviços**, que leva a Ajustes › Serviços.

- O pedido guarda em `termos` a data da versão aceita (`TERMS_VERSION`, em `src/lib/domain/terms.ts`), e as regras recusam
  um pedido sem ela. Os textos ficam no site: sem a variável `NEXT_PUBLIC_SITE_URL`, o cadastro fica fechado. Quem já tinha
  conta antes disso não passou pelo aceite: envie os links e guarde a resposta.
- O app não envia e-mail de aprovação (exigiria um servidor). Depois de decidir, um botão abre o WhatsApp da pessoa com a mensagem pronta.
- **Aviso de cadastro novo**: com o pedido gravado, o app pede ao servidor de cobrança (`POST /cadastro`, em `cobranca/cadastro.mjs`)
  um e-mail para o dono, com nome, negócio, tipo, e-mail e o link da aprovação. O app não espera a resposta, e uma falha não muda nada
  no cadastro. O servidor lê o pedido com o login da própria pessoa e só avisa pedido pendente feito nos últimos 15 minutos, uma vez
  por conta. Veja "Na Cloudflare", em "Cobrança".
- `NEXT_PUBLIC_SUPPORT_WHATSAPP` é o número que recebe os avisos, com DDD e só números. Ele fica visível para quem
  abre o site. Sem ele, os botões não aparecem.
- Limites do plano grátis: 1.000 e-mails de confirmação e 150 de senha por dia, e 100 contas novas por hora em cada
  endereço de internet ([documentação](https://firebase.google.com/docs/auth/limits)).

**Para funcionar, no Firebase Console › Authentication › Configurações:**

- **Domínios autorizados**: inclua o endereço do site (`localhost` no projeto de testes). Sem isso, os e-mails
  vão sem o botão que volta para o app.
- **Ações do usuário**: ligue a criação de contas. Desligue a exclusão de contas, que vem ligada em projeto novo.

Com a criação desligada, a tela avisa que o cadastro está fechado. É assim que se fecha o cadastro a qualquer momento:
tire também a variável `CADASTRO_ABERTO` do `blush-site` e publique de novo, para os botões saírem da apresentação.
O nome que aparece nos e-mails é o ID do projeto. O campo de nome público só existe com o login do Google ativado
([documentação](https://firebase.google.com/docs/auth/faq-and-troubleshooting)).

### Suporte

A conta de suporte não tem espaço. Ao entrar, ela vê **Escolher espaço**, com busca por nome ou e-mail.

- Escolher um espaço grava a entrada no `supportLog` dele, e só então o app abre. São as regras do banco que
  exigem isso: sem o registro, o suporte vê só a lista (nome e tipo do espaço, nome e e-mail da profissional).
- Cada entrada vale por 8 horas (`SUPPORT_HOURS`, em `src/lib/domain/support.ts` e nas regras).
- Dentro do espaço, a faixa **Modo suporte** fica no topo, com **Trocar de espaço**. Sair apaga a cópia dos dados do aparelho.
- A profissional vê os 20 acessos mais recentes em **Ajustes › Acessos do suporte**.
- Na lista de espaços, cada linha mostra o **último acesso** da profissional ao app (`src/lib/domain/lastAccess.ts`).
  O app grava ao abrir, conferido no servidor, no máximo uma vez por hora. O suporte entrando no espaço não conta.
- O histórico cobre o uso do app. Quem tem acesso ao Firebase Console vê os dados sem deixar registro.

**Criar a conta de suporte**, à mão no Firebase Console (o app nunca promove ninguém a suporte):

1. Authentication › Usuários › Adicionar usuário, com um e-mail que não seja de uma profissional. Copie o UID.
2. Firestore Database › Dados › coleção `users` › Adicionar documento, com o UID como ID do documento
   e três campos do tipo string: `role` = `suporte`, `nome` (a profissional vê este nome no histórico) e `email`.

Para retirar o acesso, apague esse documento: a tela do suporte fecha na hora. Para trocar a senha,
use Authentication › Usuários › menu da conta › Redefinir senha.

#### Segundo fator (app autenticador)

A conta de suporte vê os dados de todos os espaços. Com o app autenticador (Google Authenticator, Microsoft Authenticator,
1Password...), entrar pede a senha **e** o código de 6 números do celular. Não usa SMS, então não tem custo.

O Firebase só oferece isso com o **Identity Platform**, que é grátis no plano Spark até 3.000 pessoas ativas por dia
([limites](https://firebase.google.com/docs/auth/limits)). A troca para o Identity Platform **não tem volta**.
Sua entrada no Firebase Console continua sendo pela sua conta Google e não muda.

**Ordem para ligar sem ficar trancado para fora.** Cada passo só depois de o anterior dar certo:

1. Console › Authentication › Configurações › **Fazer upgrade** para o Identity Platform, sem ativar o faturamento.
2. Ligue o TOTP no projeto: `node tools/segundo-fator.mjs --projeto blush-producao --chave <chave.json> --ligar`.
3. Confira que o e-mail da conta de suporte está confirmado (Authentication › Usuários). Sem isso, o app recusa.
4. No app, entre com a conta de suporte. Embaixo de **Escolher espaço**, toque em **Ligar o app autenticador**. Adicione a chave
   no celular e, se puder, num segundo aparelho.
5. Saia e entre de novo: o app pede o código. Entre num espaço para conferir.
6. Só então publique as regras que **exigem** o código para o suporte (PR "Regras: suporte só com app autenticador").
   Antes disso, o código protege o login no app, mas as regras ainda aceitam a conta sem ele.

**Voltar atrás:**

- Perdeu o celular: `node tools/segundo-fator.mjs --projeto blush-producao --chave <chave.json> --tirar --email <e-mail do suporte>`.
  A conta volta a entrar só com a senha. Com as regras do passo 6 publicadas, ela vê a tela, mas não abre espaço nenhum até ligar
  o app de novo.
- As regras: Firestore Database › Regras › histórico › a versão anterior › Restaurar.
- `--ver` mostra se o TOTP está ligado e quais contas têm app autenticador.

### Assinatura

O vencimento fica em `pagoAte`, no cadastro da conta (`users/{uid}`): o fim do último dia pago.
**Sem esse campo, o acesso não vence**, e é assim nas contas antigas. A aprovação de um cadastro já dá
14 dias de teste grátis (`TRIAL_DAYS`).

| Situação | O que acontece |
|---|---|
| Faltam 3 dias ou menos (`NOTICE_DAYS`) | aviso no alto das telas, e tudo funciona. Com o cartão salvo, não avisa |
| Venceu há até 5 dias (`GRACE_DAYS`) | aviso com a data limite, e tudo funciona |
| Depois disso | só consulta: vê tudo e baixa o backup, mas não grava |

- O suporte muda a data e o preço combinado na primeira tela, embaixo de cada espaço, sem precisar entrar nele. A mudança chega na hora
  ao aparelho da profissional. **Sem vencimento** tira o campo.
- Quem impede a gravação são as regras do banco, com a hora do servidor. O app repete a conta no `commit`
  (`src/lib/firestore.ts`) para avisar o motivo e não deixar uma gravação na fila que seria recusada depois.
- O suporte, dentro do espaço, continua gravando. Nada é apagado sozinho: veja "Apagar uma conta".
- As contas ficam em `src/lib/domain/subscription.ts`. A tolerância também está nas regras, e um teste confere as duas.
- Publique as regras novas **antes** do app novo. Com as regras antigas, o banco recusa a mudança da data.

### Cobrança (Asaas)

| Plano | Preço |
|---|---|
| Mensal | R$ 34,90 |
| Anual | R$ 358,80 (R$ 29,90 por mês) |

Os preços ficam em `PLANS`, no `subscription.ts`, e a apresentação mostra os mesmos. Quem tem `precoMensal` paga esse valor e só usa o mensal.
Se um preço baixar, quem já assina paga o novo a partir da próxima cobrança: todo dia, o servidor de cobrança baixa as
assinaturas ativas que estão acima do preço do plano (`cobranca/precos.mjs`) e manda ao dono a lista do que mudou. Preço
combinado não muda, e nenhum preço sobe sozinho.
O Asaas não cobra menos que R$ 10,00: o mínimo (`MIN_PRICE`) vale na tela do suporte, no servidor e nas regras.

A pasta `cobranca/` é um servidor pequeno na Cloudflare. O app não consegue fazer isso sozinho:
a chave do Asaas não pode ficar no site, e quem avisa que o pagamento caiu é o Asaas.

1. Em **Ajustes › Assinatura**, a pessoa escolhe o plano, o Pix ou o cartão, e informa o CPF ou o CNPJ. O servidor confere
   quem é, pega o preço no banco, cria a assinatura no Asaas e devolve a página de pagamento. O número do cartão só é
   digitado lá.
2. O Asaas avisa o pagamento em `/asaas`. O servidor pergunta ao Asaas se é verdade e aumenta o `pagoAte`.
3. A primeira cobrança vence no fim do acesso atual. Quem paga antes não perde dias.
4. Se uma cobrança é estornada, no todo ou em parte, ou contestada no cartão, o servidor confere no Asaas, deixa a conta
   só para consulta na hora e cancela a assinatura. Estorno pedido ou negado não muda nada. Veja "Devoluções".

- **Cartão:** depois do primeiro pagamento, o Asaas cobra sozinho. **Pix:** a pessoa paga cada cobrança, a não ser que a conta
  do Asaas tenha o Pix Automático, que ele oferece por conta própria.
- **Aviso repetido** não soma duas vezes: o novo vencimento sai da data da cobrança. **Aviso perdido** volta: o Asaas
  tenta 15 vezes, para a fila e guarda tudo por 14 dias. O servidor religa a fila uma vez por dia.
- **A fila de avisos é uma só**, para todas as contas. Por isso o servidor só responde erro quando vale a pena tentar de novo
  (Asaas ou Firestore fora do ar). O resto fica no registro do Worker, com o número da cobrança e o motivo.
- O servidor não tem chave de administrador do Firebase. Ele entra com uma conta própria, e as regras só deixam essa
  conta ler um cadastro, aumentar o vencimento ou deixar a conta só para consulta. Ela não vê clientes, agenda nem Caixa.
- **Erros do app** (`POST /erro`, em `cobranca/erros.mjs`): quando uma tela quebra, o app manda só o tipo do erro, a tela, a versão e o
  arquivo e a linha do código, no máximo 5 por aparelho por dia. Aparecem em Cloudflare › blush-cobranca › Logs, como "Erro no app".
  O servidor descarta o que vier fora desse formato, e só aceita pedidos do endereço do app.
- Cancelar mantém o acesso até o vencimento. Para devolver um pagamento, veja "Devoluções".
- Ao liberar uma conta de graça (**Sem vencimento**), cancele a assinatura dela no Asaas, se houver.

No app, a variável `NEXT_PUBLIC_BILLING_URL` diz o endereço do servidor. Sem ela, a tela de assinatura não aparece, e o
aviso de vencimento leva ao WhatsApp do suporte. Contas sem vencimento não veem a tela.

**Conta de cobrança no Firebase**, à mão, uma por projeto: crie o usuário em Authentication, com uma senha longa, e o documento
`users/{UID}` com um campo só, do tipo string: `role` = `cobranca`.

**No Asaas:** cadastre uma chave Pix (sem ela, a cobrança sai como boleto), crie a chave de API e o webhook para
`https://cobranca.meubrush.com.br/asaas`, com um token de 32 caracteres ou mais e estes eventos: `PAYMENT_CONFIRMED`, `PAYMENT_RECEIVED`,
`PAYMENT_REFUNDED`, `PAYMENT_PARTIALLY_REFUNDED`, `PAYMENT_CHARGEBACK_REQUESTED`, `PAYMENT_CREDIT_CARD_CAPTURE_REFUSED` e
`PAYMENT_OVERDUE` (os dois últimos avisam o cartão recusado).
Quem paga vê na fatura o nome, o CPF ou CNPJ e o e-mail da conta do Asaas.

**Na Cloudflare:** no projeto `blush-cobranca`, em Configurações › Variáveis e segredos:

| Nome | Tipo | Valor |
|---|---|---|
| `FIREBASE_PROJECT_ID` e `FIREBASE_API_KEY` | texto | as mesmas do app |
| `APP_ORIGIN` | texto | endereço do app, sem barra no fim |
| `ASAAS_KEY` | segredo | chave de API do Asaas |
| `ASAAS_WEBHOOK_TOKEN` | segredo | o token do webhook |
| `BILLING_EMAIL` e `BILLING_PASSWORD` | segredo | a conta de cobrança no Firebase |
| `AVISO_EMAIL` | segredo | quem recebe os avisos ao dono: cadastro novo, cancelamento, cartão recusado, devolução, aviso do Asaas não processado e o lembrete diário do Pix. Sem ele, nada sai |

Para o aviso de cadastro sair, a Cloudflare também precisa de: **Email Service › Envio** com o domínio `meubrush.com.br` (ela cria
registros só em `cf-bounce`, sem mexer no e-mail que o domínio já recebe) e o endereço do `AVISO_EMAIL` verificado em
**Email Routing › Endereços de destino**. No plano grátis, a Cloudflare só entrega para endereços verificados. O remetente é
`avisos@meubrush.com.br`, fixo no `wrangler.jsonc` e no `cadastro.mjs`.

O servidor se recusa a funcionar com a chave de produção do Asaas e o banco de testes, ou o contrário.
Testes: `npm test` em `cobranca/` (sem banco) e em `tools/` (o caminho inteiro, no emulador).

### Devoluções

As regras estão nos termos de uso (`site/textos/termos.html`). Os pedidos chegam pelo e-mail de contato.

1. Confira se o pedido veio do e-mail da conta.
2. Calcule o valor:
   - até 7 dias depois do primeiro pagamento da assinatura: tudo;
   - mensal, depois disso: nada, e o acesso continua até o vencimento;
   - anual, depois disso: o valor pago menos os meses usados, pelo preço do mensal na data da contratação. Mês começado conta
     inteiro. Com 4 meses: 358,80 - 4 x 34,90 = R$ 219,20. A partir do 11º mês, não sobra nada.
3. No Asaas, abra a cobrança e use **Estornar**, com esse valor. O Asaas não devolve as taxas dele: para devolver tudo,
   a conta precisa ter saldo para cobrir a diferença.
4. Pronto. Quando o estorno termina, a conta fica só para consulta e a assinatura é cancelada, sozinhas. Confira na
   primeira tela do suporte.

- Vale para qualquer cobrança da pessoa, e para qualquer valor. Se a devolução foi por outro motivo (um pagamento em dobro,
  por exemplo) e a pessoa continua, ponha a data de volta na tela do suporte, e peça para ela assinar de novo.
- Quem assina e paga de novo depois volta a gravar normalmente. No mesmo dia do estorno, vale o aviso que chegar por último.
- **Contestação no cartão** faz o mesmo. Se você vencer a disputa, o acesso não volta sozinho. Os termos prometem liberar os
  dias pagos que a pessoa ficou sem usar: ponha a data na tela do suporte.
- Conta **Sem vencimento** não muda, e a assinatura dela no Asaas também não.

### Apagar uma conta

A política de privacidade promete apagar em até 15 dias quando a pessoa pede, e 12 meses depois do vencimento de quem
não renovou, com aviso 30 dias antes. Nada disso é automático: uma vez por mês, veja na primeira tela do suporte quem venceu
há 11 meses, e avise pelo WhatsApp ou pelo e-mail. Depois de um estorno ou de uma contestação, a data que aparece é 5 dias
antes do dia certo: conte os 12 meses a partir do estorno. Cadastros recusados também são apagados em até 12 meses (passos 5 e 6).

**Não dá para desfazer.** Confira se o pedido veio do e-mail da conta, ofereça o backup e anote o UID e o `tenantId` dela em
`users`. Se ela conectou o Google Agenda, peça que toque **Desconectar** em Ajustes › Google Agenda antes: isso devolve o
acesso ao Google, o que só a própria conta consegue fazer. Depois, no projeto Firebase certo:

1. No Asaas, remova a assinatura. As cobranças pagas ficam, porque a lei exige.
2. Firestore › `users/{UID}`: exclua o documento. O acesso da conta fecha na hora.
3. Firestore › `tenants/{tenantId}`: use **Excluir documento** no menu do documento, que apaga junto as coleções de dentro
   (clientes, agenda, caixa e ajustes). Confira se não sobrou nenhuma.
4. Na Cloudflare, banco `blush-paginas` › Console, com o `tenantId` no lugar de `ID_DO_ESPACO`. Apaga a página, os horários
   livres e a ligação com o Google Agenda (o e-mail da conta Google e a autorização guardada):

   ```sql
   DELETE FROM pages WHERE space = 'ID_DO_ESPACO';
   DELETE FROM free_times WHERE space = 'ID_DO_ESPACO';
   DELETE FROM google_links WHERE space = 'ID_DO_ESPACO';
   DELETE FROM google_pending WHERE space = 'ID_DO_ESPACO';
   ```

5. Firestore › `signupRequests/{UID}`: exclua o documento, se existir.
6. Authentication › Usuários: exclua a conta.
7. Apague os backups dessa conta que estiverem nos seus aparelhos, e responda à pessoa que terminou. Se ela usava o Google
   Agenda e não desconectou, diga na resposta que o Blush já não guarda nada do Google, mas que ela pode tirar o Blush da
   lista de apps em https://myaccount.google.com/connections. Os eventos que o Blush criou ficam na agenda dela, que é dela.

### Páginas públicas

Cada profissional pode ter uma página com foto, apresentação, contatos e serviços, em `<nome>.<domínio>`. Os pedidos de
horário chegam pelo WhatsApp ou pelo Instagram dela: a página não agenda sozinha.

A pasta `pagina/` é outro servidor pequeno na Cloudflare, sem nenhuma chave, com um banco próprio (D1). Assim as visitas
não gastam a cota de leituras do Firebase, e o que é público fica separado dos dados de clientes.

- A pessoa monta a página em **Ajustes › Minha página**, vê a prévia e publica. Sem a variável `NEXT_PUBLIC_PAGES_URL`
  (o endereço do servidor), essa tela não aparece.
- Para publicar, o app manda o login da pessoa. O servidor lê o cadastro dela no Firestore com esse mesmo login e só mexe
  na página do espaço dela. O suporte só mexe no espaço em que entrou, pela mesma regra das 8 horas.
- Os serviços da página são uma cópia: mudar um preço em Ajustes só aparece lá depois de publicar de novo.
- Dois espaços não podem ter o mesmo endereço, e os nomes do sistema são reservados (`RESERVED_SLUGS`).
- **Tirar do ar** guarda a página e o endereço. Com o acesso vencido, a página continua no ar, mas não muda.
- A página não tem JavaScript. O que a pessoa escreve vira texto (`escapeHtml`), e o navegador recusa qualquer código.
- O que pode ser publicado está em `domain/publicPage.ts`, e o visual, em `domain/publicPageHtml.ts`.
- **Busca**: cada página leva os dados que o Google lê (JSON-LD, com a cidade e os serviços) e entra no mapa
  `pagina.<domínio>/sitemap.xml`, que o robots.txt do site aponta. Quem desliga **Aparecer no Google** ganha `noindex`
  e sai do mapa, mas a página continua abrindo pelo link. Sem foto, a prévia do link usa `pagina/public/compartilhar.png`.

**Na Cloudflare:** projeto `blush-pagina`. Antes da primeira publicação, inclua a permissão **Conta › D1 › Editar** no token que a Cloudflare usa para publicar (Meu perfil › Tokens de API):
ele não vem com ela. A primeira publicação cria o banco `blush-paginas`, e o servidor cria a tabela. Em Configurações › Variáveis e segredos,
todas do tipo texto:

| Nome | Valor |
|---|---|
| `FIREBASE_PROJECT_ID` | o mesmo do app |
| `APP_ORIGIN` | endereço do app, sem barra no fim |
| `PAGES_DOMAIN` | `meubrush.com.br`. Sem ela, a página fica em `<endereço do servidor>/<nome>` |

**Apagar de vez** só a página, quando a pessoa pedir: no painel do D1, `DELETE FROM pages WHERE slug = 'nome';`.
Antes do lançamento, apague as páginas de teste com `DELETE FROM pages;`.

### Google Agenda

O mesmo servidor (`pagina/google.mjs`) põe os atendimentos no Google Agenda, num sentido só: ela marca no Blush e o evento
entra na agenda do Google que escolher, a dela ou a compartilhada da clínica. O Blush nunca lê os eventos do Google.

- Ela conecta em Ajustes com a conta Google, numa janela por cima do app (no iPhone com o Blush na tela inicial, essa janela
  não tem o login do app). O Google volta ao servidor, que guarda o acesso como pendente e mostra "volte ao Blush". O app,
  que guardou a ligação ao abrir o Google, confirma com o login dela; só o espaço que pediu a conexão consegue confirmar.
- O acesso do Google (refresh token) fica cifrado no D1 (AES-GCM). Desconectar devolve o acesso ao Google e apaga o guardado.
- No evento vão o horário, a duração e o título: "Cliente · Serviço" ou só o serviço, como ela escolher. Telefone, valores
  e anotações nunca vão. O id do evento sai do id do atendimento, então mandar de novo atualiza em vez de duplicar.
- Até 20 atendimentos por pedido (limite de chamadas do plano grátis da Cloudflare).
- Sem as três variáveis abaixo, o servidor responde `disponivel: false` e o app esconde a opção.

| Nome | Valor |
|---|---|
| `GOOGLE_CLIENT_ID` | do cliente OAuth "Aplicativo da Web" no Google Cloud |
| `GOOGLE_CLIENT_SECRET` | do mesmo cliente (tipo segredo) |
| `GOOGLE_TOKEN_KEY` | 32 bytes aleatórios em base64 (tipo segredo): `openssl rand -base64 32`. Trocar desconecta todas |

**No Google Cloud** (o projeto do Firebase): ative a Google Calendar API; na tela de consentimento OAuth, publique o app
("Em produção") com os escopos `calendar.events` e `calendar.calendarlist.readonly`; no cliente OAuth, o endereço de
retorno é `https://pagina.<domínio>/api/google/volta`. Esses escopos pedem a verificação do Google. Até ela sair, a tela do
Google avisa que o app não foi verificado e aceita até 100 contas.

### Nome da plataforma

Fica numa constante só, em `src/lib/brand.ts`. Login, aba do navegador e app instalado seguem dela.
Os ícones de `public/icons` são imagens com a letra "B": ao trocar o nome, refaça-os.
Dentro do app, o que aparece é o nome do espaço.

## Ambientes

São projetos Firebase separados, todos no plano grátis (Spark):

| Onde | Projeto Firebase | Dados |
|---|---|---|
| Computador (`npm run dev`) | `blush-testes` | fictícios |
| CI do GitHub (testes de cada PR) | `demo-blush` (emulador) | fictícios |
| Hospedagem, Production (`main`) | `blush-producao` | reais |
| Nenhum: cópia de antes dos espaços | `amaquiagem-system` | reais, parados no dia da troca |

**Trava de ambiente** (`frontend/env-check.mjs`, com testes): o build para se faltar alguma variável,
se o Preview apontar para um banco com dados reais ou se a Production apontar para outro banco.
Na Cloudflare, só a `main` conta como Production, e os builds de outras branches ficam desligados.

Nunca copie dados reais para o projeto de testes. Ele foi criado assim, caso precise refazer:

1. Crie o projeto no Firebase Console, no plano Spark e sem Google Analytics.
2. Firestore: banco `(default)`, modo de produção, região `southamerica-east1`.
3. Authentication: ative só E-mail/senha e crie uma conta fictícia. Para testar o cadastro, veja "Cadastro e aprovação".
4. Publique as regras de `firestore.rules` (cole o texto como está).
5. Registre um app Web e copie os seis valores para o `.env.local`. Se quiser, preencha também `NEXT_PUBLIC_SUPPORT_WHATSAPP`, `NEXT_PUBLIC_BILLING_URL`, `NEXT_PUBLIC_PAGES_URL` e `NEXT_PUBLIC_SITE_URL`.
6. Crie o espaço da conta fictícia com o script de migração e a opção `--exemplo` (veja "Migração").

No `.firebaserc`, o padrão é o `blush-testes`. O `blush-producao` tem o apelido `producao`: os comandos
`firebase` só chegam nele com `--project producao`.

## Trabalhar em dois computadores

O que precisa ser igual está no repositório: versão do Node (`.nvmrc`), quebra de linha LF
(`.gitattributes`), formatação (`.editorconfig`) e extensões do VS Code (`.vscode/extensions.json`,
que o editor oferece para instalar).

O que é segredo não vai para o Git. Guarde num cofre de senhas (por exemplo, o Bitwarden, que tem plano grátis):
o texto do `frontend/.env.local` e as senhas das contas de teste e de suporte. Chave de conta de serviço não se
guarda: gere uma quando precisar e apague depois.

- **Em cada computador, uma vez:** instale o Git, o Node 26 e o Java 25 (para os testes das regras), clone o repositório
  e rode `node preparar.mjs`. Ele mostra o que faltar.
- **Ao começar:** `git pull` e `node preparar.mjs`, que só reinstala se as dependências mudaram.
- **Ao terminar:** faça commit e push da branch, para continuar no outro computador.

## Regras do projeto

Este repositório é **público**. Nunca coloque nele chaves, senhas, `.env`, backups, UIDs, e-mails ou telefones
de pessoas reais, nem o número do suporte.

**Bancos**

| Projeto Firebase | O que pode |
|---|---|
| `blush-testes` | usar no desenvolvimento |
| `blush-producao` | nada é gravado, alterado ou apagado sem autorização explícita para aquela ação |
| `amaquiagem-system` | nunca alterar nem apagar |

- O `frontend/.env.local` aponta sempre para o `blush-testes`. Testes que gravam rodam no emulador, com o projeto `demo-blush`.
- Chaves de conta de serviço ficam fora do repositório, nunca são mostradas e são apagadas depois do uso.

**Como trabalhar**

- Uma mudança por vez, cada uma na própria branch e no próprio PR. Antes de algo maior, combine o plano
  (arquivos, modelo de dados, regras).
- O merge na `main`, a publicação das regras do Firestore e as mudanças na Cloudflare ficam com o
  responsável pelo projeto.
- Passos manuais no Firebase, na Cloudflare ou no GitHub vão num bloco único, pronto para copiar,
  com as autorizações necessárias. Quando precisar de senha ou e-mail, o bloco manda parar e pedir.
- Os commits têm um único autor, o mesmo dos anteriores (`git log`), sem linhas de coautoria. A checagem "Autoria"
  confere isso em cada PR. Branches com nomes em português, sem prefixo de ferramenta.
- Antes de cada PR, rode no `frontend`: `npm run typecheck && npm run lint && npm test && npm run build`.
  Mexeu no `site/`, na `cobranca/`, na `pagina/` ou nas regras? Rode também o `npm test` da pasta (as regras, em `tools/`).
  No PowerShell do Windows, rode um comando por vez: o `&&` só existe no PowerShell 7.

**Código**

- Plano grátis do Firebase: sem Cloud Functions. A lógica fica no app e nas regras, com dois servidores pequenos
  na Cloudflare: cobrança (`cobranca/`) e páginas públicas (`pagina/`). A chave do Asaas fica só no de cobrança.
  Dados de clientes nunca vão para o de páginas.
- A cota de leituras é do projeto inteiro: leia por período ou por cliente, nunca a coleção toda.
- Todo caminho do banco sai de `frontend/src/lib/paths.ts`. Contas e decisões são funções puras em
  `frontend/src/lib/domain`, com testes.
- Código simples, sem dependência nova sem necessidade. O app é usado no celular: confira em 360 px de largura.
- Textos em português, neutros quanto ao gênero de quem usa e das clientes. Use hífen (-), nunca travessão.
- Mudou o que o app guarda, quem recebe dados, um prazo ou a devolução? Atualize junto os termos e a privacidade, em `site/textos`.
- O nome da plataforma fica só em `frontend/src/lib/brand.ts`.

## Branches

- Cada mudança tem a própria branch, criada a partir da `main`, e o próprio PR para a `main`.
- O merge na `main` publica o site: teste antes no computador, com o `blush-testes`.
- Depois do merge, apague a branch.

## Publicar

Cada merge na `main` publica os quatro projetos na Cloudflare, em `meubrush.com.br` (a grafia é assim mesmo: com "brush").

| Endereço | Projeto | Pasta | O que é |
|---|---|---|---|
| `meubrush.com.br` | `blush-site` | `site` | apresentação, termos e privacidade |
| `app.meubrush.com.br` | `blush-app` | `frontend` | o app |
| `cobranca.meubrush.com.br` | `blush-cobranca` | `cobranca` | servidor de cobrança |
| `<nome>.meubrush.com.br` | `blush-pagina` | `pagina` | páginas das profissionais. O app fala com ele em `pagina.meubrush.com.br` |

- O endereço de cada projeto está no `wrangler.jsonc` da pasta dele (`routes`), e a publicação liga os dois. Não crie rotas no
  painel: a publicação seguinte as troca pelas do arquivo. A rota mais específica vence, por isso `app` não cai no `*`.
- No DNS ficam dois registros `AAAA`, com o proxy ligado e o valor `100::`: `@` e `*`. Esse valor não leva a lugar nenhum:
  quem responde é sempre um dos projetos. O certificado grátis cobre um nível só: `ana.<domínio>`, e não `www.ana.<domínio>`.
- Se o build falhar, a versão anterior continua no ar. Para voltar uma versão: projeto › Deployments › versão anterior › Rollback.
- O workflow **Monitor** (`.github/workflows/monitor.yml`) abre o app, o site e a rota de saúde dos servidores a cada 15 minutos,
  e, depois de cada merge no app, espera o commit novo aparecer em `app.meubrush.com.br/versao.json`. Se falhar, o GitHub manda
  e-mail. Nada é gravado no repositório.
- Nunca publique do computador com `wrangler deploy`: o build daqui aponta para o banco de testes.

Tudo no plano grátis: arquivos estáticos não têm limite de acessos
([documentação](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)), e o banco e as contas ficam no Firebase.

**Configuração dos projetos** (Workers e Pages › criar a partir do repositório do GitHub): branch de produção `main`, builds de outras
branches desligados, diretório raiz igual à pasta e publicação com `npx wrangler deploy`. O comando de build é `npm run build` no
`blush-app` e no `blush-site`, e vazio nos outros dois. O `wrangler` tem versão fixa no `package.json` de cada pasta: o `npx` usa a que veio
instalada, e não a mais nova do dia. Para atualizar, troque a versão nas quatro pastas no mesmo PR. As variáveis de cada servidor estão em "Cobrança (Asaas)" e "Páginas públicas",
e as do site, em "Página de apresentação". As do app são de build:

| Nome | Valor |
|---|---|
| as seis `NEXT_PUBLIC_FIREBASE_*` | as do `blush-producao` |
| `NEXT_PUBLIC_SUPPORT_WHATSAPP` | o WhatsApp do suporte, com DDD, só números |
| `NEXT_PUBLIC_SITE_URL` | `https://meubrush.com.br`. Sem ela, o cadastro fica fechado |
| `NEXT_PUBLIC_PAGES_URL` | `https://pagina.meubrush.com.br` |
| `NEXT_PUBLIC_BILLING_URL` | `https://cobranca.meubrush.com.br` |
| `NODE_VERSION` | `26` |

### Página de apresentação

A pasta `site/` tem a página que apresenta o app, os termos de uso (`/termos`) e a política de privacidade (`/privacidade`).
É separada do app: só HTML, sem biblioteca e sem Firebase.

- `site/config.mjs`: usuário do Instagram, endereço do app e endereço da página. O build para se faltar algum.
- `site/index.html`: textos e visual da apresentação. O nome da plataforma vem do `brand.ts`.
- `site/textos`: os termos e a política. O visual dos dois é o `site/documento.html`.
- `site/public/telas`: telas do app com dados fictícios. Nunca use telas do site no ar.
- `site/public/compartilhar.png`: a imagem que aparece quando alguém envia o link. Refaça se mudar o topo da página.

```bash
cd site
npm run previa   # gera site/out mesmo com o config.mjs incompleto, para ver no computador
npm test
```

Na Cloudflare, as variáveis de build são estas:

| Nome | Valor |
|---|---|
| `NODE_VERSION` | `26` |
| `CADASTRO_ABERTO` | `sim` mostra os botões de teste grátis. Sem ela, os botões levam ao direct |
| `RESPONSAVEL_NOME` | nome completo ou razão social de quem oferece o app |
| `RESPONSAVEL_EMAIL` | e-mail de contato e de assuntos de privacidade |

As duas `RESPONSAVEL_*` aparecem no site. Ficam só lá, e não neste repositório, que é público. Sem elas, o
`npm run build` para. O site não mostra documento nem endereço.

**Termos e privacidade:** os textos descrevem o que o app faz de verdade. Atualize-os junto quando mudar o que o app guarda,
as empresas que recebem dados, os prazos, o cancelamento ou a devolução, e troque a data em `frontend/src/lib/domain/terms.ts`.
Mudança que afete direitos ou preço precisa de aviso a quem já usa, com 30 dias de antecedência.

O `firebase.json` ainda tem um bloco para o Firebase Hosting, que não é usado hoje: o app, o site e os servidores
são publicados na Cloudflare.

## Incidentes

O que fazer quando o app sai do ar, a cota do banco acaba, o Asaas para, dados somem, uma chave vaza ou há vazamento
de dados pessoais (prazos da ANPD e modelo de registro): veja [INCIDENTES.md](INCIDENTES.md).

## Segurança: cabeçalhos e política de conteúdo

- Cada página do app leva uma política de segurança de conteúdo (CSP) numa `<meta>`, gravada pelo `frontend/csp.mjs` logo
  depois do `next build`. Ela só aceita os scripts do próprio site e os que o Next escreve na página (pelo hash de cada um),
  e só deixa o app falar com o Firebase e com os dois servidores (`NEXT_PUBLIC_BILLING_URL` e `NEXT_PUBLIC_PAGES_URL`).
  As contas ficam em `src/lib/domain/csp.ts`. Endereço novo para o app buscar dados? Inclua lá, ou o navegador recusa.
- Os outros cabeçalhos ficam em `frontend/public/_headers` (Cloudflare) e no `firebase.json`: nosniff, Referrer-Policy,
  X-Frame-Options, Permissions-Policy (sem câmera, microfone e localização), HSTS e Cross-Origin-Opener-Policy.

## Segurança: três configurações feitas à mão no Console

Nada disso é publicado junto com o site, para nenhuma regra do banco mudar sem você ver.

1. **Regras do Firestore**: cole o texto inteiro de `firestore.rules` em Firestore Database › Regras › Publicar,
   sem trocar nada. Cada conta só acessa o próprio espaço, e só lê com a assinatura vencida. O suporte só entra com registro,
   quem se cadastra só envia o próprio pedido, e a raiz do banco fica fechada.
   **Não publique este arquivo no `amaquiagem-system`:** os dados dele estão na raiz, e o site no ar pararia.
   Para ele existe o `firestore-antigo.rules`, usado só no dia da troca.
2. **Criação de contas**: em Authentication › Configurações › Ações do usuário. Fica desligada no `amaquiagem-system`,
   sempre. No `blush-producao`, só é ligada depois que o site novo estiver no ar e conferido. A exclusão de contas
   fica desligada em todos os projetos.
3. **App Check** (prova de que o pedido veio do app, com o Fraud Defense do Google, o antigo reCAPTCHA Enterprise, invisível).
   O reCAPTCHA v3 clássico não é mais aceito pelo Firebase. Passo a passo:
   1. No Google Cloud do `blush-producao`, em Security › Fraud Defense (reCAPTCHA), crie uma chave do tipo **Site/Web**, **por pontuação**
      (sem desafio de caixa), só com o domínio do app. Não há chave secreta: o Firebase usa a própria chave do site.
   2. Em Firebase › App Check › Apps, registre o app da Web com o provedor **reCAPTCHA Enterprise** e essa chave. Validade do token: **1 dia**.
   3. Na Cloudflare (build do `blush-app`), crie a variável `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` com a chave e publique de novo.
      Sem ela, o app funciona como antes, sem App Check.
   4. Em App Check › APIs, tudo fica **só monitorando**. **Cloud Firestore: nunca Aplicar**: os servidores da Cloudflare (cobrança e páginas)
      leem o Firestore com o login da pessoa e não têm como mandar a prova; aplicar ali derruba a assinatura e a Minha página.
      **Authentication**: só aplicar depois de semanas de métricas e com folga na cota grátis (10.000 avaliações por mês, somando
      todos os sites da conta). Passou da cota, o Google recusa novas avaliações até o mês virar: com o Authentication aplicado,
      ninguém entraria.

## Migração

O script `tools/migrar.mjs` copia um arquivo de **Baixar backup** para o espaço de uma conta, com os mesmos ids.
Ele nunca se conecta ao banco de onde o backup saiu, e no destino só cria: não altera nem apaga nada.

Dentro de `tools/`, depois do `npm ci`:

```bash
# Só confere o arquivo: quantidades, totais do Caixa e vínculos quebrados
node migrar.mjs --backup "C:\caminho\backup.json"

# Ensaio: a migração inteira num banco temporário deste computador (pede o Java 25)
node migrar.mjs --ensaio --backup "C:\caminho\backup.json"

# Confere também o destino, sem gravar
node migrar.mjs --backup "C:\caminho\backup.json" --projeto ID_DO_PROJETO --chave "C:\caminho\chave.json" --email conta@exemplo.com

# Grava de verdade: o mesmo comando, com o nome da pessoa, o nome do espaço e --gravar
node migrar.mjs --backup "C:\caminho\backup.json" --projeto ID_DO_PROJETO --chave "C:\caminho\chave.json" --email conta@exemplo.com --nome "Nome da pessoa" --espaco "Nome do negócio" --gravar
```

- Com `--exemplo` no lugar de `--backup`, ele usa dados fictícios. É assim que se enche o `blush-testes`.
- `--tipo estetica` cria o espaço com o tipo estética. Sem a opção, o tipo é maquiagem.
- A **chave** vem de Configurações do projeto › Contas de serviço › Gerar nova chave privada. Ela dá acesso total
  ao banco: guarde fora da pasta do projeto, nunca envie a ninguém e apague quando terminar
  (no computador e no Google Cloud Console › Contas de serviço › Chaves).
- A conta precisa existir antes, em Authentication › Usuários.
- Depois de gravar, ele relê e compara cada registro. Só se tudo bater a conta ganha acesso ao espaço.
- Se a conta ainda não tem nome, ele grava o de `--nome`, que aparece na saudação da tela Hoje.
- Se a internet cair no meio, rode o mesmo comando: ele cria só o que falta. Com a conta já liberada, não grava mais nada.
- Ele recusa o `amaquiagem-system` como destino, dados reais no `blush-testes` e dados fictícios em outro projeto.

## Dia da troca de banco

Foi feita em 15/12/2026. Os passos ficam aqui para consulta. O banco antigo
(`amaquiagem-system`) está só para leitura e fica como cópia de segurança.

**Dias antes**

1. Crie o projeto de produção, o `blush-producao`, como o de testes (passos 1 a 5 em "Ambientes"). O id do projeto
   é permanente e aparece nos e-mails de senha.
2. Crie nele a conta da profissional, com o mesmo e-mail e uma senha provisória que ninguém vai usar.
3. Crie nele a conta de suporte (veja "Suporte").
4. Autorize nele o domínio do site, e deixe desligadas a criação e a exclusão de contas (veja "Cadastro e aprovação").
5. Faça um ensaio com um backup atual: `node migrar.mjs --ensaio --backup ...`.

**No dia**, com a profissional avisada para não usar o app

1. Ela abre o app com internet e espera um minuto: o que foi salvo sem conexão sobe para o banco.
2. No `amaquiagem-system`, publique `firestore-antigo.rules` com o UID dela. O banco antigo fica só para leitura.
3. Ela (ou você, na conta dela) baixa o backup em Ajustes › Backup.
4. Gere a chave do `blush-producao` e rode o script: primeiro sem `--gravar`, depois com `--gravar`.
5. Na hospedagem da época, troque as seis variáveis de **Production** pelas do `blush-producao`, crie a `NEXT_PUBLIC_SUPPORT_WHATSAPP`
   e faça o merge da `plataforma` na `main`.
6. Ela abre o site novo e usa **Esqueci minha senha** para escolher a senha. O e-mail pode cair no spam.
7. Confira as quantidades e os totais do Caixa com os que o script mostrou.
8. Apague a chave, no computador e no Google Cloud Console.
9. Só depois de tudo conferido, ligue a criação de contas no `blush-producao`.

As regras novas entram antes do site porque o banco novo precisa nascer fechado.

## Backup

Em **Ajustes › Backup**, o botão **Baixar backup** lê todas as coleções do espaço e baixa um arquivo `.json`
(só leitura: nada é alterado). O app lembra na tela Hoje quando passa uma semana sem backup.
A exportação automática do Firestore exige o plano Blaze, por isso o backup é manual.

### Backup do banco inteiro (no seu computador)

O botão do app copia só um espaço, e só se a profissional lembrar. O `tools/fazer-backup.mjs` copia o banco inteiro:
contas, pedidos de cadastro, cada espaço e o histórico de entradas do suporte. Ele **só lê**: nada é gravado no banco.
Cada espaço sai no mesmo formato do botão do app, então o `migrar.mjs` sabe restaurar.

**Uma vez:** crie uma chave que só lê. Google Cloud Console › projeto `blush-producao` › IAM › Contas de serviço ›
Criar conta de serviço, nome `backup-leitura`, papel **Leitor do Cloud Datastore** (`roles/datastore.viewer`). Na conta
criada, Chaves › Adicionar chave › JSON. Guarde o arquivo fora do repositório (por exemplo, `C:\Users\<você>\chaves\backup-leitura.json`).
Com esse papel, a chave não consegue gravar nem apagar nada.

**Rodar:**

```
cd tools
node fazer-backup.mjs --projeto blush-producao --chave C:\Users\<você>\chaves\backup-leitura.json --pasta D:\Backups\Blush
```

Ele recusa uma pasta dentro do repositório (que é público). Antes de ler, conta os documentos e mostra quantas leituras vai
gastar da cota grátis de 50 mil por dia; passando de 30 mil, para sem ler nada. Hoje são algumas centenas ou poucos milhares.

**Toda semana, sozinho:** no Prompt de Comando, uma vez (domingo às 21h; o computador precisa estar ligado):

```
schtasks /Create /SC WEEKLY /D SUN /ST 21:00 /TN "Backup Blush" /TR "cmd /c cd /d D:\Projetos\maquiagem-system\tools && node fazer-backup.mjs --projeto blush-producao --chave C:\Users\<você>\chaves\backup-leitura.json --pasta D:\Backups\Blush >> D:\Backups\Blush\registro.txt 2>&1"
```

Guarde de vez em quando uma cópia da pasta em outro lugar (pendrive ou Google Drive). Os arquivos têm dados pessoais: não compartilhe.

### Restaurar um espaço que já está em uso

Se a profissional apagou clientes ou lançamentos por engano, o `migrar.mjs --restaurar` recria **só o que falta** no espaço,
a partir do backup dela (botão do app) ou do arquivo do espaço no backup do banco inteiro. Nunca muda nem apaga o que está lá:
o que mudou depois do backup fica como está. Precisa de uma chave que grava (a da migração), apagada no fim.

```
cd tools
node migrar.mjs --restaurar --backup <arquivo.json> --projeto blush-producao --chave <chave.json> --email <e-mail da conta>
```

Sem `--gravar`, só mostra o que seria recriado. Confira e rode de novo com `--gravar`.

## Como o app economiza leituras (cota grátis: 50 mil por dia)

- Nome e tipo do espaço, clientes, serviços, formas de pagamento e ajustes são lidos uma vez por sessão e reaproveitados em todas as telas.
- As regras conferem o espaço da conta em `users/{uid}`: cerca de 1 leitura a mais por consulta ou gravação (2 para o suporte).
  O vencimento da assinatura vem nesse mesmo documento, sem leitura extra.
- A primeira tela do suporte lê 2 documentos por espaço e os cadastros pendentes (até 50) cada vez que abre.
  O último acesso vem num desses documentos, sem leitura extra. Gravar o último acesso custa no máximo 1 gravação por hora por profissional.
- Atendimentos e lançamentos são lidos por período (dia, semana, mês) ou por cliente, nunca a coleção inteira.
- As telas usam leituras ao vivo (`onSnapshot`) com o cache do aparelho: voltar para uma tela não relê tudo,
  e não há atualização automática a cada minuto.
- Nenhuma consulta precisa de índice composto: só faixa de data com ordenação na mesma data,
  ou igualdade em um campo (cliente, status), com a ordenação feita no aparelho.

## Estrutura

```
maquiagem-system/
├── .github/workflows/         # ci.yml (testes em cada PR) e autoria.yml (um único autor)
├── frontend/                  # o app: Next.js 16 (export estático) + TypeScript + Tailwind
│   ├── env-check.mjs          # trava de ambiente (banco de testes x banco real)
│   ├── csp.mjs                # grava a política de conteúdo depois do build
│   ├── public/                # ícones, service worker e _headers
│   └── src/
│       ├── app/(auth)/        # login e cadastro
│       ├── app/(admin)/       # Hoje, Agenda, Fechar o dia, Clientes, Caixa, Estoque, Resumo, Ajustes
│       ├── components/        # folhas, agenda, clientes, caixa, ajustes, cadastro
│       └── lib/               # Firestore, login, suporte, cobrança, páginas, Google Agenda
│           ├── domain/        # regras puras com testes
│           ├── paths.ts       # único lugar que monta os caminhos do espaço
│           └── brand.ts       # nome da plataforma
├── cobranca/                  # servidor de cobrança (Worker): Asaas, aviso de cadastro e erros do app
├── pagina/                    # servidor das páginas públicas e do Google Agenda (Worker + D1)
├── site/                      # apresentação, termos e privacidade (meubrush.com.br)
├── tools/                     # migração, testes das regras e dos servidores no emulador, testes de tela
│   ├── migrar.mjs             # o comando de migração e restauração
│   ├── fazer-backup.mjs       # backup do banco inteiro
│   └── segundo-fator.mjs      # liga o TOTP no projeto e tira o app autenticador de uma conta
├── preparar.mjs               # prepara um computador para o projeto
├── firebase.json              # Firebase Hosting, não usado hoje (tudo está na Cloudflare)
├── firestore.rules            # regras dos espaços (colar no Console)
├── firestore-antigo.rules     # congela o banco antigo (usado no dia da troca)
└── .firebaserc                # apelidos dos projetos Firebase
```
