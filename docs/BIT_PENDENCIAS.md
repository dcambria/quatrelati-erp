# BIT_PENDENCIAS — fila única do quatrelati-erp

> **Documento interno · Bureau de Tecnologia (BIT BPO) · criado em 2026-12-10 · Autoria: Daniel Cambría**
>
> **Arquivo padrão BIT**, sempre em `docs/`. É a fila do ERP de pedidos do Laticínio Quatrelati e o
> espelho do ClickUp por regra da casa.
>
> **Parâmetros ClickUp deste projeto** — as skills leem daqui, nunca de valores embutidos:
> lista **`1400510000006918`** (`erp-quatrelati`, workspace 3035595) · **tags de gate: nenhuma por
> enquanto** · campos: `BP · AI Documento` (text) `f4aedfdb-a43a-4892-b307-5d8024a9f47a` ·
> `BP · AI Plano` (text) `85349523-2ef8-4408-a668-3e4de37fc78c` · `BP · AI Spec` (checkbox)
> `7b19276e-1b48-44d7-a445-e214e1e3300b` · statuses: `backlog` · `pausado` · `pronto para iniciar` ·
> `em andamento` · `concluído` (padrão Apps). Papéis e IDs do time: `BIT_PAPEIS_DO_TIME.md`.
>
> **Tudo acima foi verificado na API em 2026-12-10**, não inferido: os cinco statuses vieram de
> `get_list` depois de o Daniel remover `revisão solicitada` da lista; os IDs dos campos são os do
> workspace, iguais aos do `bit-infra`.
>
> **A regra da casa:** o conteúdo da pendência vive **aqui**, em Markdown versionado; o ClickUp é a
> projeção operacional. Ao resolver: marcar `[x]` e mover para "Resolvidas" com a prova, nunca
> apagar a linha. Linha nova nasce por `/bit-pendencias:nova`.

> **Legenda dos marcadores** — `[ ]` backlog · `[>]` pronto para iniciar ·
> `[/]` em andamento · `[-]` pausado · `[x]` concluído.
>
> **Tipos de tarefa** — `Decisão` · `Obra` · `Operação`.
>
> **Cliente e horas** — card de cliente declara `**Cliente: <slug> · Escopo: dentro|fora|recorrente**`
> e recebe as tags `cliente:<slug>` e `escopo:<valor>`; toda linha que fecha declara as horas
> consumidas (`· Consumido: 2h30`), que o sync grava como registro de tempo do card.

**Última atualização:** 10 de dezembro de 2026

## Login pelo bit-auth

Plano aprovado pelo Daniel em 10/12/2026 (plano de trabalho em `docs/plano-login-bit-auth.md`). Sessão no servidor (Postgres) com cookie HttpOnly; vínculo pelo `sub`;
`nivel` e `is_vendedor` seguem locais. As ondas vão em ordem: cada uma depende da anterior.

## Abertas

- [/] **1 · Login pelo bit-auth, onda A: fundação (`.npmrc`, Dockerfile com segredo de build, módulo do SDK e migração)**
      Instalar o `@bureau/auth-rp` 0.1.0 do índice privado, criar o módulo único que monta o `ClienteBitAuth`
      (configuração por ambiente, `armazenamento` e `registroDeJti` em Postgres) e a migração com
      `usuarios.bit_auth_sub` (UNIQUE), `sessoes_bitauth`, o registro do fluxo e o dos `jti`. O
      `.npmrc` versionado leva só `${NPM_TOKEN_BUREAU}`; o Dockerfile do backend instala com
      `RUN --mount=type=secret,id=npm_token_bureau`. O build no `cambrasair` é por `docker compose build`.
      Em uma frase: O backend ganha o SDK do bit-auth e as tabelas que ele precisa, sem mudar o login ainda.
      Decisão pedida: Só executar.
      Se nada for feito: O ERP segue com senha local e link mágico, e o parâmetro de trust proxy corrigido não basta contra o abuso do login.
      O que muda: `backend/package.json`, `.npmrc`, `backend/Dockerfile`, módulo novo em `backend/src/`, migração em `db/migrations/`.
      Feito quando: `npm test` passa com IdP falso; `docker compose build` no `cambrasair` instala o pacote e o token não aparece no `docker history`.
      Origem do prazo: escalonado a partir do prazo da pendência 58 do bit-infra (17/12/2026, remarcado pelo Daniel em 10/12/2026); A–C cabem antes dele.
      Perguntas abertas: nenhuma.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 3h · Prazo: 2026-12-14**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 2 · Confiança: alta**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhh725>

- [/] **2 · Login pelo bit-auth, onda B: rotas `entrar`, `callback`, `sair`, `backchannel-logout`, vínculo pelo `sub` e sessão no servidor**
      `GET /api/auth/entrar`, `GET /api/auth/callback` (query crua), `POST /api/auth/sair` (encerrar e
      redirecionar ao `montarLogout`), `POST /api/auth/backchannel-logout`; o `authMiddleware` passa a ler
      o cookie, revalidar a sessão (só `revogada` derruba; `indeterminada` nunca) e popular `req.userId`,
      `req.userEmail`, `req.userNivel`. Vínculo: acha por `sub`; no primeiro login casa pelo e-mail só com
      `email_verified === true` (booleano estrito, G4); sem usuário local, 403. Login antigo atrás de
      `AUTH_LEGACY=1`. Inclui a correção de `backend/src/routes/dashboard.js:415` (`u.nivel = 'vendedor'`
      para `u.is_vendedor = true`) e a conferência de `AuthContext.js:85`.
      Em uma frase: O backend autentica pelo bit-auth, com o login antigo ainda disponível por flag.
      Decisão pedida: Só executar.
      Se nada for feito: Não há login pelo bit-auth, e o quadro de vendas do painel sai vazio quando o Wilson virar admin.
      O que muda: `backend/src/routes/auth.js`, `backend/src/middleware/auth.js`, `backend/src/routes/dashboard.js`, testes.
      Feito quando: testes de integração passam com IdP falso (login, callback com `state` errado, `email_verified` falso, back-channel, `indeterminada` mantém a sessão); o quadro de vendas lista o Wilson.
      Origem do prazo: escalonado a partir do prazo da pendência 58 do bit-infra (17/12/2026); depende da onda A.
      Perguntas abertas: nenhuma.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 8h · Prazo: 2026-12-15**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: médio**
      ClickUp: <https://app.clickup.com/t/17tr6jhh726>

- [ ] **3 · Login pelo bit-auth, onda C: frontend sem tokens no `localStorage`**
      Tela de login vira o botão "Entrar com bit-auth" para `/api/auth/entrar`; `AuthContext.js` lê
      `/api/auth/me` e deixa de guardar `accessToken` e `refreshToken`; `api.js` segue com URL relativa
      `/api` e envia o cookie; o logout faz `POST /api/auth/sair` e navega para a URL devolvida (navegação
      de topo, nunca `fetch`). Sai o `FirstAccessModal` e os fluxos de senha, link mágico e WhatsApp.
      Em uma frase: A tela de login passa a levar ao bit-auth e o navegador não guarda mais tokens.
      Decisão pedida: Só executar.
      Se nada for feito: O backend novo existe, mas a tela continua pedindo senha local.
      O que muda: `frontend/app/(auth)/login/page.js`, `frontend/app/contexts/AuthContext.js`, `frontend/app/lib/api.js`, componentes de primeiro acesso.
      Feito quando: login e logout completam contra o IdP de teste; `localStorage` sem tokens; testes do frontend passam.
      Origem do prazo: escalonado a partir do prazo da pendência 58 do bit-infra (17/12/2026); depende da onda B.
      Perguntas abertas: nenhuma.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-16**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 2 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: médio**
      ClickUp: <https://app.clickup.com/t/17tr6jhh727>

- [ ] **4 · Login pelo bit-auth, onda D: corte em produção (lado do ERP)**
      Ajustar os usuários locais: Wilson `nivel = 'admin'` e `is_vendedor = true`; Fabricio novo
      (`fabricio@bureau-it.com`, `admin`, `is_vendedor = false`); Camille e Customer Care BIT BPO inativos,
      sem apagar. Pedir ao bit-infra o corte (pendência 58, card 17tr6jhh407: variáveis `BIT_AUTH_*`, dump
      manual antes da migração, deploy fora do horário comercial). Depois do deploy, avisar o bit-auth que
      `/api/auth/backchannel-logout` responde, para ele registrar a URI. Pré-condição: o Wilson verificar o
      e-mail pelo "esqueci minha senha" em `auth.bureau-it.com`. Depois do corte estável, remover `AUTH_LEGACY`,
      o código de senha local e as colunas `senha_hash` e `primeiro_acesso` em migração própria.
      Em uma frase: Daniel, Fabricio e Wilson passam a entrar pelo bit-auth em produção.
      Decisão pedida: Só executar, depois de o Wilson verificar o e-mail.
      Se nada for feito: O login por bit-auth fica pronto no código, sem ir ao ar.
      O que muda: usuários e migrações no banco de produção; o login de todos.
      Feito quando: os três entram pelo bit-auth em produção; `/api/auth/entrar` redireciona para `auth.bureau-it.com`; o log do `quatrelati-backend` sem erro; back-channel registrado.
      Origem do prazo: prazo da pendência 58 do bit-infra, remarcado pelo Daniel em 10/12/2026.
      Perguntas abertas: Camille e Customer Care BIT BPO ficam inativos, sem apagar: confirmar se o Daniel quer assim.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: operação · Estimativa: 2h · Prazo: 2026-12-17**
      **Impacto: 3 · Urgência: 3 · Tendência: 1 · Esforço: 2 · Confiança: média**
      **Espera: aprovação · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: alto**
      ClickUp: <https://app.clickup.com/t/17tr6jhh728>

## Resolvidas

- [x] **0 · `trust proxy` do backend em 1 salto** · PR #1 mesclada (`a541591`); em produção em 10/12/2026, com 32 logins forjados dando 30×401 e depois 429 · Consumido: 1h30
