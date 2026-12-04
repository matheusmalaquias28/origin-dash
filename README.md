# Financeiro · Origin Health

Painel financeiro da Origin Health. Substitui a planilha de faturamento em Excel: o financeiro lança e acompanha as parcelas dos projetos, e o CEO tem uma visão executiva rápida de faturamento, metas, recebimentos e caixa.

- **Backend:** Node.js + Express (`server/`). Guarda os dados, faz a importação da planilha, autentica e conversa com a OpenAI.
- **Frontend:** React + Vite + Tailwind + Recharts (`web/`). Tema escuro e claro, fonte Manrope, layout responsivo com menu lateral no celular.

## Telas

| Tela | Para quem | O que mostra |
|---|---|---|
| **Executivo** (`#/`) | CEO | Faturado no ano x meta, ritmo e projeção de fechamento, mês fiscal, a receber, carteira a faturar, saldo e caixa projetado, unidades (HE, HC, AC, DTR), carteira por etapa, maiores clientes, despesas por categoria e a barra do Jimmy |
| **Lançamentos** (`#/lancamentos`) | Financeiro | Filas do dia (faturar no mês, faturamento atrasado, receber em 7 dias, recebimento atrasado), parcelas com os campos da planilha, faturar (NF), dar baixa, despesas, saldo e metas, importação do .xlsx e exportação CSV |
| **Integrações** (`#/integracoes`) | Todos | Roadmap: o que já funciona e o que falta para cada próxima integração (e-mail, planilhas, banco) |
| **E-mails** (`#/emails`) | Financeiro | Agente que lê a caixa do Gmail (cobranças, recebimentos, notas, golpes) |

Todos os campos de valor usam máscara de real (R$) e os valores aparecem sempre completos. Datas, clientes, frentes, etapas e empresas usam seletores próprios do painel (calendário, busca com sugestão de novo cliente).

## Regras de negócio (iguais às da planilha)

- **Parcela** = uma linha da "Planilha1": cliente, projeto, parcela (`2/4`), status (A faturar, Faturado, Cancelado), etapa, valor, data de faturamento, prazo de pagamento, NF, empresa emissora e rateio entre as linhas de serviço.
- **Valor líquido** = valor − 6,15% de impostos, exceto invoice/nota de débito.
- **Previsão de recebimento** = data de faturamento + prazo de pagamento (em dias).
- **Mês fiscal (competência)**: faturamento até o dia 5 conta no mês anterior (em janeiro, até o dia 9). Com essa regra, o faturado por mês bate com a aba "Resumo".
- **Unidades**: HE = EBM + EM + VP · HC · AC · DTR = DT + EPI. O valor de cada parcela é dividido pelo rateio das colunas "… TOTAL".
- **Metas**: meta anual por unidade (HE R$ 8.500.000, HC R$ 6.800.000, AC R$ 1.700.000, DTR R$ 7.650.000) × peso do trimestre (15%, 25%, 30%, 30%) ÷ 3 para cada mês. Editáveis em Lançamentos > Saldo e metas.
- **Recebimento**: a planilha não tem a data em que o dinheiro entrou. A baixa é feita no painel. Na carga de demonstração, parcelas faturadas cuja previsão já passou foram consideradas recebidas na data prevista.
- **Saídas**: despesas lançadas + impostos das notas (no dia 20 do mês seguinte ao faturamento).

Todas as regras ficam em `web/src/origin/metrics.ts`.

## Jimmy, o agente financeiro

Na visão executiva há uma barra fixa no rodapé para conversar com o **Jimmy**, com sugestões de perguntas que se alternam no campo (Tab aceita a sugestão). Nas demais telas ele abre por um botão flutuante.

- Usa a OpenAI (Responses API, `OPENAI_MODEL`, padrão `gpt-6-luna`) e responde **com base no que está na tela**: faturamento, metas, unidades, carteira, recebimentos, caixa e despesas.
- A chave fica só no servidor (`/api/agent/chat`), a resposta chega em streaming e cada usuário tem limite de 30 perguntas a cada 5 minutos.
- As conversas ficam só no navegador e as chamadas usam `store: false`. Os nomes de clientes e valores do resumo da tela são enviados à OpenAI para a análise.
- Sem `OPENAI_API_KEY`, a barra aparece, mas avisa que o agente ainda não está ativo.

## Dados de demonstração

Com `DEMO_MODE=true` e o banco vazio, o painel carrega as 515 parcelas da planilha de exemplo (`server/src/origin/seed/parcelas.json`) e **despesas e saldo fictícios** (marcados como exemplo na tela), porque a planilha só tem faturamento. Em produção (`DEMO_MODE=false`) nada é carregado: importe a planilha real em Lançamentos > Importar planilha.

## Como rodar

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run dev
```

Abra http://localhost:5173 (a API roda na porta 3001). Sem Supabase configurado, o painel usa arquivos em `server/data` e entra direto como administrador de desenvolvimento.

Produção local (um único processo serve a API e o painel):

```bash
npm run build
```

```bash
npm start
```

Checagem de tipos dos dois lados:

```bash
npm run typecheck
```

## Variáveis de ambiente

| Variável | Para quê |
|---|---|
| `API_PORT` | Porta local da API (só em desenvolvimento) |
| `PUBLIC_URL` | URL pública do painel |
| `DEMO_MODE` | `true` carrega os dados de exemplo; `false` em produção |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SCHEMA` | Banco e login |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_REASONING_EFFORT` | Jimmy e análise de e-mails |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_TOKEN_KEY`, `CRON_SECRET` | Agente de e-mails (Gmail) |

## Banco de dados (Supabase)

Tudo fica no Postgres do Supabase, no schema próprio **`dashboard_financeiro`**. As tabelas da Origin são `origin_parcelas`, `origin_despesas` e `origin_config` (só administradores), além de `members` (acesso) e das tabelas do Gmail.

Para criar (uma vez):

1. Supabase > **SQL Editor** > rode, nesta ordem, os arquivos de `supabase/migrations/`:
   `20261022000000_dashboard_financeiro.sql`, `20261022010000_colaboradores.sql`, `20261022020000_auth_rls.sql`, `20261022030000_gmail.sql` e `20261204000000_origin_health.sql`.
2. Supabase > **Project Settings > Data API > Exposed schemas** > adicione `dashboard_financeiro` > salvar.
3. No `.env` (e na Vercel): `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`.

RLS fica ligado em todas as tabelas: a chave `anon` não enxerga nada e só membros ativos acessam os dados.

## Acesso

O login é com **e-mail e senha do Supabase Auth**. O painel não tem cadastro: as contas são criadas no Supabase e só entra quem estiver em `dashboard_financeiro.members` como membro ativo.

1. Supabase > **Authentication > Users > Add user**: e-mail e senha, marcando **Auto Confirm User**.
2. Supabase > **SQL Editor**, trocando e-mail e nome:

```sql
insert into dashboard_financeiro.members (user_id, email, name, role)
select id, email, 'Nome da Pessoa', 'admin' from auth.users where email = 'pessoa@originhealth.com.br'
on conflict (user_id) do update set name = excluded.name, role = excluded.role, active = true;
```

Para tirar o acesso: `update dashboard_financeiro.members set active = false where email = '...';` (a pessoa sai em até 1 minuto). A sessão fica em cookies `HttpOnly`, é renovada sozinha e dura até 30 dias sem uso.

## Agente de e-mails (Gmail)

Aba **E-mails** (só administrador). O agente lê a caixa do Gmail conectado e organiza o que é financeiro:

- primeira leitura dos últimos 90 dias e depois só os e-mails novos;
- a IA classifica em **cobrança**, **recebimento** ou **nota fiscal** e extrai valor, vencimento, empresa, forma de pagamento e linha digitável/chave Pix;
- **cobranças falsas** são destacadas com os motivos (SPF/DKIM/DMARC, remetente suspeito, dados de pagamento diferentes do histórico, urgência etc.);
- aplica etiquetas no Gmail (`Dashboard/Cobrança`, `Dashboard/Recebimento`, `Dashboard/Nota fiscal`, `Dashboard/Suspeito`). Nunca apaga nem envia e-mails.

Lê ao abrir a aba, no botão **Sincronizar agora** e 1x por dia pela Vercel. Fora da Vercel, a cada 15 min.

Configurar o Google (uma vez):

1. [Google Cloud Console](https://console.cloud.google.com/): crie um projeto e ative a **Gmail API**.
2. **Tela de consentimento OAuth**: público **Externo**, status **Teste**, e adicione o Gmail que será lido em **Usuários de teste**.
3. **Clientes > Criar cliente > Aplicativo da Web**, com os URIs de redirecionamento:
   - `<PUBLIC_URL>/api/gmail/callback`
   - `http://localhost:5173/api/gmail/callback` (desenvolvimento)
4. No `.env` (e na Vercel): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_TOKEN_KEY` e `CRON_SECRET`.
5. Na aba **E-mails**, clique em **Conectar conta do Gmail**.

Com o app em modo **Teste**, o Google exige nova conexão a cada 7 dias; a aba avisa e mostra o botão **Reconectar**. O token fica criptografado no banco (`GMAIL_TOKEN_KEY`).

## Hospedagem na Vercel

O `vercel.json` define dois serviços num único projeto:

| Serviço | Pasta | Rotas |
|---|---|---|
| `server` (Express) | `server/` | `/api/*` e `/webhooks/*` |
| `web` (Vite) | `web/` | todo o resto (o painel) |

1. Importe o repositório na Vercel (New Project). Os serviços são detectados pelo `vercel.json`.
2. Prepare o banco no Supabase (seção acima).
3. Em **Settings > Environment Variables**, cadastre `PUBLIC_URL`, `SUPABASE_*`, `OPENAI_API_KEY`, as do Gmail e `DEMO_MODE=false`. **Não** cadastre `API_PORT`.
4. A leitura diária do Gmail já está em `crons` no `vercel.json`.

Para testar localmente como na Vercel: `npx vercel dev --local`.

## Estrutura

```
server/src/
  index.ts          rotas da API, login, arquivos do frontend
  auth.ts           login com Supabase Auth, sessão em cookies, membros
  agent.ts          Jimmy (OpenAI Responses API, streaming)
  origin/           tipos, carga inicial e rotas /api/origin (parcelas, despesas, importação, configuração)
  gmail/            agente de e-mails: OAuth Google, leitura, análise com IA, etiquetas
  store.ts          acesso ao banco (Supabase ou arquivos locais)
web/src/
  origin/           metrics.ts (todas as regras), ExecutivePage, LancamentosPage, IntegracoesPage, importXlsx, Modal
  agent/            barra e chat do Jimmy + resumo da tela enviado a ele
  emails/           aba E-mails
  components/       cabeçalho, menu, cards e controles (MoneyInput, Combobox, DateInput, Select, Checkbox)
  lib/              formatação e utilitários
```

O projeto nasceu de outro painel financeiro e ainda guarda no código módulos que a Origin não usa (conectores de banco/gateway, checkout e colaboradores). Eles ficam fora da navegação e podem ser removidos numa limpeza futura.
