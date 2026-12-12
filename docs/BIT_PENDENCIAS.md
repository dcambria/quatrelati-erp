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

- [/] **7 · Lançador "Seus apps" no cabeçalho do ERP (SDK do bit-auth)**
      Pedido do Daniel, relayado pela sessão bit-auth-31 em 12/12/2026, depois de ligar o reúso de sessão (SSO) do client
      `quatrelati-erp` em produção às 15:22 (GMT-3). O ERP não monta lançador próprio: usa o `@bureau/auth-rp` 0.2.0
      (hoje 0.1.0), que traz o Web Component `<bit-lancador>`, `carregarLancador` e `montarCabecalho`
      (`/Users/dcambria/bit-apps/bit-auth/sdk/typescript/README.md`, seção 10). Só o lançador; o menu do usuário
      (`<bit-menu-usuario>`) não entra.
      Em uma frase: quem usa o ERP passa a ver "Seus apps" no cabeçalho e abre os outros apps do Bureau sem digitar o endereço.
      Decisão pedida: Só executar.
      Se nada for feito: o ERP fica fora do lançador comum aos bit-apps e quem precisa de outro app tem de lembrar o endereço.
      O que muda: dependência `@bureau/auth-rp` 0.2.0, uma guarda em memória e quatro rotas em `/api/auth/cabecalho`, a leitura da lista no callback do login e o `<bit-lancador>` no cabeçalho do frontend; login, sessão e permissões intactos.
      Feito quando: depois de entrar pelo bit-auth em produção, o cabeçalho mostra "Seus apps" com os apps da pessoa; `/api/auth/cabecalho/apps` responde 401 sem sessão e `{"disponivel":true,...}` com sessão; o login segue funcionando com o bit-auth lento ou fora.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje").
      Perguntas abertas: nenhuma.
      Onde parou (12/12/2026): código pronto e commitado na branch `feat/lancador-apps` (`734d3b9` backend, `d3c29e0` frontend, versão 1.7.0), sem PR mesclado nem deploy. Provado com o SDK real: JS e CSS do componente 200, `/apps` 401 sem sessão e `{"disponivel":false,"apps":[]}` com sessão sem lista; no navegador, com API simulada, o painel abre com os apps da pessoa; 8 testes novos e lint e build sem erro. Falta: PR, merge, deploy pelo bit-infra e um login real em produção para ver a lista de verdade (depende do SSO ligado hoje às 15:22 e de o client ter apps na lista).
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 3h · Prazo: 2026-12-12**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 2 · Confiança: baixa**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: médio**
      ClickUp: <https://app.clickup.com/t/17tr6jhhktk>
- [-] **8 · Botão "Relatar problema" no ERP (contrato /relatos do bit-pendencias-agente)**
      Pedido do Daniel, relayado pela sessão bit-auth-31 em 12/12/2026: botão como o do servertools. Contrato em
      `/Users/dcambria/bit-apps/bit-servertools/docs/superpowers/specs/2026-10-07-relatos-painel-design.md` (seção
      Contrato: `POST /relatos` e `GET /relatos?relator=<sub>`, Bearer próprio do app) e cliente de referência em
      `/Users/dcambria/bit-apps/bit-servertools/web/lib/agente-relatos.js`. O token do app para `/relatos` vem da
      sessão do bit-pendencias-agente, que ainda não foi pedido; a execução depende dele.
      Em uma frase: quem usa o ERP relata um problema por um botão e o relato chega ao agente de pendências com o nome de quem relatou.
      Decisão pedida: Só executar, depois de o bit-pendencias-agente entregar o token do app.
      Se nada for feito: problemas do ERP continuam chegando por mensagem solta e sem registro com autoria.
      O que muda: um botão e um modal no frontend, uma rota no backend que repassa o relato ao agente com o token do app (que nunca vai ao navegador) e uma variável de ambiente nova no `.env.prod`; o resto do sistema intacto.
      Feito quando: um relato enviado pelo botão em produção aparece no bit-pendencias-agente com o `sub` do relator, e `GET /relatos?relator=<sub>` o devolve.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje"); pode atrasar por depender do token.
      Perguntas abertas: o contrato de `/relatos` ainda não foi lido por esta sessão; o token do app precisa ser pedido ao bit-pendencias-agente.
      Onde parou (12/12/2026): parada, esperando o token do app. Não há sessão interativa do bit-pendencias-agente aberta (só sessões Remote Control offline), então o pedido do token ainda não foi feito; o Daniel precisa abrir a sessão de lá ou pedir a abertura pela skill `/bit-pendencias:subsessao`. O contrato de `/relatos` também ainda não foi lido.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-12**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 2 · Confiança: baixa**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhktn>
- [/] **5 · DataTable único para as quatro tabelas do ERP**
      Pedido do Daniel em 12/12/2026 depois de revisar a UX/UI das tabelas no playground
      `docs/playground-tabelas.html`. Hoje há três estilos de cabeçalho e três paddings; Pedidos usa uma
      `<tr>` vazia como espaçador; Clientes divide cabeçalho e corpo em duas `<table>`; a ordenação não
      funciona por teclado. Escolhas aprovadas: zebra com divisória fina, padding confortável, status em
      selo, números tabulares à direita, barra com contagem e exportar CSV, seleção em lote com barra
      "N selecionados" (ações em lote só no Clientes), cartões abaixo de 768 px, cabeçalho azul atual.
      Em uma frase: as quatro tabelas passam a sair de um só componente, com o mesmo cabeçalho, ordenação por teclado, estados de carregando e vazio e cartões no celular.
      Decisão pedida: Só executar; o visual já foi aprovado no playground.
      Se nada for feito: as tabelas seguem com três estilos e a Clientes continua desalinhando com barra de rolagem.
      O que muda: `frontend/app/components/ui/DataTable.js` (novo), `TabelaPedidos.js`, `pedidos/page.js`, `clientes/page.js`, `atividades/page.js`, `Loading.js` (sai `TableSkeleton`), versão 1.6.0; dados e API intactos.
      Feito quando: as quatro telas usam o `DataTable`; `npm run lint` e `npm run build` passam; o spec de Playwright novo passa; conferidas em claro, escuro e abaixo de 768 px.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje").
      Perguntas abertas: nenhuma.
      Onde parou (12/12/2026): código pronto e commitado na branch `feat/datatable-tabelas` (`2900b6d`), sem PR nem deploy. Provado: `npm run lint` e `npm run build` sem erro; Playwright com API simulada, 10 cenários passando (ordenação por teclado com `aria-sort`, seleção, expansão, CSV, cartões em 767 px, skeleton, vazio, Clientes numa só `<table>`, log e erros); conferido por captura em claro, escuro e celular. Falta: PR, merge, deploy pelo bit-infra e o Daniel olhar as telas em produção. Versão 1.6.0 já nos três arquivos.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 6h · Prazo: 2026-12-12**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 3 · Confiança: baixa**
      **Espera: execução · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhkny>
- [/] **6 · Endpoint de exportação CSV completa do log de atividades**
      Decisão do Daniel em 12/12/2026: o botão "Exportar CSV" da tabela de Atividades deve levar o log
      inteiro e não só a página carregada (a paginação é no servidor). Novo endpoint no backend, com os
      mesmos filtros da listagem, restrito ao nível que hoje vê as atividades.
      Em uma frase: quem vê o log de atividades baixa o log filtrado inteiro em CSV, não só a página aberta.
      Decisão pedida: Só executar.
      Se nada for feito: o botão do log exporta apenas a página visível, e o CSV completo segue impossível.
      O que muda: uma rota nova de leitura no backend de atividades e o botão do log; listagem e dados intactos.
      Feito quando: o endpoint responde CSV com todas as linhas do filtro, só para quem já acessa o log, com teste automatizado; o botão do log o usa.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje"), mesmo prazo do card 5.
      Perguntas abertas: nenhuma.
      Onde parou (12/12/2026): código pronto e commitado na branch `feat/datatable-tabelas` (`7b700a9`), sem PR nem deploy. Provado: 49 testes de logs e csv passando (10 novos: filtro por parâmetro, 403 para admin, 401 sem login, cabeçalho de download); a suíte completa tem as mesmas 19 falhas de `bitAuth` e `pdf-queries` que a `main` já tinha. Também cobre `/api/logs/errors/export`. Falta: PR, merge, deploy e conferir o CSV real em produção.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 2h · Prazo: 2026-12-12**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 2 · Confiança: baixa**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhknz>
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
      Onde parou (12/12/2026): PR #6 mesclada; commit da `main` para o corte é `9235c8b26de96339d64fb2b8da9eecc4439af29b`, já enviado ao bit-infra (sessão `bit-infra`) com o roteiro (Wilson verificado, dump, deploy fora do horário, 5 `BIT_AUTH_*`, conferência). Próximo passo: o bit-infra executar e avisar quando `/api/auth/backchannel-logout` responder em produção; só então avisar o bit-auth (autorizado pelo Daniel). Depois, fechar esta linha com a prova dos três logins.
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
