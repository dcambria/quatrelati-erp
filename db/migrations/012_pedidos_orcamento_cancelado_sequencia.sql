-- Migração 012: colunas e tabela que o código já usa e que o banco do zero não criava.
-- Em produção o banco veio de um dump e já tem tudo isto; aqui tudo é idempotente
-- (IF NOT EXISTS / ON CONFLICT), então rodar sobre o banco de produção não altera nada.

-- Orçamentos e cancelamento (abas Orçamentos e Cancelados, rotas /cancelar, /reativar,
-- /converter-orcamento e criação de pedido)
ALTER TABLE pedidos
    ADD COLUMN IF NOT EXISTS is_orcamento BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS cancelado BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS motivo_cancelamento TEXT;

-- Sequencial do número do pedido por mês: chave "AAMM" para pedidos e "OAAMM" para orçamentos
CREATE TABLE IF NOT EXISTS pedido_sequencias (
    ano_mes VARCHAR(10) PRIMARY KEY,
    ultimo_sequencial INTEGER NOT NULL DEFAULT 0
);

-- Alinha o sequencial ao maior número já existente, para o próximo pedido não repetir número.
-- GREATEST só eleva: nunca reduz um sequencial que já está adiante.
INSERT INTO pedido_sequencias (ano_mes, ultimo_sequencial)
SELECT chave, MAX(seq) FROM (
    SELECT CASE WHEN numero_pedido LIKE 'O%' THEN left(numero_pedido, 5) ELSE left(numero_pedido, 4) END AS chave,
           CASE WHEN numero_pedido LIKE 'O%' THEN substr(numero_pedido, 6)::int ELSE substr(numero_pedido, 5)::int END AS seq
    FROM pedidos
    WHERE numero_pedido ~ '^O?[0-9]{4}[0-9]+$'
) s
GROUP BY chave
ON CONFLICT (ano_mes) DO UPDATE
    SET ultimo_sequencial = GREATEST(pedido_sequencias.ultimo_sequencial, EXCLUDED.ultimo_sequencial);

CREATE INDEX IF NOT EXISTS idx_pedidos_cancelado ON pedidos (cancelado) WHERE cancelado = true;
CREATE INDEX IF NOT EXISTS idx_pedidos_orcamento ON pedidos (is_orcamento) WHERE is_orcamento = true;
