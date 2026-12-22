-- As 5 tabelas de origem seguem o dicionário do enunciado e são somente leitura.
-- Datas de origem ficam em texto DD/MM/YYYY. O BFF normaliza antes de comparar.
-- A camada da aplicação (consolidação, exceções, decisões, trilha) é o que o BFF escreve.
-- Cadastro, alteração e exclusão de contrato acontecem só em tb_contratos_consolidados.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Base antiga usava outro dicionário. Troca uma vez, antes de criar o modelo do enunciado.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'tb_contratos_mestre'
       AND column_name = 'id_contrato'
  ) THEN
    DROP TABLE IF EXISTS
      tb_audit_trail,
      tb_decisoes_humanas,
      tb_excecoes_auditoria,
      tb_anexos_ged,
      tb_faturas_sap,
      tb_medicoes_campo,
      tb_itens_lpu_origem,
      tb_contratos_consolidados,
      tb_contratos_mestre
    CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Origem imutável
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tb_contratos_mestre (
  cd_contrato          VARCHAR(32)  PRIMARY KEY,
  cd_categoria         VARCHAR(40)  NOT NULL,
  cd_regional          VARCHAR(20)  NOT NULL,
  dt_inicio_orig       VARCHAR(10)  NOT NULL,
  dt_fim_orig          VARCHAR(10),
  -- Prorrogação sobrescreve o fim original. NULL = sem prorrogação.
  dt_prorrogacao_fim   VARCHAR(10),
  vl_teto_inicial      NUMERIC(18,2) NOT NULL,
  vl_aditivo_1         NUMERIC(18,2) NOT NULL DEFAULT 0,
  vl_aditivo_2         NUMERIC(18,2) NOT NULL DEFAULT 0,
  -- Saldo consolidado inicial. Não é recalculado a cada aditivo.
  vl_saldo_calculado   NUMERIC(18,2) NOT NULL,
  -- Suspensão, retomada, encerramento e aditivo ficam neste texto.
  ds_obs_juridica      TEXT         NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS tb_itens_lpu_origem (
  id_seq               BIGSERIAL    PRIMARY KEY,
  cd_contrato          VARCHAR(32)  NOT NULL,
  cd_item_servico      VARCHAR(32)  NOT NULL,
  vl_unitario          NUMERIC(18,4) NOT NULL,
  dt_inicio_vigencia   VARCHAR(10)  NOT NULL,
  -- Pode ficar NULL depois de um aditivo. A vigência resolve-se pela competência.
  dt_fim_vigencia      VARCHAR(10),
  nr_aditivo_origem    INTEGER      NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS tb_medicoes_campo (
  id_boletim           VARCHAR(32)  PRIMARY KEY,
  cd_contrato          VARCHAR(32)  NOT NULL,
  cd_item_servico      VARCHAR(32)  NOT NULL,
  dt_execucao_servico  VARCHAR(10)  NOT NULL,
  dt_aprovacao_campo   VARCHAR(10),
  qtd_medida           NUMERIC(18,4) NOT NULL,
  -- Percentual bruto. O BFF compara com 98% e não regrava este valor.
  pct_sla_atingido     NUMERIC(6,3)
);

CREATE TABLE IF NOT EXISTS tb_faturas_sap (
  -- Vários lançamentos podem compartilhar o mesmo nr_doc_miro.
  id_lancamento        VARCHAR(32)  PRIMARY KEY,
  nr_doc_miro          VARCHAR(32)  NOT NULL,
  cd_contrato          VARCHAR(32)  NOT NULL,
  id_boletim_ref       VARCHAR(32),
  tp_movimento         VARCHAR(20)  NOT NULL,
  dt_emissao_nf        VARCHAR(10)  NOT NULL,
  qtd_faturada         NUMERIC(18,4) NOT NULL,
  vl_unitario_cobrado  NUMERIC(18,4) NOT NULL,
  -- ESTORNO chega em valor absoluto (positivo).
  vl_total_movimento   NUMERIC(18,2) NOT NULL,
  CONSTRAINT ck_faturas_tp CHECK (tp_movimento IN ('FATURA', 'ESTORNO'))
);

CREATE TABLE IF NOT EXISTS tb_anexos_ged (
  id_anexo             VARCHAR(32)  PRIMARY KEY,
  cd_contrato          VARCHAR(32)  NOT NULL,
  tp_documento         VARCHAR(40)  NOT NULL,
  nm_arquivo           VARCHAR(255) NOT NULL,
  dt_upload            VARCHAR(10)  NOT NULL,
  -- Texto extraído de GED: dado NÃO confiável (prompt injection / XSS).
  conteudo_extraido_txt TEXT        NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_contratos_regional ON tb_contratos_mestre (cd_regional);
CREATE INDEX IF NOT EXISTS ix_lpu_contrato_item ON tb_itens_lpu_origem (cd_contrato, cd_item_servico);
CREATE INDEX IF NOT EXISTS ix_medicoes_contrato ON tb_medicoes_campo (cd_contrato);
CREATE INDEX IF NOT EXISTS ix_faturas_contrato ON tb_faturas_sap (cd_contrato, nr_doc_miro);
CREATE INDEX IF NOT EXISTS ix_faturas_boletim ON tb_faturas_sap (id_boletim_ref);
CREATE INDEX IF NOT EXISTS ix_anexos_contrato ON tb_anexos_ged (cd_contrato);

-- ---------------------------------------------------------------------------
-- Camada da aplicação
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS tb_usuarios (
  id_usuario           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  email                VARCHAR(255) NOT NULL UNIQUE,
  senha_hash           VARCHAR(255) NOT NULL,
  nm_usuario           VARCHAR(120) NOT NULL,
  cd_regional          VARCHAR(20)  NOT NULL,
  ds_papel             VARCHAR(20)  NOT NULL,
  CONSTRAINT ck_papel CHECK (ds_papel IN ('AUDITOR', 'SUPERVISOR'))
);

CREATE TABLE IF NOT EXISTS tb_contratos_consolidados (
  cd_contrato          VARCHAR(32)  NOT NULL,
  nr_versao            INTEGER      NOT NULL,
  cd_regional          VARCHAR(20)  NOT NULL,
  cd_categoria         VARCHAR(40)  NOT NULL,
  nm_fornecedor        VARCHAR(160) NOT NULL,
  ds_objeto            TEXT         NOT NULL,
  dt_inicio_vigencia   DATE         NOT NULL,
  dt_fim_vigencia      DATE,
  vl_teto_contratual   NUMERIC(18,2) NOT NULL,
  st_contrato          VARCHAR(20)  NOT NULL,
  -- true = veio da origem. false = cadastrado no cockpit. A origem não é alterada.
  fl_origem            BOOLEAN      NOT NULL DEFAULT FALSE,
  PRIMARY KEY (cd_contrato, nr_versao)
);

CREATE TABLE IF NOT EXISTS tb_excecoes_auditoria (
  id_excecao           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  id_contrato          VARCHAR(32)  NOT NULL,
  id_fatura            VARCHAR(32),
  id_medicao           VARCHAR(32),
  cd_regional          VARCHAR(20)  NOT NULL,
  tp_excecao           VARCHAR(40)  NOT NULL,
  ds_resumo            TEXT         NOT NULL,
  vl_calculado         NUMERIC(18,2) NOT NULL,
  vl_faturado_liquido  NUMERIC(18,2) NOT NULL,
  vl_divergencia       NUMERIC(18,2) NOT NULL,
  dt_competencia       DATE         NOT NULL,
  st_excecao           VARCHAR(20)  NOT NULL DEFAULT 'PENDENTE',
  dt_criacao           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_st_excecao CHECK (st_excecao IN ('PENDENTE', 'APROVADA', 'REJEITADA'))
);

CREATE TABLE IF NOT EXISTS tb_decisoes_humanas (
  id_decisao           UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  id_excecao           UUID         NOT NULL REFERENCES tb_excecoes_auditoria (id_excecao),
  ds_acao              VARCHAR(20)  NOT NULL,
  ds_categoria_motivo  VARCHAR(40),
  ds_comentario        TEXT,
  id_ator              UUID         NOT NULL,
  nm_ator              VARCHAR(120) NOT NULL,
  cd_regional          VARCHAR(20)  NOT NULL,
  dt_decisao           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  CONSTRAINT ck_acao CHECK (ds_acao IN ('APROVAR', 'REJEITAR'))
);

CREATE TABLE IF NOT EXISTS tb_audit_trail (
  id_evento            UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  id_ator              VARCHAR(64)  NOT NULL,
  cd_regional          VARCHAR(20)  NOT NULL,
  ds_acao              VARCHAR(40)  NOT NULL,
  ds_recurso           VARCHAR(80)  NOT NULL,
  id_recurso           VARCHAR(64)  NOT NULL,
  js_antes             JSONB,
  js_depois            JSONB,
  ds_motivo            TEXT,
  hmac_assinatura      VARCHAR(128) NOT NULL,
  dt_evento            TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_consolidados_regional
  ON tb_contratos_consolidados (cd_regional, cd_contrato);
CREATE INDEX IF NOT EXISTS ix_excecoes_regional_status
  ON tb_excecoes_auditoria (cd_regional, st_excecao, dt_competencia DESC);
CREATE INDEX IF NOT EXISTS ix_decisoes_excecao ON tb_decisoes_humanas (id_excecao);
CREATE INDEX IF NOT EXISTS ix_audit_recurso ON tb_audit_trail (ds_recurso, id_recurso, dt_evento DESC);

-- Track A: saldo auditável e extração de GED com aprovação humana.
-- A origem continua somente leitura. Estas tabelas pertencem à aplicação.

CREATE TABLE IF NOT EXISTS tb_saldos_contrato (
  cd_contrato          VARCHAR(32)  NOT NULL,
  dt_referencia        DATE         NOT NULL,
  vl_teto              NUMERIC(18,2) NOT NULL,
  vl_consumido         NUMERIC(18,2) NOT NULL,
  vl_saldo             NUMERIC(18,2) NOT NULL,
  dt_calculo           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  PRIMARY KEY (cd_contrato, dt_referencia)
);

CREATE TABLE IF NOT EXISTS tb_extracoes_ged (
  id_extracao          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  cd_contrato          VARCHAR(32)  NOT NULL,
  id_anexo             VARCHAR(32),
  ds_hash_origem       VARCHAR(64)  NOT NULL,
  js_extraido          JSONB        NOT NULL,
  st_extracao          VARCHAR(20)  NOT NULL DEFAULT 'PENDENTE',
  ds_erro              TEXT,
  fl_fallback_mock     BOOLEAN      NOT NULL DEFAULT FALSE,
  dt_extracao          TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  id_ator_decisao      UUID,
  dt_decisao           TIMESTAMPTZ,
  CONSTRAINT ck_st_extracao CHECK (st_extracao IN ('PENDENTE', 'APROVADA', 'REJEITADA', 'FALHA')),
  CONSTRAINT uq_extracao_hash UNIQUE (cd_contrato, ds_hash_origem)
);

CREATE INDEX IF NOT EXISTS ix_extracoes_contrato
  ON tb_extracoes_ged (cd_contrato, st_extracao, dt_extracao DESC);
