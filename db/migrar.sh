#!/usr/bin/env bash
# Aplica as migrações de db/migrations/ que ainda não rodaram e registra cada uma em
# schema_migrations (versão, checksum, data). Cada arquivo roda numa transação só: se falha,
# nada dele fica e nada é registrado.
#
#   db/migrar.sh                      aplica as pendentes
#   db/migrar.sh --status             lista aplicadas e pendentes, sem alterar nada
#   db/migrar.sh --baseline           marca TODAS como aplicadas sem executar (banco que já as
#                                     recebeu à mão, como a produção); uso único
#
# Conexão: DATABASE_URL, ou MIGRAR_DOCKER=<container> (usa o usuário e o banco de
# MIGRAR_DB_USER / MIGRAR_DB_NAME, padrão quatrelati / quatrelati_pedidos).
# Arquivo já aplicado e editado depois sai como aviso (checksum diferente), nunca reaplica:
# mudança nova é migração nova.
set -uo pipefail
RAIZ="$(cd "$(dirname "$0")" && pwd)"
MODO="aplicar"
case "${1:-}" in --status) MODO="status" ;; --baseline) MODO="baseline" ;; "") ;; *) echo "uso: $0 [--status|--baseline]" >&2; exit 2 ;; esac

psql_run() {  # lê SQL do stdin
  if [[ -n "${MIGRAR_DOCKER:-}" ]]; then
    docker exec -i -e PGOPTIONS="-c client_min_messages=warning" "$MIGRAR_DOCKER" psql -q -X -U "${MIGRAR_DB_USER:-quatrelati}" -d "${MIGRAR_DB_NAME:-quatrelati_pedidos}" -v ON_ERROR_STOP=1 "$@"
  elif [[ -n "${DATABASE_URL:-}" ]]; then
    PGOPTIONS="-c client_min_messages=warning" psql -q -X "$DATABASE_URL" -v ON_ERROR_STOP=1 "$@"
  else
    echo "defina DATABASE_URL ou MIGRAR_DOCKER" >&2; exit 2
  fi
}
consulta() { psql_run -t -A -c "$1"; }
soma() { shasum -a 256 "$1" | cut -d' ' -f1; }

if [[ "$MODO" == "status" ]]; then
  # leitura pura: sem a tabela, nada foi registrado e nada é criado
  [[ "$(consulta "SELECT to_regclass('schema_migrations') IS NOT NULL")" == "t" ]] || SEM_TABELA=1
fi
[[ -n "${SEM_TABELA:-}" ]] || psql_run <<'SQL' || exit 1
CREATE TABLE IF NOT EXISTS schema_migrations (
    versao      VARCHAR(255) PRIMARY KEY,
    checksum    CHAR(64)     NOT NULL,
    aplicada_em TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
SQL

aplicadas=""
[[ -n "${SEM_TABELA:-}" ]] || aplicadas="$(consulta "SELECT versao || '|' || checksum FROM schema_migrations")" || exit 1
rc=0; n=0
for f in "$RAIZ"/migrations/*.sql; do
  v="$(basename "$f" .sql)"; s="$(soma "$f")"
  reg="$(grep -F "$v|" <<<"$aplicadas" | head -1 || true)"
  if [[ -n "$reg" ]]; then
    [[ "${reg#*|}" != "$s" ]] && echo "AVISO  $v foi editada depois de aplicada (checksum difere); não será reaplicada" >&2
    [[ "$MODO" == "status" ]] && echo "aplicada   $v"
    continue
  fi
  case "$MODO" in
    status)   echo "PENDENTE   $v"; n=$((n+1)) ;;
    baseline) consulta "INSERT INTO schema_migrations (versao, checksum) VALUES ('$v', '$s')" >/dev/null || exit 1
              echo "baseline   $v"; n=$((n+1)) ;;
    aplicar)  if { echo "BEGIN;"; cat "$f"; echo; echo "INSERT INTO schema_migrations (versao, checksum) VALUES ('$v', '$s');"; echo "COMMIT;"; } | psql_run >/dev/null; then
                echo "aplicada   $v"; n=$((n+1))
              else
                echo "FALHOU     $v (transação desfeita; as seguintes não rodam)" >&2; rc=1; break
              fi ;;
  esac
done
case "$MODO" in aplicar) rot="aplicada(s)";; baseline) rot="marcada(s) sem executar";; *) rot="pendente(s)";; esac
echo "$n migração(ões) $rot"
exit $rc
