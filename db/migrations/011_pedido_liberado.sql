-- Migration 011: pedido liberado pela fábrica (anotação de logística)
-- Data: 2026-12-12
-- Executar depois da 010:
--   psql $DATABASE_URL -f db/migrations/011_pedido_liberado.sql
-- Idempotente. Nenhum pedido existente muda: todos ficam como não liberados (liberado_em nulo).
--
-- "Liberado" é a anotação de que a fábrica liberou o pedido para entrega; os vendedores
-- a acompanham porque a produção costuma atrasar. A data de entrega combinada
-- (data_entrega) continua guardada, e liberado_em registra quando a fábrica liberou.

ALTER TABLE pedidos
  ADD COLUMN IF NOT EXISTS liberado_em TIMESTAMP,
  ADD COLUMN IF NOT EXISTS liberado_por INTEGER REFERENCES usuarios(id);

-- A lista ordena e filtra por "liberado e não entregue".
CREATE INDEX IF NOT EXISTS idx_pedidos_liberado_pendente
  ON pedidos (liberado_em) WHERE entregue = false AND liberado_em IS NOT NULL;
