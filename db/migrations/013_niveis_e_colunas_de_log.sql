-- Migração 013: o que o código usa e o banco do zero não criava (achado pelo smoke real, 16/12/2026).
-- Comparação com o esquema de produção (pg_dump --schema-only de 16/12/2026) e com o código:
--   * activity_logs.country: o INSERT do log de atividades grava nela; sem a coluna o erro era
--     engolido e nenhuma atividade ficava registrada;
--   * error_logs: attempted_email, country, request_method e request_url (errorLog.js);
--   * usuarios_nivel_check: aceitava só superadmin, admin e user, mas a tela de Usuários, a
--     validação e o padrão de criação usam vendedor e visualizador. Em produção (nível
--     superadmin 1, admin 2) criar um vendedor falhava no banco.
-- Idempotente. Em produção as colunas já existem (IF NOT EXISTS não muda nada); a única mudança
-- real lá é alargar a restrição de nível, que só PERMITE valores novos e não altera linha alguma.

ALTER TABLE activity_logs ADD COLUMN IF NOT EXISTS country VARCHAR(5);

ALTER TABLE error_logs
    ADD COLUMN IF NOT EXISTS attempted_email VARCHAR(255),
    ADD COLUMN IF NOT EXISTS country VARCHAR(2),
    ADD COLUMN IF NOT EXISTS request_method VARCHAR(10),
    ADD COLUMN IF NOT EXISTS request_url VARCHAR(500);

ALTER TABLE usuarios DROP CONSTRAINT IF EXISTS usuarios_nivel_check;
ALTER TABLE usuarios ADD CONSTRAINT usuarios_nivel_check
    CHECK (nivel IN ('superadmin', 'admin', 'vendedor', 'visualizador', 'user'));
