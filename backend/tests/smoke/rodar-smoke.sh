#!/usr/bin/env bash
# =====================================================
# Smoke de ponta a ponta: Postgres real + backend real + frontend real + navegador
# Uso: backend/tests/smoke/rodar-smoke.sh   (da raiz do repositório)
# Sobe tudo descartável, roda o Playwright sem simulação e derruba tudo ao sair.
# =====================================================
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../../.." && pwd)"
CONT=qt-smoke-e2e; PG=55433; API=3099; WEB=3000
PSQL() { docker exec -i "$CONT" psql -U quatrelati -d quatrelati_pedidos -v ON_ERROR_STOP=1 -q "$@"; }
limpar() { [ -n "${PID_API:-}" ] && kill "$PID_API" 2>/dev/null || true; [ -n "${PID_WEB:-}" ] && kill "$PID_WEB" 2>/dev/null || true; docker rm -f "$CONT" >/dev/null 2>&1 || true; }
trap limpar EXIT

docker rm -f "$CONT" >/dev/null 2>&1 || true
docker run -d --name "$CONT" -e POSTGRES_USER=quatrelati -e POSTGRES_PASSWORD=x -e POSTGRES_DB=quatrelati_pedidos -p "$PG":5432 postgres:15-alpine >/dev/null
until docker exec "$CONT" pg_isready -U quatrelati >/dev/null 2>&1; do sleep 1; done; sleep 2
PSQL < "$RAIZ/db/init.sql" >/dev/null 2>&1
for f in "$RAIZ"/db/migrations/*.sql; do PSQL < "$f" >/dev/null 2>&1; done
# Três pessoas de níveis diferentes (ids 9001 a 9003) e pedidos novos, ao lado dos de exemplo
PSQL <<'SQL' >/dev/null
INSERT INTO usuarios (id, nome, email, senha_hash, nivel, is_vendedor, pode_visualizar_todos, ativo) VALUES
 (9001,'Smoke Admin','admin@smoke.test','x','admin',false,true,true),
 (9002,'Smoke Vendedor','vendedor@smoke.test','x','vendedor',true,true,true),
 (9003,'Smoke Visualizador','visualizador@smoke.test','x','visualizador',false,true,true);
SQL

export DATABASE_URL="postgres://quatrelati:x@localhost:$PG/quatrelati_pedidos" PORT="$API" NODE_ENV=development
( cd "$RAIZ/backend" && node tests/smoke/servidor-smoke.js >/tmp/smoke-api.log 2>&1 ) & PID_API=$!
( cd "$RAIZ/frontend" && NEXT_PUBLIC_API_URL="http://localhost:$API/api" npx next dev -p "$WEB" >/tmp/smoke-web.log 2>&1 ) & PID_WEB=$!
for i in $(seq 1 60); do curl -s "http://localhost:$API/api/auth/cabecalho/apps" >/dev/null 2>&1 && curl -s -o /dev/null "http://localhost:$WEB/login" && break; sleep 1; done

cd "$RAIZ/frontend"
SMOKE_DATABASE_URL="$DATABASE_URL" npx playwright test tests/smoke-real-liberado-impressao.spec.js --reporter=line --workers=1 --retries=0 "$@"
