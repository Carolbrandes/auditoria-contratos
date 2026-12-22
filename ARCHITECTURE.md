# ARCHITECTURE.md

Documento de arquitetura. Cabe em poucas páginas: topologia, modelo, custo e escala.

## Topologia GCP

A demo local roda em Docker: Postgres, API NestJS e cockpit Next.js. Em produção no GCP a mesma divisão permanece.

```
Internet
   │
   ▼
HTTPS Load Balancer
   ├── Cloud Run: cockpit Next.js
   └── Cloud Run: API NestJS (BFF)
            │
            ├── Cloud SQL PostgreSQL (origem + aplicação)
            ├── Vertex AI / Gemini (rascunho e extração)
            └── Secret Manager (JWT, HMAC, chave Gemini)
```

- O navegador fala só com o cockpit e com a API. A regional sai do login, nunca da URL.
- Cloud SQL guarda as 5 tabelas de origem (somente leitura) e a camada da aplicação.
- Vertex AI entra depois do cálculo. Se o modelo falhar, a API usa o mock e registra o fallback.
- Segredos ficam no Secret Manager. O `.env` local não vai para a imagem.

Cloud Run escala a API por demanda. O cálculo é síncrono e curto. A IA pode levar alguns segundos e não segura o painel financeiro.

## DER: origem versus domínio

A origem chega suja de propósito: datas em texto, aditivo em coluna, evento jurídico em `ds_obs_juridica`, LPU sem FK, estorno positivo, fatura sem boletim.

```
ORIGEM (imutável)                    APLICAÇÃO (auditável)
tb_contratos_mestre ──ingest──► tb_contratos_consolidados
tb_itens_lpu_origem                 tb_saldos_contrato
tb_medicoes_campo                   tb_excecoes_auditoria
tb_faturas_sap                      tb_decisoes_humanas
tb_anexos_ged ──extract──►          tb_extracoes_ged
                                    tb_audit_trail
                                    tb_usuarios
```

A ingestão lê um contrato da origem e grava uma versão por intervalo: vigente, suspenso, encerrado. Aditivo 1 soma `vl_aditivo_1` ao teto. Prorrogação usa `dt_prorrogacao_fim`. Encerramento fecha na data de corte.

Na data de execução, a API escolhe a versão e a LPU vigentes. Saldo = teto da versão − líquido faturado até aquela data. Depois do corte, o teto da última versão continua valendo para o residual. `vl_saldo_calculado` da origem continua sendo só o saldo inicial.

Cadastro do cockpit grava apenas `tb_contratos_consolidados` com `fl_origem = false`.

## FinOps (ordem de grandeza)

Premissa: 2.000 auditores, 50 mil contratos, 200 mil consultas/dia, IA em 10% dos workspaces.

| Item | Estimativa mensal |
| --- | --- |
| Cloud Run API (2 vCPU, escala 1–10) | US$ 80–150 |
| Cloud Run cockpit | US$ 40–80 |
| Cloud SQL Postgres HA, 2 vCPU, 100 GB | US$ 180–250 |
| Vertex AI / Gemini Flash, ~20 mil rascunhos | US$ 30–70 |
| Load balancer + egress moderado | US$ 25–40 |
| Secret Manager, logs, backups | US$ 20–40 |
| **Total** | **cerca de US$ 375–630** |

O que segura custo:

- cálculo determinístico no BFF, sem chamar modelo para preço ou saldo
- extração incremental por hash do texto do GED
- mock local quando não há chave
- Cloud Run com mínimo baixo fora do horário comercial

## Escala multi-categoria

O núcleo não conhece poste, duto ou fibra. Ele resolve data, LPU, estorno, boletim e SLA.

Cada categoria entra num registro (`apps/api/src/rules/category-rules.ts`):

- unidade padrão
- texto da regra
- alertas: suspensão, residual após corte, prorrogação sem verba

Categoria nova = uma entrada nesse registro. Sem reescrever consolidação, saldo ou fila.

Com milhares de contratos, a consulta pesada é a fila por regional + status. Os índices atuais cobrem isso. A ingestão pode virar job diário: origem → versões → saldos. A API só lê o consolidado.

## IA com humano no meio

1. Extração lê o GED e grava `PENDENTE`.
2. Auditor aprova ou rejeita.
3. A origem não muda.
4. Falha do Gemini cai no parser local e marca fallback.

Rascunho e pergunta continuam em streaming, com delimitadores e texto sanitizado.
