# Chat da equipe contra o painel real do bit-intercom (teste local)

O painel simulado de `frontend/tests/mini-app-equipe.spec.js` deixou passar a rolagem lateral da 1.12.0:
ele não tinha a largura mínima de 320 px do painel verdadeiro. O spec
`frontend/tests/mini-app-painel-real.spec.js` mede o painel real, rodado à mão (não entra no
`preflight.sh`). Receita conferida em 24/12/2026 com o bit-intercom 0.49.0; a base é a que a sessão
do bit-intercom passou, com as correções que a execução pediu.

## O que o spec mede

`scrollWidth <= clientWidth` na página do ERP e no documento do quadro, na lista, em menções, numa
conversa (canal de nome de 64 caracteres), na busca e na moldura de Nova conversa, em 6 telas
(1440x900, 1280x720, 1024x600, 820x700, 390x844, 360x640) e nos dois temas, com barras de rolagem
clássicas sempre visíveis e o contador em 99+. Confere também que o painel nasce fechado, que cabe
na janela e que a moldura tem um X só.

## Subir o bit-intercom local (sem escrever no repositório dele)

```bash
S=<scratchpad>; V=/Users/dcambria/bit-apps/bit-intercom/backend/.venv/bin
mkdir -p $S/bi $S/anexos && git -C /Users/dcambria/bit-apps/bit-intercom archive main | tar -x -C $S/bi
docker exec bit-intercom-dev-postgres-1 createdb -U intercom bit_intercom_erp   # Postgres 5470 e Redis 6370 do dev
```

`$S/bi/backend/.env` (parte do bloco do README do bit-intercom, com estas trocas):

```
INTERCOM_BANCO_URL=postgresql+asyncpg://intercom:intercom@127.0.0.1:5470/bit_intercom_erp
INTERCOM_REDIS_URL=redis://127.0.0.1:6370/7
INTERCOM_URL_PUBLICA=http://localhost:8371
INTERCOM_LOGIN_DEV=1
INTERCOM_MINI_ORIGENS_EMBUTIDAS=http://localhost:3918,http://127.0.0.1:3918
INTERCOM_EQUIPE_SINCRONIA_SEGUNDOS=0
INTERCOM_DIR_ANEXOS=<$S/anexos>
BIT_AUTH_TENANT_ID_EQUIPE=tenant-de-teste-local
# mais INTERCOM_CHAVE_SESSAO, INTERCOM_CHAVE_CIFRA (Fernet), INTERCOM_ATUALIZACAO_CHAVE e BIT_AUTH_ISSUER, como no README
```

Armadilhas que a receita original não dizia:

- A migração 0038 lê `BIT_AUTH_TENANT_ID_EQUIPE` **do ambiente do processo**, não do `.env`:
  `BIT_AUTH_TENANT_ID_EQUIPE=tenant-de-teste-local $V/alembic upgrade heads` (cwd `$S/bi/backend`).
- Uma migração que falha deixa o banco pela metade. Refazer: `dropdb --force` + `createdb` + migrar.
- Painel: `cd $S/bi/painel && npm ci && npm run build` (só o build serve a `/mini` com o `frame-ancestors`).
- Servidor: `$V/uvicorn app.main:criar_app --factory --port 8371` (cwd `$S/bi/backend`).

## Token, pessoa e dados

```bash
B=http://localhost:8371
curl -c adm.jar "$B/auth/dev-login?email=admin@exemplo.com&papeis=intercom-admin"
curl -b adm.jar -H "Origin: $B" -H 'Content-Type: application/json' \
  -d '{"nome":"ERP local","escopos":["internal:mini-por-pessoa"]}' $B/api/v1/admin/tokens > tok.json
python deploy/carga/povoar.py --url $B --mensagens 1500 --visitantes 0    # do retrato, com o venv do bit-intercom
```

- O seed **não é idempotente** (rodar duas vezes dá 409 `nome_em_uso`) e, com a máquina carregada, o
  servidor local pode estourar `statement timeout`. Se o seed cair no meio, zere o banco e refaça, ou
  complete com mensagens avulsas.
- Ele não cria canal de nome comprido nem garante 99+: como `pessoa02`, poste ~140 mensagens em
  `geral` (uma a cada 20 mencionando a `pessoa01`) e crie com `POST /api/v1/canais` um canal público
  de 64 caracteres. O sub de teste é `dev:pessoa01@carga.local`.

## Rodar

Com o ERP da branch servido na 3918 (`NEXT_DIST_DIR=.next-preflight next start -p 3918`, depois de
`npm run build`):

```bash
cd frontend
INTERCOM_LOCAL=http://localhost:8371 INTERCOM_LOCAL_TOKEN_ARQUIVO=<tok.json> \
CAPTURA_REAL=<prefixo das capturas> PLAYWRIGHT_CHANNEL=chrome BASE_URL=http://localhost:3918 \
npx playwright test tests/mini-app-painel-real.spec.js --reporter=line
```

Cada teste pede um bilhete novo e real (vale 60 s e uma troca), então rode sem `--workers` extras.

Detalhes do spec que custaram a achar:

- `page.route('**/api/**')` interceptava as chamadas do próprio painel a `localhost:8371/api/v1/...`
  e respondia `{}`: o painel mostrava "O chat não pôde ser aberto neste quadro". O spec só mocka a API
  do ERP (origem diferente da do bit-intercom).
- O headless do Playwright esconde as barras de rolagem (`--hide-scrollbars`); o spec desliga isso
  (`ignoreDefaultArgs`) para medir com as barras de 15 px do macOS.
