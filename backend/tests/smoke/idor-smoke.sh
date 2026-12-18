#!/usr/bin/env bash
# Smoke do IDOR: Postgres descartável (init.sql + db/migrar.sh), backend de smoke em porta livre,
# verificações por HTTP real. Não usa o frontend nem a porta 3000. Derruba tudo ao sair.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/../../.." && pwd)"
CONT="qt-smoke-idor-$$"
livre() { python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])'; }
PG="$(livre)"; API="$(livre)"
limpar() { [ -n "${PID_API:-}" ] && kill "$PID_API" 2>/dev/null || true; docker rm -f "$CONT" >/dev/null 2>&1 || true; }
trap limpar EXIT
docker run -d --name "$CONT" -e POSTGRES_USER=quatrelati -e POSTGRES_PASSWORD=x -e POSTGRES_DB=quatrelati_pedidos -p "127.0.0.1:$PG:5432" postgres:15-alpine >/dev/null
for _ in $(seq 1 40); do docker exec "$CONT" psql -U quatrelati -d quatrelati_pedidos -c 'select 1' >/dev/null 2>&1 && break; sleep 1; done
sleep 2
docker exec -i "$CONT" psql -q -U quatrelati -d quatrelati_pedidos -v ON_ERROR_STOP=1 < "$RAIZ/db/init.sql" >/dev/null 2>&1
MIGRAR_DOCKER="$CONT" "$RAIZ/db/migrar.sh" >/dev/null
export DATABASE_URL="postgres://quatrelati:x@localhost:$PG/quatrelati_pedidos" PORT="$API" NODE_ENV=development SMOKE_BASE="http://localhost:$API"
( cd "$RAIZ/backend" && node tests/smoke/servidor-smoke.js >"${TMPDIR:-/tmp}/idor-smoke-api.log" 2>&1 ) & PID_API=$!
for _ in $(seq 1 30); do curl -s -o /dev/null "$SMOKE_BASE/api/auth/cabecalho/apps" && break; sleep 1; done
cd "$RAIZ/backend" && node tests/smoke/idor-smoke.js
