# O que fazer quando algo dá errado

Roteiro curto para os casos mais prováveis. Em todos: anote a hora em que soube, o que viu e o que fez (serve para o
registro de incidentes, no fim deste arquivo). Nunca cole chave, senha ou dado de cliente em issue, PR ou commit:
o repositório é público.

## O app saiu do ar

O workflow **Monitor** manda e-mail quando o app, o site ou um servidor não responde (`.github/workflows/monitor.yml`).

1. Veja se é geral: https://www.cloudflarestatus.com e https://status.firebase.google.com.
2. Se começou depois de um merge, volte a versão: Cloudflare › Workers › projeto (`blush-app`, `blush-site`, `blush-cobranca`
   ou `blush-pagina`) › Deployments › versão anterior › **Rollback**. Depois, reverta o PR no GitHub para a próxima publicação
   não trazer o problema de volta.
3. O Rollback **não** desfaz as regras do Firestore. Se o problema veio de regras novas: Firestore Database › Regras › histórico ›
   versão anterior › Restaurar.
4. App preso em "Abrindo…" num aparelho só: feche todas as abas do app e abra de novo. Se não resolver, limpe os dados do site
   no navegador (a cópia local volta sozinha do banco; o que não foi enviado sem internet se perde).

## Acabou a cota diária do banco

O plano grátis do Firestore dá 50 mil leituras e 20 mil gravações por dia. A cota volta à meia-noite do Pacífico: 5h em
Brasília (4h quando os EUA estão no horário de verão). O app mostra "O limite diário do banco acabou".

1. Firebase Console › Firestore Database › Uso: veja se foram leituras ou gravações, e a hora do pico.
2. Pico estranho (uma conta só, ou de madrugada): pode ser um erro em loop ou abuso. Feche o cadastro (README, "Cadastro e
   aprovação") e, se for uma conta, tire o acesso dela (`users/{uid}`) até entender.
3. Não rode o backup do banco inteiro nem migração nesse dia: eles também gastam a cota.
4. Se acontecer de novo, veja a seção "Como o app economiza leituras" do README e procure o que lê demais antes de pensar em plano pago.

## O Asaas parou de mandar os avisos de pagamento

Sintoma: alguém pagou e o acesso não aumentou.

1. Asaas › Integrações › Webhooks: se a fila estiver **pausada**, reative. O servidor de cobrança também tenta religar todo dia às 6h.
2. Os avisos guardados são reenviados quando a fila volta. Receber duas vezes não muda nada.
3. Enquanto isso, o suporte pode mudar o vencimento à mão na primeira tela (embaixo de cada espaço).
4. Workers › `blush-cobranca` › Logs mostra o que chegou nos últimos 3 dias.

## Dados apagados por engano

- **Uma profissional apagou clientes, atendimentos ou lançamentos:** restaure só o que falta com o backup dela ou com o do
  banco inteiro (README, "Restaurar um espaço que já está em uso"). Nada que existe é mudado.
- **Um espaço inteiro ou contas sumiram:** o backup do banco inteiro tem um arquivo por espaço e o `contas.json`. O espaço volta
  com `migrar.mjs`. As contas (`users`) são recriadas à mão no Console a partir do `contas.json`.
- **Páginas públicas, horários livres ou a ligação com o Google Agenda:** o banco `blush-paginas` (D1) tem Time Travel de 7 dias
  no plano grátis. No computador, com o login da Cloudflare: `npx wrangler d1 time-travel restore blush-paginas --timestamp=<data e hora ISO, antes do problema>`
  ([documentação](https://developers.cloudflare.com/d1/reference/time-travel/)). Isso volta o banco inteiro para aquele momento.
- O Firestore no plano grátis não tem volta no tempo: o backup semanal do banco inteiro é a única cópia geral.

## Uma chave ou senha vazou

Troque primeiro, investigue depois. A chave do Firebase que aparece no app (`NEXT_PUBLIC_FIREBASE_API_KEY`) é pública
por natureza e não precisa ser trocada.

| O que vazou | Onde trocar |
|---|---|
| Chave de conta de serviço (`.json` do backup ou da migração) | Google Cloud Console › IAM › Contas de serviço › a conta › Chaves › excluir |
| `ASAAS_KEY` | Asaas › Integrações › gerar nova chave; troque o segredo no `blush-cobranca` na Cloudflare |
| `ASAAS_WEBHOOK_TOKEN` | um novo no Asaas (Webhooks) e o mesmo no `blush-cobranca` |
| `BILLING_PASSWORD` (conta de cobrança) | Authentication › Usuários › a conta › Redefinir senha; troque no `blush-cobranca` |
| `GOOGLE_CLIENT_SECRET` | Google Cloud › Credenciais › o cliente OAuth › redefinir segredo; troque no `blush-pagina` |
| `GOOGLE_TOKEN_KEY` | gere outra (`openssl rand -base64 32`) e troque no `blush-pagina`. Todas as profissionais precisam conectar o Google de novo |
| Senha da conta de suporte | Authentication › Usuários › Redefinir senha. Se houver dúvida, **Desativar conta** até trocar. Confira o histórico de entradas (`supportLog`) dos espaços |
| Token da Cloudflare ou acesso ao GitHub | revogue no painel de cada um e crie outro |

O GitHub avisa por e-mail quando acha uma chave num commit (varredura de segredos ligada). Apagar o commit não basta: troque a chave.

## Vazamento de dados pessoais (LGPD)

Vale para qualquer acesso indevido a dados de profissionais ou de clientes delas: senha do suporte usada por outra pessoa,
backup perdido, chave de serviço exposta, regra errada publicada.

**Papéis** (política de privacidade): dos dados da conta de cada profissional, o Blush é o **controlador**. Dos dados das
clientes, a profissional é a controladora e o Blush é o **operador**.

1. **Conter:** troque a chave ou senha, restaure as regras, tire o acesso que foi usado.
2. **Avaliar:** quais dados, de quantas pessoas, desde quando. Dado de saúde (alergias) e dado que permite golpe (WhatsApp com
   nome) contam como risco relevante.
3. **Avisar as profissionais afetadas na hora**, pelo WhatsApp e por e-mail: o que aconteceu, quais dados, o que já foi feito.
   Das clientes delas, quem decide avisar a ANPD e as clientes é a profissional, e o Blush entrega o que ela precisar para isso.
4. **ANPD**, quando houver risco ou dano relevante aos dados das profissionais: comunicar em até **3 dias úteis** a partir de
   quando soube (Resolução CD/ANPD nº 15/2024), pelo formulário de comunicação de incidente no site da ANPD (gov.br/anpd).
   Avise também as profissionais afetadas no mesmo prazo, em linguagem simples.
5. **Registrar sempre**, mesmo quando não precisar comunicar, e guardar por **5 anos**. Guarde o registro fora do repositório.

**Modelo de registro de incidente**

```
Data e hora em que soube:
Data e hora em que aconteceu (ou estimativa):
O que aconteceu:
Dados envolvidos (quais campos):
Quantas pessoas (profissionais / clientes):
Causa:
O que foi feito para conter, e quando:
Comunicado à ANPD? (data e protocolo, ou por que não):
Profissionais avisadas? (data e como):
Quem cuidou:
```

### Registro simplificado das operações de tratamento

A ANPD exige este registro mesmo de agente de pequeno porte (Resolução CD/ANPD nº 2/2022), em forma simplificada.

| Dados | Para quê | Base legal | Onde ficam | Com quem |
|---|---|---|---|---|
| Conta da profissional: nome, e-mail, WhatsApp, nome do negócio, aceite dos termos | criar e manter a conta, suporte | execução de contrato | Firebase (Google), EUA | Google (Firebase) |
| Assinatura: CPF ou CNPJ, plano, pagamentos | cobrar | execução de contrato e obrigação legal | Asaas e Firebase | Asaas |
| Clientes da profissional: nome, contato, aniversário, pele, preferências, anotações | agenda e ficha, a pedido da profissional (operador) | definida pela profissional | Firebase | Google (Firebase) |
| Alergias da cliente (dado de saúde) | cuidado no atendimento, com autorização marcada pela profissional | consentimento (art. 11, I) | Firebase | Google (Firebase) |
| Atendimentos e caixa | agenda e controle financeiro da profissional (operador) | definida pela profissional | Firebase | Google (Firebase) |
| Página pública: nome, cidade, serviços, foto, horários livres | divulgação, quando a profissional publica | consentimento da profissional | Cloudflare (D1) | Cloudflare |
| Google Agenda: e-mail da conta Google e acesso cifrado | mandar os atendimentos para a agenda dela | consentimento da profissional | Cloudflare (D1) | Google, Cloudflare |
| Registros técnicos (erros, último acesso) | manter o app funcionando | legítimo interesse | Cloudflare (3 dias) e Firebase | Cloudflare |

Revise esta tabela quando o app passar a guardar um dado novo.
