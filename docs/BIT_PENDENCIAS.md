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

- [/] **4 · Login pelo bit-auth, onda D: corte em produção (lado do ERP)**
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
      Preparado: `db/migrations/010_usuarios_bit_auth.sql` (Wilson admin e vendedor; Fabricio novo), aplicada com a 009 em Postgres 15 descartável, duas vezes, sem erro, e mesclada (PR #5). Camille e Customer Care BIT BPO já não existem: o Daniel as excluiu pelo app em 10/12/2026 (log 430 e 431), confirmado pelo bit-infra em consulta somente leitura; não há inativação a fazer.
      Feito em 12/12/2026, a pedido do Daniel: login antigo removido do código (senha, link mágico, WhatsApp, JWT, convite por e-mail, `seedPasswords`, `AUTH_LEGACY`). O Daniel autorizou o corte e o aviso ao bit-auth. As colunas `senha_hash` e `primeiro_acesso` e as tabelas `refresh_tokens` e `magic_links` saem em migração própria, depois do corte estável.
      Onde parou (12/12/2026, 04:50 GMT-3): corte feito pelo bit-infra em `9235c8b`; produção roda `61373a5` (PR #8, back-channel responde 400 em JSON). Provado: Daniel entrou (`/entrar` 302, `/callback` 302, `/me` 200) e saiu; `POST /api/auth/sair` 200, o IdP chamou `/api/auth/backchannel-logout` com 200 em 1,6 s e `sessoes_bitauth` ficou vazia; o bit-auth registrou a URI (card 17tr6jhh794). Falta: Fabricio entrar (conta `fabricio@bureau-it.com` existe, sem `bit_auth_sub` ainda) e Wilson verificar o e-mail em "esqueci minha senha" em `auth.bureau-it.com` e entrar (antes disso o login dá 403). Depois: pedir ao bit-infra consulta somente leitura de `usuarios.bit_auth_sub` e de `sessoes_bitauth`, fechar esta linha com a prova e atualizar o card 17tr6jhh728. Aberto à parte: o bit-infra viu o banco e o frontend reiniciarem às 04:15 GMT-3 sem comando dele; perguntei ao Daniel se foi ele.
      Perguntas abertas: nenhuma.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: operação · Estimativa: 2h · Prazo: 2026-12-17**
      **Impacto: 3 · Urgência: 3 · Tendência: 1 · Esforço: 2 · Confiança: média**
      **Espera: aprovação · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: alto**
      ClickUp: <https://app.clickup.com/t/17tr6jhh728>

## Resolvidas

- [x] **0 · `trust proxy` do backend em 1 salto** · PR #1 mesclada (`a541591`); em produção em 10/12/2026, com 32 logins forjados dando 30×401 e depois 429 · Consumido: 1h30
- [x] **1 · Login pelo bit-auth, onda A: fundação (`.npmrc`, Dockerfile com segredo de build, módulo do SDK e migração)** · PR #2 mesclada (`3b10b6e`); build de prova no cambrasair com o segredo `npm_token_bureau` saiu com código 0, `docker history` sem o token, `@bureau/auth-rp` 0.1.0 presente e sem `.npmrc` na imagem final · Consumido: 3h
- [x] **2 · Login pelo bit-auth, onda B: rotas `entrar`, `callback`, `sair`, `backchannel-logout`, vínculo pelo `sub` e sessão no servidor** · PR #3 mesclada (`4ee4530`); 494 testes passando com IdP falso (callback com state errado, `email_verified` falso, back-channel, `indeterminada` mantém a sessão) e o quadro de vendas lista por `is_vendedor`; sem rodar contra Postgres real nem contra o bit-auth, o que fica para o corte · Consumido: 5h
- [x] **3 · Login pelo bit-auth, onda C: frontend sem tokens no `localStorage`** · PR #4 mesclada (`ffd14b1`); `next build` passa, `localStorage` sem tokens, `FirstAccessModal` e link mágico removidos; o login e o logout contra o bit-auth de verdade ficam para o corte · Consumido: 3h
