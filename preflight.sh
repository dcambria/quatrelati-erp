#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# O CI do quatrelati-erp, rodando nesta máquina. Rode antes de abrir ou
# atualizar uma PR e antes de qualquer deploy.
#
# Por que local: o GitHub Actions do Bureau é pago e já parou por limite de
# gasto; quando para, o CI não reprova, some. Em dezembro de 2026 o CI do ERP
# falhou em 81 de 82 execuções e as versões 1.8.0 a 1.9.2 saíram mesmo assim,
# porque ninguém conseguia distinguir o vermelho verdadeiro do ruído. O
# workflow ci.yml só chama este script.
#
# O que confere, do mais barato ao mais caro:
#   1. versão igual no backend, no frontend e no README
#   2. backend: lint e `npm test` (testes e limites de cobertura; a suíte tem 2 tentativas
#      extras por teste, por uma intermitência medida do supertest, ver backend/tests/setup.js)
#   3. banco: Postgres 15 descartável em Docker com init.sql + todas as
#      migrações, aplicadas duas vezes (têm de ser reaplicáveis), e os testes
#      de schema contra ele. NUNCA toca o banco de produção.
#   4. frontend: lint e build (em .next-preflight, sem pisar num `next dev`)
#   5. E2E simulados do Playwright (API simulada, sem login nem banco) contra o
#      build do passo 4
#
# Uso:  ./preflight.sh            tudo
#       (inclui o smoke do IDOR por HTTP real, backend/tests/smoke/idor-smoke.sh)
#       ./preflight.sh --rapido   só 1 e 2 (sem Docker, sem build do frontend)
# ---------------------------------------------------------------------------
set -uo pipefail

ROOT="$(cd -P "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

RAPIDO=0
[[ "${1:-}" == "--rapido" ]] && RAPIDO=1

# Specs que simulam a API (page.route) e por isso não pedem login nem banco.
E2E_SPECS=(
  tests/menu-usuario.spec.js
  tests/assinatura-bureau.spec.js
  tests/mini-app-equipe.spec.js
  tests/relatar-problema.spec.js
  tests/pedidos-liberado.spec.js
  tests/datatable-tabelas.spec.js
)

falhas=()
passo() { printf '\n\033[1m▸ %s\033[0m\n' "$*"; }
falhou() { falhas+=("$1"); printf '✗ %s\n' "$1"; }

CONTAINER=""
SERVIDOR_PID=""
limpar() {
  [[ -n "$SERVIDOR_PID" ]] && kill "$SERVIDOR_PID" 2>/dev/null
  [[ -n "$CONTAINER" ]] && docker rm -f "$CONTAINER" >/dev/null 2>&1
  return 0
}
trap limpar EXIT

porta_livre() {
  python3 - <<'PY'
import socket
s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()
PY
}

# ---------------------------------------------------------------- 1. versão
passo "versão igual no backend, no frontend e no README"
V_BACK="$(node -p "require('./backend/package.json').version")"
V_FRONT="$(node -p "require('./frontend/package.json').version")"
if [[ "$V_BACK" == "$V_FRONT" ]] && grep -q "^\*\*Versao:\*\* $V_BACK" README.md; then
  echo "✔ $V_BACK"
else
  falhou "versão diverge: backend $V_BACK, frontend $V_FRONT, README \"$(grep -m1 '^\*\*Versao:\*\*' README.md)\""
fi

# ---------------------------------------------------------------- 2. backend
passo "backend: dependências, lint e testes (com limites de cobertura)"
if (cd backend && npm ci --no-audit --no-fund >/dev/null 2>&1); then
  (cd backend && npm run lint) || falhou "lint do backend"
  (cd backend && DATABASE_URL=postgresql://test:test@localhost:5432/quatrelati_test \
     JWT_SECRET=test-jwt-secret-for-ci JWT_REFRESH_SECRET=test-refresh-secret-for-ci \
     npm test -- --silent) || falhou "testes do backend (ou limite de cobertura)"
else
  falhou "npm ci do backend (o @bureau/auth-rp vem do registry do Bureau: confira o login/token do npm)"
fi

if [[ $RAPIDO -eq 1 ]]; then
  passo "modo --rapido: banco, build e E2E ficaram de fora"
else
  # ------------------------------------------------------------- 3. banco
  passo "banco: init.sql + migrações duas vezes + testes de schema (Postgres descartável)"
  if ! docker info >/dev/null 2>&1; then
    falhou "Docker não está rodando (o passo do banco não pode ser pulado em silêncio)"
  else
    CONTAINER="qt-preflight-$$"
    docker run -d --name "$CONTAINER" -e POSTGRES_USER=quatrelati -e POSTGRES_PASSWORD=x \
      -e POSTGRES_DB=quatrelati_pedidos -p 127.0.0.1::5432 postgres:15-alpine >/dev/null \
      || falhou "não subiu o Postgres descartável"
    ok=0
    for _ in $(seq 1 30); do
      docker exec "$CONTAINER" pg_isready -U quatrelati -d quatrelati_pedidos >/dev/null 2>&1 && { ok=1; break; }
      sleep 1
    done
    # pg_isready responde antes de o entrypoint terminar de criar o banco; confirma com uma consulta
    [[ $ok -eq 1 ]] && sleep 2
    if [[ $ok -eq 1 ]]; then
      psql_in() { docker exec -i "$CONTAINER" psql -q -U quatrelati -d quatrelati_pedidos -v ON_ERROR_STOP=1 >/dev/null; }
      sql_ok=1
      psql_in < db/init.sql || { falhou "db/init.sql"; sql_ok=0; }
      # db/migrar.sh registra cada migração em schema_migrations; a segunda passada tem de achar tudo aplicado
      export MIGRAR_DOCKER="$CONTAINER"
      db/migrar.sh >/dev/null || { falhou "db/migrar.sh (1a passada)"; sql_ok=0; }
      [[ "$(db/migrar.sh 2>&1 | tail -1)" == "0 migração(ões) aplicada(s)" ]] \
        || { falhou "db/migrar.sh reaplicou migração na 2a passada"; sql_ok=0; }
      db/migrar.sh --status 2>&1 | grep -q PENDENTE && { falhou "migração pendente depois de aplicar"; sql_ok=0; }
      if [[ $sql_ok -eq 1 ]]; then
        PORTA="$(docker port "$CONTAINER" 5432/tcp | head -1 | sed 's/.*://')"
        (cd backend && DATABASE_URL="postgres://quatrelati:x@127.0.0.1:$PORTA/quatrelati_pedidos" \
           npm run test:schema -- --silent) || falhou "testes de schema"
      fi
    else
      falhou "o Postgres descartável não ficou pronto"
    fi
  fi

  # ------------------------------------------------------------ 4. frontend
  passo "smoke do IDOR: backend real por HTTP, dois vendedores, visualizador e admin (Postgres descartável)"
  backend/tests/smoke/idor-smoke.sh || falhou "smoke do IDOR"

  passo "frontend: dependências, lint e build"
  if (cd frontend && npm ci --no-audit --no-fund >/dev/null 2>&1); then
    (cd frontend && npm run lint) || falhou "lint do frontend"
    if (cd frontend && NEXT_DIST_DIR=.next-preflight NEXT_PUBLIC_API_URL=http://localhost:3001/api npm run build); then
      # ------------------------------------------------------------ 5. E2E
      passo "E2E simulados (Playwright) contra o build"
      PORTA_WEB="$(porta_livre)"
      (cd frontend && NEXT_DIST_DIR=.next-preflight exec node node_modules/next/dist/bin/next start -p "$PORTA_WEB" >/dev/null 2>&1) &
      SERVIDOR_PID=$!
      for _ in $(seq 1 30); do
        curl -s -o /dev/null "http://localhost:$PORTA_WEB/login" && break
        sleep 1
      done
      # Usa o Google Chrome instalado quando há; senão baixa o Chromium do Playwright
      if [[ -d "/Applications/Google Chrome.app" || -x "$(command -v google-chrome 2>/dev/null)" ]]; then
        export PLAYWRIGHT_CHANNEL=chrome
      else
        (cd frontend && npx playwright install chromium >/dev/null 2>&1) || falhou "instalar o Chromium do Playwright"
      fi
      (cd frontend && BASE_URL="http://localhost:$PORTA_WEB" npx playwright test "${E2E_SPECS[@]}" --retries=0 --reporter=line) \
        || falhou "E2E simulados"
    else
      falhou "build do frontend"
    fi
  else
    falhou "npm ci do frontend"
  fi
fi

echo
if [[ ${#falhas[@]} -gt 0 ]]; then
  printf '\033[1;31mPREFLIGHT FALHOU (%d):\033[0m\n' "${#falhas[@]}"
  printf '  - %s\n' "${falhas[@]}"
  exit 1
fi
printf '\033[1;32mpreflight ok\033[0m\n'
