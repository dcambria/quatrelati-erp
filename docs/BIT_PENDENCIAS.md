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

- [ ] **Preflight do GitHub reprova toda PR: o Playwright não instala no Ubuntu 26.04**
      Relatado pelo bit-infra em 24/12/2026, ao conferir a PR #45: o check "Preflight" do `.github/workflows/ci.yml` cai no passo `npx playwright install --with-deps chromium` com "Playwright does not support chromium on ubuntu26.04-x64", antes de qualquer teste. Os runs da main (78ba931 e 500afba) também estão em failure, então o GitHub não confere nenhum código do ERP. A conferência real é o `./preflight.sh` local, que passou na 1.13.0.
      Medido: 24/12/2026, run 51546415909 (commit 91b86ee) lido no GitHub: falha ao instalar o navegador, com o Playwright 1.57.0 e `runs-on: ubuntu-latest`.
      Em uma frase: o check vermelho do GitHub não testa nada, e o conserto é fixar o runner em ubuntu-24.04 ou subir o Playwright para uma versão que suporte o 26.04.
      Decisão pedida: só executar; escolher entre as duas saídas é do executor, com preferência pela mais simples que volte a rodar o preflight no GitHub.
      Se nada for feito: toda PR nova segue vermelha sem ter rodado teste, o time se acostuma a ignorar o check e uma falha real passa despercebida.
      O que muda: o `.github/workflows/ci.yml` (versão do runner) ou a versão do Playwright em `frontend/package.json`; o `preflight.sh`, o código do ERP e o deploy ficam intactos.
      Feito quando: uma PR de teste mostra o check "Preflight" do GitHub verde, com o Chromium instalado e os testes rodando.
      Origem do prazo: perguntado ao Daniel em 25/12/2026 ("hoje").
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 1h · Prazo: 2026-12-25 · Início: 2026-12-25**
      **Impacto: 1 · Urgência: 1 · Tendência: 2 · Esforço: 1 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: sim · Reversível: sim · Risco: baixo**
- [/] **15 · Mini app de chat da equipe no menu lateral do ERP, via bit-intercom**
      Pedido do Daniel em 16/12/2026, na sessão quatrelati-erp: "implemente o mini painel do bit-intercom na lateral do erp para que a equipe possa se comunicar a partir do multi tenant do bit-intercom. ficarao wilson, cida, daniel e fabricio no tenant da Laticinio Quatrelati". Depois de ver três abordagens no playground `docs/playground-mini-painel-intercom.html`, ele escolheu outra: "quero o mini app igual do bit-pendencias, integrado no menu da esquerda" (na área vazia entre o menu e o usuário) e "Compacte modo escuro/claro e sair no menu do usuario". Os e-mails de Wilson, Cida e Fabricio já existem no bit-auth (resposta do Daniel).
      Medido: 16/12/2026, lendo `~/bit-apps/bit-intercom/docs/BIT_PENDENCIAS.md`: o multi-tenant do bit-intercom (17tr6jhb8x2) ainda não está no ar, com prazo de 21 a 23/12; o messenger existente (`messenger/`) é o widget de visitante, e o chat da equipe só existe no painel completo.
      Em uma frase: a equipe da Quatrelati (Wilson, Cida, Daniel e Fabricio) conversa dentro do próprio ERP, num mini app no menu lateral ligado ao espaço próprio do bit-intercom.
      Decisão pedida: Só executar; o formato (mini app no menu lateral) e o prazo já foram decididos pelo Daniel. Resta a confirmar com ele, na primeira tela, se o painel embutido (iframe do modo compacto do intercom) tem o visual que ele quer.
      Se nada for feito: a equipe segue conversando fora do ERP, no WhatsApp, e perde o contexto do pedido na hora de combinar entrega.
      O que muda: no ERP, `Sidebar.js` ganha o menu do usuário (perfil, tema e Sair; já feito e testado) e uma área de mini app entre o menu e o usuário, desligada por variável de ambiente até o tenant existir; no bit-intercom (pedido à sessão de lá), o modo compacto do painel e a permissão para o ERP o embutir; no bit-auth (pedido à sessão de lá), o tenant da Laticínio Quatrelati com as quatro contas. Não muda: as telas de pedidos, clientes e produtos, nem o login.
      Feito quando: em produção, os quatro entram no ERP, abrem o mini app no menu lateral, veem só o espaço da Laticínio Quatrelati e trocam mensagens entre si em tempo real, sem alcançar nada do Bureau; o contador de não lidas aparece no menu; Modo Escuro e Sair funcionam pelo menu do usuário; há teste de tela do menu e do mini app.
      Origem do prazo: Reprogramado no Gantt de 19/12/2026, aprovado pelo dono do projeto, porque o prazo de 16/12/2026 venceu (origem anterior: perguntado ao Daniel em 16/12/2026 ("hoje").)
      Perguntas abertas: se o painel do intercom em iframe atende ao visual esperado ou se o Daniel prefere um cliente nativo no ERP (a alternativa B do playground).
      Onde parou (16/12/2026): feito o menu do usuário (tema, perfil e Sair saíram do rodapé; `frontend/tests/menu-usuario.spec.js`, 3 cenários passando). Feito também o mini app no ERP (v1.9.0): rota `GET /api/intercom/mini` (liga pela variável `INTERCOM_MINI_TOKEN` do backend, sem rebuild), componente `MiniAppEquipe` entre o menu e o usuário com contador de não lidas por `postMessage`; 8 testes de backend e 5 de tela. Pedidos enviados em 16/12: ao bit-intercom (modo compacto, `frame-ancestors`, contador, e o risco do cookie de terceiros no iframe; o painel já tem a rota `/mini` do BIT Bar, que pode servir de base) e ao bit-auth (tenant e as quatro contas). Resposta do bit-intercom (bit-intercom-fd, 16/12): a `/mini` já existe em produção e não usa cookie de terceiros; o ERP troca um token de serviço por um bilhete de uso único (60 s) em `POST /api/v1/internal/mini/bilhete` e o iframe abre `https://intercom.bureau-it.com/mini?embutido=1#bilhete=...`; os recados são `{origem:'bit-intercom', estado:'nao-lidas'|'pronto'|'sem-sessao'}`. O componente já fala esse contrato (9 cenários de tela). Decisão do Daniel (16/12): rota nova no intercom, em que um token do ERP pede bilhete para alguém do mesmo espaço (pedida ao bit-intercom-fd). Resposta do bit-auth (16/12): o tenant `quatrelati` ("Laticínio Quatrelati") já existe e tem Daniel, Fabrício e Wilson, também na ACL do client `quatrelati-erp`; a Cida da Quatrelati ainda não está (a única conta com esse nome é `cida.cambria@bureau-it.com`, e falta o Daniel confirmar se é ela); o client `bit-intercom-painel` ainda não está vinculado ao tenant, e o bit-auth recomenda vincular junto com a entrega do multi-tenant do intercom, para ninguém entrar no espaço do Bureau antes. Contrato da rota nova fechado (card do intercom: 17tr6jhjmtp, prazo 18/12, depende do 17tr6jhee74): `POST /api/v1/internal/mini/bilhete-por-pessoa` com `X-Service-Token` de aplicação (escopo `internal:mini`, preso ao espaço da Quatrelati, nasce pelo Bureau e vai ao 1Password) e corpo `{sub}`. O backend do ERP já pede o bilhete assim (`GET /api/intercom/mini`, 12 testes; desligado sem `INTERCOM_MINI_TOKEN`), o componente mostra orientação no primeiro acesso e "recarregue" no segundo `sem-sessao` (10 cenários de tela). Falta: (1) o intercom entregar a rota, o tenant e a origem do ERP em `INTERCOM_MINI_ORIGENS_EMBUTIDAS` (um token de serviço por pessoa, guardado cifrado pelo ERP, ou uma rota nova no intercom em que um token do ERP pede bilhete para alguém do mesmo espaço); (2) o token de aplicação do ERP, criado pelo Bureau e entregue ao bit-infra por 1Password, com `INTERCOM_MINI_TOKEN` (e `INTERCOM_URL`, se não for o padrão) no ambiente do backend; (3) o tenant da Quatrelati (card 17tr6jhb8x2 do bit-intercom, login por espaço em 17/12 e dois tenants ponta a ponta em 18/12); (4) `https://erp.laticinioquatrelati.com.br` em `INTERCOM_MINI_ORIGENS_EMBUTIDAS` no .env do intercom; (5) a prova com os quatro. Atualização de 19/12/2026 (bit-auth, leitura somente de produção): as quatro contas já estão prontas no tenant `quatrelati` e na ACL do client `quatrelati-erp` (Cida, Daniel, Fabrício e Wilson). O Daniel confirmou que a Cida é `cida.cambria@bureau-it.com`, e a ACL dela foi devolvida. Do item (3) só falta o vínculo do `bit-intercom-painel` ao tenant, que o bit-auth deixou pronto e não aplicou: `scripts/vincular-tenant-ao-client.py` do bit-auth, só com o aviso do bit-intercom e o sim do Daniel. O vínculo torna o painel multi-tenant (a pessoa escolhe a organização depois da senha; `roles[]` passa a ser o do tenant escolhido; admin delegado deixa de alcançar a aplicação no painel).
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 8h · Prazo: 2026-12-22 · Início: 2026-12-22**
      **Impacto: 3 · Urgência: 2 · Tendência: 1 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmqa>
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
      Origem do prazo: Reprogramado no Gantt de 19/12/2026, aprovado pelo dono do projeto, porque o prazo de 18/12/2026 venceu (origem anterior: Reprogramado no Gantt de 16/12/2026, aprovado pelo dono do projeto, porque o prazo de 12/12/2026 venceu (origem anterior: pedido do Daniel em 12/12/2026 ("hoje"); pode atrasar por depender do token.))
      Perguntas abertas: o token do app precisa ser pedido ao bit-pendencias-agente (quem pede é o Daniel); a URL exata do walkia-hub que recebe os relatos vem com ele; relator sem membro no ClickUp entra na fila mesmo assim, a confirmar na prova.
      Onde parou (19/12/2026): código pronto e desligado, na branch `feat/botao-relatar-problema` (v1.10.0). Backend: `backend/src/routes/relatos.js` com `GET /api/relatos/estado`, `POST /api/relatos` (título e descrição viram o `texto` do contrato; `origem: "quatrelati-erp"`; relator com `sub`, nome, e-mail e nível lidos do usuário logado, nunca do corpo) e `GET /api/relatos` (`?relator=<sub>` da sessão); chama `{RELATOS_URL}/relatos` com `Authorization: Bearer RELATOS_TOKEN`. Sem `RELATOS_TOKEN` (ou sem `RELATOS_URL` https válida) as três rotas dão 404 e o item "Relatar problema" do menu do usuário não aparece; liga sem rebuild do frontend. 33 testes de backend (`tests/integration/relatos.integration.test.js`) e 6 de tela (`frontend/tests/relatar-problema.spec.js`, no preflight); `./preflight.sh` verde. Falta: (1) o token do app e a URL do hub, entregues pelo bit-pendencias-agente (card 17tr6jhhku9) ao bit-infra; (2) o bit-infra pôr `RELATOS_URL` e `RELATOS_TOKEN` no ambiente do backend e fazer o deploy; (3) a prova em produção (relato enviado pelo botão aparece no agente com o `sub`, e volta em Seus relatos).
      Antes (12/12/2026): parada, esperando o card 17tr6jhhku9 do bit-pendencias-agente. Decisão do Daniel em 12/12/2026, relayada pela sessão principal do agente: o ERP não chega ao agente pela porta 8770 (só loopback no Mac do Daniel); o backend manda o relato ao walkia-hub com o token do app, e o agente colhe os relatos na resposta do push que já faz ao hub. Do lado do ERP só muda a URL (a do hub, no lugar de `127.0.0.1:8770`); o contrato do corpo é o do servertools e `origem: "quatrelati-erp"` será válida sem mudança aqui. O token ainda não existe: a sessão do agente manda o caminho do arquivo e a URL do hub, nunca o valor. Relator sem membro no ClickUp: o relato entra na fila mesmo assim e a resposta volta por `GET /relatos?relator=<sub>`; fica a confirmar quando o card for executado. O card do agente depende de o Daniel abrir a sessão lá.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-23 · Início: 2026-12-18**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 2 · Confiança: baixa**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhktn>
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
      Origem do prazo: Reprogramado no Gantt de 19/12/2026, aprovado pelo dono do projeto, porque o prazo de 17/12/2026 venceu (origem anterior: prazo da pendência 58 do bit-infra, remarcado pelo Daniel em 10/12/2026).
      Preparado: `db/migrations/010_usuarios_bit_auth.sql` (Wilson admin e vendedor; Fabricio novo), aplicada com a 009 em Postgres 15 descartável, duas vezes, sem erro, e mesclada (PR #5). Camille e Customer Care BIT BPO já não existem: o Daniel as excluiu pelo app em 10/12/2026 (log 430 e 431), confirmado pelo bit-infra em consulta somente leitura; não há inativação a fazer.
      Feito em 12/12/2026, a pedido do Daniel: login antigo removido do código (senha, link mágico, WhatsApp, JWT, convite por e-mail, `seedPasswords`, `AUTH_LEGACY`). O Daniel autorizou o corte e o aviso ao bit-auth. As colunas `senha_hash` e `primeiro_acesso` e as tabelas `refresh_tokens` e `magic_links` saem em migração própria, depois do corte estável.
      Onde parou (12/12/2026): PR #6 mesclada; commit da `main` para o corte é `9235c8b26de96339d64fb2b8da9eecc4439af29b`, já enviado ao bit-infra (sessão `bit-infra`) com o roteiro (Wilson verificado, dump, deploy fora do horário, 5 `BIT_AUTH_*`, conferência). Próximo passo: o bit-infra executar e avisar quando `/api/auth/backchannel-logout` responder em produção; só então avisar o bit-auth (autorizado pelo Daniel). Depois, fechar esta linha com a prova dos três logins.
      Perguntas abertas: nenhuma.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: operação · Estimativa: 2h · Prazo: 2026-12-21 · Início: 2026-12-21**
      **Impacto: 3 · Urgência: 3 · Tendência: 1 · Esforço: 2 · Confiança: média**
      **Espera: aprovação · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: alto**
      ClickUp: <https://app.clickup.com/t/17tr6jhh728>

## Resolvidas

- [x] **IDOR no backend: vendedor e visualizador alcançavam pedidos e clientes de outros** · PRs #31 e #36, em produção na 1.9.2 (18/12/2026): middleware de escopo por dono nas rotas por id (404 no alheio, 403 para o visualizador escrever e para reatribuir created_by sem ser admin); 43 testes de integração, 6 cenários com Postgres real e smoke por HTTP real (backend/tests/smoke/idor-smoke.sh, 20 casos, reprova 11 sem o conserto) no preflight.sh; aceito pelo Daniel como prova no lugar do teste manual em produção · Consumido: 6h
      ClickUp: <https://app.clickup.com/t/17tr6jhka2f>
- [x] **CI do ERP vermelho: cobertura, preflight local, workflows e migrações** · PRs #29, #30, #32, #33, #34 e #35, em produção na 1.9.2 (18/12/2026): npm test sai 0 (538 testes, 27 de schema, 34 E2E), preflight.sh local confere tudo e o ci.yml só o chama, sem continue-on-error nem `|| true`; deploy.yml e deploy-quatrelati.sh (Plesk) removidos, o deploy é do bit-infra no cambrasair; db/migrar.sh e schema_migrations com baseline de 13 migrações na produção · Consumido: 8h
      ClickUp: <https://app.clickup.com/t/17tr6jhk737>
- [x] **10 · Lista e impressão de pedidos no padrão da planilha, estilo "zebra suave"** · PR #14 (`4033121`), em produção desde 13/12/2026 (1.8.0, hoje na 1.9.1): conferido pelo Daniel em 17/12/2026, lista e folha A4 paisagem impressa. PDF de 50 pedidos em 3 folhas com cabeçalho repetido e smoke de 16/12 com LIBERADO e TOTAL GERAL · Consumido: 6h
      ClickUp: <https://app.clickup.com/t/17tr6jhhm5z>
- [x] **9 · Marcar pedido como "liberado pela fábrica" (banco, API, log e tela)** · PR #14 (`4033121`), em produção desde 13/12/2026 (1.8.0, hoje na 1.9.1): conferido pelo Daniel em produção, com login, em 17/12/2026: pedido marcado como liberado, selo LIBERADO na lista e data de entrega preservada. Smoke real de 16/12 (6 cenários) cobriu desfazer, 403 do visualizador e o log · Consumido: 4h
      ClickUp: <https://app.clickup.com/t/17tr6jhhm5y>
- [x] **16 · Corrigir o banco: níveis vendedor e visualizador, e as colunas de log que faltam** · PR #22 (`543eed0`), em produção na 1.9.1 (16/12/2026, 12:18 GMT-3, dump `pre-1.9.1-20261216-121005.sql.gz`): a `013` rodou com rc=0 e `usuarios_nivel_check` aceita os cinco níveis. Em produção, com o login do Daniel, o pedido de teste 261201 foi criado e liberado e Atividades gravou "Criação" e "Liberado pela Fábrica"; depois foi apagado ("Exclusão" registrada). Níveis decididos: Daniel superadmin, Wilson e Fabrício admin, Cida fora do ERP · Consumido: 2h
      ClickUp: <https://app.clickup.com/t/17tr6jhjmv8>
- [x] **11 · O repositório recria o banco do zero, com `cancelado` e `is_orcamento` em `pedidos`** · PR #17 mesclada (`3aa608b`), em produção na 1.8.1 (`c6d1d37`, 16/12/2026, 02:05 GMT-3): migração `012` rodou com `ON_ERROR_STOP` e saiu 0, imprimiu NOTICE nas colunas e na tabela que já existiam e criou os dois índices; colunas e `pedido_sequencias` conferidas no banco; em Postgres 15 descartável, `init.sql` mais 12 migrações sem erro e 18 testes de schema passando (`backend/tests/schema/banco-do-zero.schema.test.js`). Produção tinha `pedidos` vazia, então o backfill não mexeu em nada · Consumido: 2h30
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmk>
- [x] **12 · Remover ou proteger a rota pública `POST /api/contact`** · PR #17 (`3aa608b`), em produção na 1.8.1: a rota ficou e foi endurecida (5 por IP a cada 15 min, limite por campo, caracteres de controle limpos, HTML do e-mail escapado). Do Mac, seis POST vazios deram 400×5 e 429; de outro IP (EC2) o POST deu 400, então o limite é por IP e não global; 7 testes novos. Remover de vez fica à espera de o Daniel confirmar que o site institucional não a usa · Consumido: 1h
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmq>
- [x] **13 · Cabeçalhos de segurança nas páginas do frontend** · PR #17 (`3aa608b`), em produção na 1.8.1: `curl -I` em `/login` e `/pedidos` mostra os seis cabeçalhos, cada um uma vez (CSP restrita, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy e HSTS de um ano). A CSP completa (`script-src`, `img-src`) não entrou, por depender de mapear Leaflet, OpenStreetMap, Google Fonts, ViaCEP, IBGE e Gravatar e de nonce no Next · Consumido: 1h
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmt>
- [x] **14 · Atualizar as dependências com vulnerabilidade crítica ou alta** · PRs #17 e #18 (`3aa608b`, `c6d1d37`), em produção na 1.8.1: backend de 44 para 9 vulnerabilidades e frontend de 31 para 13, nenhuma crítica; nodemailer 10.6.7, sharp 0.35.6 e next 15.5.31. Sobram o exceljs (só escreve planilha, o unzipper não é alcançável), o zod (correção só na versão 4) e postcss e next-pwa (só no build). O deploy falhou uma vez no `npm ci` do Docker por lock gerado com npm mais novo; regenerado com o npm 10 e provado com `docker build` · Consumido: 2h
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmu>
- [x] **5 · DataTable único para as quatro tabelas do ERP** · PR #10 mesclada (`9cc8ae7`); em produção, 1.6.0: lint e build sem erro, 10 cenários de Playwright passando, e o Daniel conferiu as telas Pedidos, Clientes e Atividades em produção em 12/12/2026 · Consumido: 6h
      ClickUp: <https://app.clickup.com/t/17tr6jhhkny>
- [x] **6 · Endpoint de exportação CSV completa do log de atividades** · PR #10 mesclada (`9cc8ae7`); 49 testes de logs e csv passando (403 para admin, 401 sem login, cabeçalho de download), e o Daniel conferiu o CSV do log em produção em 12/12/2026 · Consumido: 2h
      ClickUp: <https://app.clickup.com/t/17tr6jhhknz>
- [x] **7 · Lançador "Seus apps" no cabeçalho do ERP (SDK do bit-auth)** · PR #12 mesclada (`70954d4`); em produção desde 12/12/2026 ~18:15 (GMT-3), 1.7.0: `/api/health` com `versao` 1.7.0, JS e CSS do componente 200, `/api/auth/cabecalho/apps` 401 sem sessão, e o Daniel confirmou o lançador funcionando com login real · Consumido: 3h
      ClickUp: <https://app.clickup.com/t/17tr6jhhktk>
- [x] **0 · `trust proxy` do backend em 1 salto** · PR #1 mesclada (`a541591`); em produção em 10/12/2026, com 32 logins forjados dando 30×401 e depois 429 · Consumido: 1h30
- [x] **1 · Login pelo bit-auth, onda A: fundação (`.npmrc`, Dockerfile com segredo de build, módulo do SDK e migração)** · PR #2 mesclada (`3b10b6e`); build de prova no cambrasair com o segredo `npm_token_bureau` saiu com código 0, `docker history` sem o token, `@bureau/auth-rp` 0.1.0 presente e sem `.npmrc` na imagem final · Consumido: 3h
      ClickUp: <https://app.clickup.com/t/17tr6jhh725>
- [x] **2 · Login pelo bit-auth, onda B: rotas `entrar`, `callback`, `sair`, `backchannel-logout`, vínculo pelo `sub` e sessão no servidor** · PR #3 mesclada (`4ee4530`); 494 testes passando com IdP falso (callback com state errado, `email_verified` falso, back-channel, `indeterminada` mantém a sessão) e o quadro de vendas lista por `is_vendedor`; sem rodar contra Postgres real nem contra o bit-auth, o que fica para o corte · Consumido: 5h
      ClickUp: <https://app.clickup.com/t/17tr6jhh726>
- [x] **3 · Login pelo bit-auth, onda C: frontend sem tokens no `localStorage`** · PR #4 mesclada (`ffd14b1`); `next build` passa, `localStorage` sem tokens, `FirstAccessModal` e link mágico removidos; o login e o logout contra o bit-auth de verdade ficam para o corte · Consumido: 3h
      ClickUp: <https://app.clickup.com/t/17tr6jhh727>
