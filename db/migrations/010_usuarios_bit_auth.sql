-- Migration 010: usuários que entram pelo bit-auth (Wilson e Fabricio)
-- Data: 2026-12-12
-- Executar no corte (pendência 58 do bit-infra), depois da 009:
--   psql $DATABASE_URL -f db/migrations/010_usuarios_bit_auth.sql
-- Idempotente. Não apaga nem inativa ninguém: Camille e Customer Care BIT BPO ficam
-- para um passo à parte, depois de o Daniel confirmar quem são (ver BIT_PENDENCIAS.md, linha 4).

-- A coluna já existe em produção (criada fora das migrações); a guarda cobre ambiente novo.
ALTER TABLE usuarios
  ADD COLUMN IF NOT EXISTS is_vendedor BOOLEAN DEFAULT false;

-- Wilson passa a admin e continua vendedor: o quadro de vendas lista por is_vendedor.
UPDATE usuarios
   SET nivel = 'admin', is_vendedor = true, updated_at = CURRENT_TIMESTAMP
 WHERE LOWER(email) = 'wilson@laticinioquatrelati.com.br';

-- Fabricio: conta nova, só pelo bit-auth. O senha_hash não é um hash bcrypt, então
-- nenhuma senha local confere com ele.
INSERT INTO usuarios (nome, email, senha_hash, nivel, ativo, is_vendedor, primeiro_acesso)
VALUES ('Fabricio', 'fabricio@bureau-it.com', '!sem-senha-local', 'admin', true, false, false)
ON CONFLICT (email) DO NOTHING;
