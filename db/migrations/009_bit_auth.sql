-- Migration 009: login pelo bit-auth (@bureau/auth-rp)
-- Data: 2026-12-10
-- Executar: psql $DATABASE_URL -f db/migrations/009_bit_auth.sql
-- Aditiva e idempotente: nada do login atual é tocado.

-- Chave estável da pessoa no bit-auth (claim `sub`). Gravada no primeiro vínculo.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS bit_auth_sub VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_bit_auth_sub
  ON usuarios (bit_auth_sub)
  WHERE bit_auth_sub IS NOT NULL;

-- Registro do fluxo de login (state, nonce, verifier): guardar e consumir atômico.
CREATE TABLE IF NOT EXISTS bit_auth_fluxo (
  chave      TEXT PRIMARY KEY,
  valor      TEXT NOT NULL,
  expira_em  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bit_auth_fluxo_expira ON bit_auth_fluxo (expira_em);

-- Anti-replay do logout_token (back-channel): um jti só vale uma vez.
CREATE TABLE IF NOT EXISTS bit_auth_jti (
  jti        TEXT PRIMARY KEY,
  expira_em  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bit_auth_jti_expira ON bit_auth_jti (expira_em);

-- Sessão no servidor: o navegador só leva o id num cookie HttpOnly.
CREATE TABLE IF NOT EXISTS sessoes_bitauth (
  id                    TEXT PRIMARY KEY,
  usuario_id            INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  sub                   VARCHAR(255) NOT NULL,
  sid                   VARCHAR(255),
  dados                 TEXT NOT NULL,           -- Sessao do SDK serializada (tokens)
  iniciada_em           BIGINT NOT NULL,         -- epoch, segundos
  ultima_atividade_em   BIGINT NOT NULL,
  ultima_revalidacao    BIGINT,
  criada_em             TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessoes_bitauth_sub ON sessoes_bitauth (sub);
CREATE INDEX IF NOT EXISTS idx_sessoes_bitauth_sid ON sessoes_bitauth (sid) WHERE sid IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sessoes_bitauth_usuario ON sessoes_bitauth (usuario_id);

DO $$ BEGIN RAISE NOTICE 'Migration 009 aplicada: bit_auth_sub + fluxo + jti + sessoes_bitauth'; END $$;
