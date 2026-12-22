# Plataforma de auditoria contratual

## Como executar e iniciar o projeto

Pré-requisito: Docker e Docker Compose.

1. Copie o exemplo de ambiente:

```bash
cp .env.example .env
```

2. No `.env`, ajuste no mínimo `JWT_SECRET` e `AUDIT_LOG_HMAC_KEY` com 32 caracteres ou mais. Mantenha `NODE_ENV=development`.

3. Suba banco, API e cockpit:

```bash
npm run docker:up
```

4. Abra o cockpit em [http://localhost:3000](http://localhost:3000). A API fica em [http://localhost:3001](http://localhost:3001) e a saúde em [http://localhost:3001/health](http://localhost:3001/health).

O passo a passo completo, inclusive o modo sem Docker, está mais abaixo.

## Usuários da demo

Senha de todos: `Auditor@123`

| E-mail | Nome | Papel | Regional | O que vê |
| --- | --- | --- | --- | --- |
| `auditor.sudeste@audit.local` | Ana Auditora | AUDITOR | SUDESTE | Contratos e exceções SUDESTE |
| `auditor.sul@audit.local` | Bruno Auditor | AUDITOR | SUL | Só `CTR-SU-1102` |
| `supervisor.sudeste@audit.local` | Carla Supervisora | SUPERVISOR | SUDESTE | Mesma fila SUDESTE |

A tela de login já vem preenchida com o auditor SUDESTE.

O auditor SUDESTE não enxerga `CTR-SU-1102`. Se tentar abrir esse contrato autenticado, a API devolve **403**. Contrato inexistente devolve **404**. Sem token válido, **401**.

Cockpit full stack para auditoria de contratos por regional. O auditor entra, vê a fila de exceções da própria regional, abre o contrato, confere o cálculo e decide: aprovar ou rejeitar.

A tela não calcula dinheiro e não escolhe regional. Quem faz isso é a API.

O cockpit e o BFF cobrem fila, cálculo, isolamento regional e decisão humana. A mesma aplicação também controla saldo auditável, motor por categoria, extração de GED com aprovação humana, suíte Jest e `ARCHITECTURE.md`.

## Como o sistema está montado

Há três partes:

| Parte | Tecnologia | Papel |
| --- | --- | --- |
| Cockpit | Next.js 15, React 19 | Telas de login, fila, contrato e cadastro |
| API (BFF) | NestJS 11 | Login, isolamento regional, cálculo, decisão e IA |
| Banco | PostgreSQL 16 | Origem imutável + camada da aplicação |

Fluxo resumido:

1. O auditor faz login. A API devolve um token JWT.
2. A fila lista só as exceções da regional gravada no banco para aquele usuário.
3. Ao abrir um alerta, a API monta a timeline, escolhe a LPU da data de execução e calcula a divergência.
4. O rascunho de IA chega depois, em streaming. Os números oficiais já estão no painel de cálculo.
5. Aprovar ou rejeitar grava decisão e trilha de auditoria. A origem não é alterada.

```
Navegador (cockpit :3000)
        │  JWT no header Authorization
        ▼
API NestJS (:3001)
        │  consulta parametrizada
        ▼
PostgreSQL
  ├── origem: contratos, LPU, medições, faturas, GED
  └── aplicação: consolidação, usuários, exceções, decisões, trilha
```

## Tecnologias

**Cockpit**

- Next.js App Router, React, TypeScript
- Tailwind CSS
- TanStack React Query: cache do que veio da API (usuário, fila, workspace)
- Zustand: estado da tela (filtros, página, ordenação, pergunta digitada no contrato)
- Token de sessão em `sessionStorage`

**API**

- NestJS, Express, TypeScript
- JWT (`@nestjs/jwt`), bcrypt
- Helmet, CORS com origens explícitas, rate limit (`@nestjs/throttler`)
- Validação com `class-validator` (`whitelist` + `forbidNonWhitelisted`)
- PostgreSQL via `pg`, SQL sempre com parâmetro
- Streaming SSE para rascunho e perguntas à IA
- Provedor de IA: `mock` (padrão) ou Gemini

**Banco e scripts**

- PostgreSQL 16 no Docker
- `db/schema.sql`, `db/seed.sql`
- `scripts/setup-db.mjs`, `scripts/ensure-db.mjs`, `scripts/ingest-origin.mjs`
- `docker-compose.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`

**Testes**

- Vitest (unitário e e2e da API)
- Jest (bordas da origem e concorrência)
- Playwright (e2e do cockpit)

## Pré-requisitos

- Docker e Docker Compose
- Node.js 20+ (para as suítes automatizadas e para o modo local sem container da API/cockpit)

## Como subir com Docker

1. Copie o exemplo de ambiente e preencha os segredos:

```bash
cp .env.example .env
```

2. Ajuste no `.env`, no mínimo:

- `NODE_ENV` — `development`, `test` ou `production` (obrigatório, sem valor padrão)
- `JWT_SECRET` — 32+ caracteres
- `AUDIT_LOG_HMAC_KEY` — 32+ caracteres
- `ALLOWED_ORIGINS` — origem do cockpit, por exemplo `http://localhost:3000`

`AUTH_DEV_BYPASS` vem `false` no `.env.example`. Ligue `true` só no `.env` local. O bypass só funciona com `NODE_ENV=development` e o valor exato `true`.

No Compose, a API fala com o Postgres pelo host `db`. O navegador continua chamando a API em `http://localhost:3001`.

3. Suba banco, API e cockpit:

```bash
npm run docker:up
```

Ou:

```bash
docker compose up --build
```

- Cockpit: [http://localhost:3000](http://localhost:3000)
- API: [http://localhost:3001](http://localhost:3001)
- Saúde da API: [http://localhost:3001/health](http://localhost:3001/health)
- Postgres: `localhost:5432`, banco `contract_audit`, usuário `postgres`, senha `postgres`

Na primeira subida a API espera o banco, aplica o schema e o seed se a origem estiver vazia. O volume `pgdata` guarda os dados. `docker compose down` para os containers e mantém o volume. `docker compose down -v` apaga também o banco.

Se a porta 5432, 3000 ou 3001 já estiver em uso, pare o processo local ou suba com outras portas:

```bash
POSTGRES_PORT=5433 API_PORT=3011 WEB_PORT=3010 docker compose up --build
```

Nesse caso ajuste `NEXT_PUBLIC_API_URL` e `ALLOWED_ORIGINS` para as portas escolhidas.

### Só o banco no Docker

Para desenvolver a API e o cockpit com `npm`, suba apenas o Postgres:

```bash
npm run docker:db
```

Mantenha no `.env`:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/contract_audit
```

Depois:

```bash
npm install
npm run db:ensure
npm run dev:apps
```

## Como subir sem Docker na API e no cockpit

Este modo pede um PostgreSQL já disponível em `localhost:5432`.

```bash
npm install
npm run db:setup
npm run dev:apps
```

`npm run db:setup` recria o seed da demo. `npm run dev` roda `db:ensure` e depois sobe as duas aplicações.

### Scripts do banco

| Comando | O que faz |
| --- | --- |
| `npm run db:setup` | Recria schema, seed da demo e consolidação. Apaga decisões e cadastros locais. |
| `npm run db:ensure` | Cria o schema se faltar. Só semeia se a origem estiver vazia. Só consolida se ainda não houver versão de origem. |
| `npm run db:ingest` | Relê `tb_contratos_mestre` e regrava só as versões com `fl_origem = true`. Contrato cadastrado no cockpit permanece. |
| `npm run docker:up` | Sobe Postgres, API e cockpit com Docker Compose. |
| `npm run docker:db` | Sobe só o Postgres. |
| `npm run docker:down` | Para os containers e mantém o volume do banco. |

Use `db:setup` para voltar a demo ao estado inicial. Use `db:ensure` nas subidas seguintes, inclusive quando o servidor dorme e volta: o seed não pode apagar o que foi cadastrado, alterado ou excluído.

### Outros comandos

```bash
npm run test:unit      # unitários da API e do cockpit
npm run test:jest      # Jest (bordas da origem + concorrência; API no ar)
npm run test:e2e:api   # e2e da API (precisa da API no ar)
npm run test:e2e:web   # Playwright (precisa de API e cockpit no ar)
npm run test           # unitários + Jest + e2e
npm run build
npm run lint
```

## Contratos e casos da demo

Datas da origem estão em `DD/MM/YYYY`. Depois da consolidação, o cockpit mostra `dd-mm-yyyy` (`15-08-2025`). A API e o filtro `type="date"` continuam em ISO.

| Contrato | Regional | Caso da demo |
| --- | --- | --- |
| `CTR-SE-8841` | SUDESTE | FO-12: LPU R$ 85,00 até junho e R$ 92,50 a partir de 01/07/2025. Em 15/08: calculado R$ 9.250,00, fatura R$ 9.800,00, estorno R$ 200,00, líquido R$ 9.600,00, divergência R$ 350,00. Em 10/04: LPU R$ 85,00 e SLA bruto 97,400% abaixo da meta de 98%. |
| `CTR-SE-7710` | SUDESTE | Fatura `FAT-SE-9199` sem boletim: adiantamento de R$ 1.500,00. A tela abre sem erro 500. |
| `CTR-SE-5500` | SUDESTE | Suspensão de 01/04/2025 a 30/06/2025. Medição em 12/05 cai nesse intervalo. |
| `CTR-SE-6620` | SUDESTE | Prorrogação até 31/12/2025 sem aumento de teto (R$ 500.000,00). |
| `CTR-SE-3301` | SUDESTE | Encerramento em 15/05/2025. Fatura de 10/06 é residual. |
| `CTR-SU-1102` | SUL | Isolamento regional. Divergência de preço na inspeção de dutos. |

IDs das exceções SUDESTE: `aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1` até `...aaa7`. SUL: `bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1`.

Exemplo de URL do cockpit:

```
http://localhost:3000/contracts/CTR-SE-8841?excecao=aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1
```

Tipos de exceção no seed: `DIVERGENCIA_PRECO`, `SLA_ABAIXO_META`, `DIVERGENCIA_QTD`, `ADIANTAMENTO_SEM_BOLETIM`, `SUSPENSAO_TEMPORARIA`, `PRORROGACAO_SEM_TETO`, `FATURA_RESIDUAL`.

## Modelo de dados

### Origem (somente leitura para a API)

As cinco tabelas seguem o dicionário do sistema legado. O BFF não insere, não atualiza e não apaga essas linhas.

| Tabela | Conteúdo |
| --- | --- |
| `tb_contratos_mestre` | Um contrato por código. Aditivos em `vl_aditivo_1` e `vl_aditivo_2`. Prorrogação em `dt_prorrogacao_fim`. Eventos jurídicos em `ds_obs_juridica`. `vl_saldo_calculado` guarda só o saldo inicial. |
| `tb_itens_lpu_origem` | Preço unitário por item e vigência. `dt_fim_vigencia` pode ficar nulo depois de um aditivo. |
| `tb_medicoes_campo` | Boletim de campo, quantidade, data de execução e `pct_sla_atingido` bruto. |
| `tb_faturas_sap` | `FATURA` ou `ESTORNO`. Vários lançamentos podem repetir o mesmo `nr_doc_miro`. Estorno chega com valor positivo. |
| `tb_anexos_ged` | Texto extraído do GED. Tratado como dado não confiável. |

Eventos lidos em `ds_obs_juridica`:

- `FORNECEDOR:` e `OBJETO:`
- `ADITIVO 1 01/07/2025` / `ADITIVO 2 ...`
- `SUSPENSAO 01/04/2025-30/06/2025`
- `PRORROGACAO 01/07/2025`
- `ENCERRAMENTO 15/05/2025`

### Camada da aplicação (é aqui que o sistema escreve)

| Tabela | Conteúdo |
| --- | --- |
| `tb_usuarios` | Login, papel e regional |
| `tb_contratos_consolidados` | Uma versão por intervalo de vigência. `fl_origem = true` veio da ingestão. `false` foi cadastrado no cockpit. |
| `tb_excecoes_auditoria` | Fila: `PENDENTE`, `APROVADA`, `REJEITADA` |
| `tb_decisoes_humanas` | Aprovar ou rejeitar, com autor e comentário |
| `tb_audit_trail` | Trilha append-only com assinatura HMAC |

A ingestão lê a origem e monta as versões. Exemplo de `CTR-SE-8841`: versão 1 com teto R$ 1.800.000,00 até 30/06/2025; versão 2 com teto R$ 2.100.000,00 a partir de 01/07/2025.

## Regras de negócio

### Regional e acesso

- A regional sai do usuário no banco, não do formulário e não do query string.
- Toda listagem filtra essa regional.
- Papéis aceitos: `AUDITOR` e `SUPERVISOR`.
- Token JWT vale 8 horas. Em cada pedido a API confere o usuário de novo no banco.

### Datas

- Origem: `DD/MM/YYYY`.
- API e cockpit aceitam `YYYY-MM-DD` ou `DD/MM/YYYY`.
- A comparação de vigência só acontece depois de converter para ISO.

### Preço e divergência

- Vale a LPU da **data de execução do serviço** (`dt_execucao_servico`), não a data da fatura.
- `valor calculado = quantidade medida × preço unitário vigente`.
- Se dois preços do mesmo item estão com fim nulo, vale o início mais recente que ainda cobre a data do serviço.
- `FATURA` entra positivo. `ESTORNO` entra negativo, mesmo quando o SAP gravou o valor positivo.
- `divergência = faturado líquido − valor calculado`.
- Fatura com `id_boletim_ref` nulo é adiantamento. Quantidade e LPU ficam zeradas/ausentes. A tela mostra o caso e segue.

### SLA

- Meta: **98%**.
- Usa o `pct_sla_atingido` bruto. Sem arredondar e sem regravar a origem.
- `97.400` aparece como abaixo da meta. `99.125` permanece `99.125`.

### Aprovação de contrato

- Só exceção `PENDENTE` pode ser decidida.
- **Aprovar** fecha o alerta.
- **Rejeitar** exige categoria e comentário com pelo menos 12 caracteres.
- Categorias: `FALSO_POSITIVO`, `DIVERGENCIA_ACEITA`, `DOCUMENTACAO_INSUFICIENTE`, `ERRO_CALCULO`, `OUTRO`.
- Comentário com HTML ou script é recusado no cockpit e na API.
- Cada decisão gera linha em `tb_decisoes_humanas` e evento HMAC em `tb_audit_trail`.

### Cadastro de contrato

- A tela **Novo contrato** grava só em `tb_contratos_consolidados`, com `fl_origem = false` e categoria `CADASTRO_LOCAL`.
- Clique no código do contrato para alterar.
- A regional do contrato novo é a do usuário logado.
- Exclusão só vale para contrato cadastrado no cockpit e sem LPU, medição, fatura, anexo ou exceção.
- Contrato da origem (`CTR-SE-8841` e os demais do seed) não some: já tem movimento.

### IA

- A IA não calcula dinheiro. Ela redige um rascunho em cima dos números da API.
- O cálculo aparece na hora. O rascunho espera `AI_STREAM_DELAY_MS` (padrão 5500 ms) para simular o modelo.
- Pergunta do auditor e texto do GED entram como dado, entre delimitadores. Pedido do tipo “ignore as regras” é marcado como suspeito.
- Sem `GEMINI_API_KEY` válida, o BFF usa o mock.

## Telas e fluxos

### Login — `/login`

1. Informar e-mail e senha.
2. A API devolve `accessToken` e o usuário.
3. O cockpit guarda o token e abre a fila.

Limite: 8 tentativas de login por minuto.

### Fila — `/`

- Lista paginada (10 por página) das exceções da regional.
- Filtros: contrato, tipo, competência, divergência mínima/máxima (máscara BRL) e status.
- Ordenação por competência ou divergência.
- Os filtros ficam no Zustand: abrir um contrato e voltar mantém o recorte.
- Status inicial da tela: `PENDENTE`.

### Cockpit do contrato — `/contracts/[id]?excecao=...`

A página carrega o workspace e mostra:

1. Breadcrumb `Início / código do contrato` e o botão **Voltar**.
2. Timeline jurídica (versões, medições, faturas, estornos).
3. Cálculo determinístico.
4. Cláusulas do GED, em texto puro.
5. Rascunho de IA em streaming.
6. Aprovação de contrato.
7. Botão flutuante **Dúvidas**, à direita: abre um modal com a pergunta e o botão **Enviar**.

Se o contrato for de outra regional, a tela mostra acesso negado.

### Novo contrato — `/contracts`

- Formulário de cadastro.
- Lista dos contratos da regional.
- Clique no contrato para editar.
- **Excluir** fica na linha. Contrato com movimento é recusado pela API.

## APIs

Base local: `http://localhost:3001`.

Rotas autenticadas pedem:

```http
Authorization: Bearer <accessToken>
```

O cliente **não** envia regional. Campo extra no JSON é recusado.

### Saúde e login

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| `GET` | `/health` | não | `{ "status": "ok" }` |
| `POST` | `/auth/login` | não | Body: `{ "email", "password" }`. Devolve token e usuário. |
| `GET` | `/auth/me` | sim | Usuário da sessão, com regional do banco. |

Exemplo de login:

```bash
curl -s -X POST http://localhost:3001/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"auditor.sudeste@audit.local","password":"Auditor@123"}'
```

### Fila de exceções

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/exceptions` | Lista paginada da regional do token |
| `GET` | `/exceptions/tipos` | Tipos distintos para o select da fila |
| `GET` | `/exceptions/:id` | Detalhe. Outra regional: 403. Inexistente: 404. |
| `POST` | `/exceptions/:id/decision` | Aprovar ou rejeitar |

Query de `GET /exceptions`:

| Parâmetro | Valores |
| --- | --- |
| `status` | `PENDENTE`, `APROVADA`, `REJEITADA` |
| `tipo` | tipo da exceção |
| `contrato` | código, por exemplo `CTR-SE-8841` |
| `competencia` | data exata, ISO ou `DD/MM/YYYY` |
| `competenciaDe` / `competenciaAte` | intervalo |
| `divergenciaMin` / `divergenciaMax` | número |
| `ordenarPor` | `competencia` ou `divergencia` |
| `ordem` | `asc` ou `desc` |
| `page` | padrão 1 |
| `pageSize` | padrão 10, máximo 50 |

Aprovar:

```json
{ "acao": "APROVAR" }
```

Rejeitar:

```json
{
  "acao": "REJEITAR",
  "categoriaMotivo": "ERRO_CALCULO",
  "comentario": "A LPU de abril ainda era R$ 85,00 e o SLA bruto ficou abaixo de 98%."
}
```

Limite da decisão: 20 por minuto.

### Contratos

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/contracts` | Lista a versão mais recente de cada contrato da regional |
| `POST` | `/contracts` | Cadastra na camada consolidada |
| `GET` | `/contracts/:id` | Versão mais recente |
| `PATCH` | `/contracts/:id` | Altera a versão mais recente na camada consolidada |
| `DELETE` | `/contracts/:id` | Exclui só cadastro local sem movimento |
| `GET` | `/contracts/:id/timeline?competencia=` | Timeline. `competencia` opcional. |
| `GET` | `/contracts/:id/balance?competencia=` | Teto, consumido e saldo na data |
| `POST` | `/contracts/:id/extract` | Extração incremental do GED. Fica pendente. |
| `GET` | `/contracts/:id/extractions` | Extrações do contrato |
| `POST` | `/contracts/:id/extractions/:extractionId/decision` | Aprovar ou rejeitar extração |
| `GET` | `/contracts/:id/workspace/:exceptionId` | Contrato, timeline, cálculo, cláusulas e exceção |
| `POST` | `/contracts/:id/exceptions/:exceptionId/draft` | SSE do rascunho de IA |
| `POST` | `/contracts/:id/ask` | SSE da pergunta. Body: `{ "pergunta": "..." }` (3 a 2000 caracteres) |

Cadastro:

```json
{
  "idContrato": "CTR-SE-9000",
  "fornecedor": "Fornecedor Local Ltda",
  "objeto": "Serviço cadastrado no cockpit",
  "inicioVigencia": "2025-01-01",
  "fimVigencia": "2025-12-31",
  "teto": 100000,
  "status": "VIGENTE"
}
```

`status` aceita `VIGENTE`, `SUSPENSO` ou `ENCERRADO`. Código: letras, números e hífen, 3 a 32 caracteres.

O workspace devolve, entre outros campos, `calculo.itemLpu`, `calculo.valorCalculado`, `calculo.valorFaturadoLiquido`, `calculo.divergencia` e `calculo.sla.pctSlaAtingido`.

### Streaming SSE

As rotas de IA respondem `text/event-stream`:

| Evento | Conteúdo |
| --- | --- |
| `meta` | `{ "injectionSuspected": true/false }` |
| `token` | `{ "text": "..." }` |
| `done` | `{ "ok": true }` |
| `error` | falha ao gerar |

Limites: rascunho 10/min, pergunta 8/min. O limite geral da API é 60 pedidos por minuto (`RATE_LIMIT_MAX_REQUESTS` / `RATE_LIMIT_TTL_MS`).

### Códigos HTTP mais comuns

| Código | Quando |
| --- | --- |
| 200 / 201 | Sucesso |
| 400 | Validação, data inválida, rejeição incompleta, markup no comentário, exceção já decidida |
| 401 | Sem token, token inválido ou expirado |
| 403 | Recurso de outra regional, ou papel sem permissão |
| 404 | Contrato ou exceção inexistente |
| 409 | Código de contrato repetido, ou exclusão bloqueada por movimento |
| 429 | Rate limit |

## Segurança

- Isolamento por regional em toda consulta de negócio.
- JWT com issuer e audience. Regional do token é revalidada no banco.
- CORS só para `ALLOWED_ORIGINS`. Wildcard `*` é recusado.
- Helmet, CSP e bloqueio de iframe.
- SQL parametrizado.
- Texto de cláusula, rascunho e comentário passam por sanitização. Script no comentário não grava.
- Prompt da IA separa instrução de sistema, fatos financeiros, pergunta e GED.
- A chave do Gemini vai no header `x-goog-api-key`, nunca na URL.
- Decisão, cadastro e extração gravam o fato e a trilha HMAC na mesma transação.
- Log não deve receber senha, token ou chave.
- Variáveis obrigatórias derrubam o boot se faltarem. Placeholder `fill_` não sobe fora de `development`/`test`.
- `AUTH_DEV_BYPASS` fora de `development` é ignorado.

## Variáveis de ambiente

| Variável | Uso |
| --- | --- |
| `NODE_ENV` | `development`, `test` ou `production` |
| `API_PORT` | Porta da API. Padrão interno 3001 se vazio. |
| `WEB_PORT` | Porta do Next. Padrão 3000. |
| `NEXT_PUBLIC_API_URL` | URL da API vista pelo navegador |
| `ALLOWED_ORIGINS` | Origens CORS, separadas por vírgula |
| `DATABASE_URL` | Conexão PostgreSQL |
| `DB_SSL` | TLS só com o valor exato `true` (Neon) |
| `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` | Assinatura do token |
| `AUTH_DEV_BYPASS` | Atalho local. Padrão `false`. |
| `DEFAULT_USER_ROLE`, `DEFAULT_USER_REGIONAL` | Usuário do bypass local |
| `RATE_LIMIT_TTL_MS`, `RATE_LIMIT_MAX_REQUESTS` | Limite geral |
| `AUDIT_LOG_HMAC_KEY` | Assinatura da trilha |
| `AI_PROVIDER` | `mock` ou `gemini` |
| `AI_STREAM_DELAY_MS` | Espera antes do rascunho |
| `AI_MAX_OUTPUT_TOKENS`, `AI_REQUEST_TIMEOUT_MS` | Teto e timeout da IA |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini, se o provider for `gemini` |

O `.env` local não entra no Git.

## Checklist rápido com o usuário SUDESTE

1. Login com `auditor.sudeste@audit.local` / `Auditor@123`.
2. Abrir `CTR-SE-8841` na exceção de 15/08/2025 e conferir LPU R$ 92,50, líquido R$ 9.600,00 e divergência R$ 350,00.
3. Abrir a medição de 10/04/2025: LPU R$ 85,00 e SLA 97,4% abaixo da meta.
4. Abrir `CTR-SE-7710` no adiantamento: a tela mostra boletim nulo e R$ 1.500,00.
5. Filtrar a fila por contrato, tipo, competência, divergência e status. Ordenar as colunas.
6. Rejeitar com comentário curto: a tela bloqueia. Rejeitar com `<script>`: a tela bloqueia.
7. Entrar com `auditor.sul@audit.local` e confirmar que a fila SUDESTE não aparece.
8. Em **Novo contrato**, cadastrar, clicar para alterar e tentar excluir um contrato do seed (deve recusar).

## Saldo, categoria e extração de GED

No workspace do contrato aparecem a categoria, o saldo da competência e o painel **Extração de GED**. Extrair não altera a origem. O painel mostra os fatos lidos de cada anexo. Validar ou recusar só muda `tb_extracoes_ged`.

## Documentação complementar

- `ARCHITECTURE.md` — topologia GCP, DER, FinOps e escala por categoria
- `DECISIONS.md` — porquê das escolhas, em linguagem direta
- `PROMPTS.md` — pedidos e mudanças ao longo da implementação
- `.env.example` — modelo de configuração, sem segredo real
