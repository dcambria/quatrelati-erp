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

- [/] **IDOR no backend: vendedor e visualizador acessam pedidos e clientes de outros vendedores**
      Achado pela sessão bit-claude-plugins-80 na revisão do contrato de qualidade (card 17tr6jhjmq0) em 18/12/2026 e confirmado nesta sessão lendo o código, sem testar por requisição. As rotas por id só exigem login e consultam `WHERE id = $1`, sem filtrar por vendedor nem checar o nível: pedidos.js `GET /:id` (linha 470), `GET /:id/pdf` (418), `PUT /:id` (700, aceita `created_by` no corpo e reatribui o pedido), `DELETE /:id` (901), `cancelar` (965), `reativar` (995), `converter-orcamento` (1029), `entregar` (1096) e `reverter-entrega` (1130); clientes.js `GET /:id` (171), `GET /:id/pedidos` (203), `PUT /:id` (316) e `DELETE /:id` (406). O `vendedorFilterMiddleware` só protege listagens e exportações, e `liberar` e `desfazer-liberacao` já usam `authorize`. Hoje o sistema tem os níveis vendedor e visualizador (pendência 16), então um vendedor sem `pode_visualizar_todos` lê CPF/CNPJ, telefone, e-mail e endereço de clientes alheios, e um visualizador edita e cancela pedidos.
      Medido: em 18/12/2026, `grep -n "router\.\(get\|put\|patch\|delete\|post\)('/:id" backend/src/routes/pedidos.js backend/src/routes/clientes.js` e leitura dos handlers 470, 700, 965 e clientes 171: nenhum filtra por vendedor ou nível. Não foi provado por requisição.
      Em uma frase: qualquer usuário logado do ERP lê, altera e cancela pedidos e clientes de outros vendedores; o conserto é um filtro por dono nas rotas por id e a trava do visualizador nas escritas.
      Decisão pedida: Só executar; o Daniel já decidiu abrir e fazer hoje o conserto proposto.
      Se nada for feito: dados pessoais de clientes ficam expostos a qualquer login e um visualizador consegue alterar ou cancelar vendas, sem que a tela mostre.
      O que muda: backend/src/routes/pedidos.js e clientes.js (e um middleware novo de escopo por dono), com testes de integração e um smoke real com dois vendedores e um visualizador; vendedor sem `pode_visualizar_todos` passa a alcançar só o que é dele, o visualizador deixa de escrever e só admin muda `created_by`. Listagens, banco e telas ficam intactos.
      Feito quando: um vendedor recebe 404 ou 403 ao pedir pedido ou cliente de outro vendedor, em todas as rotas por id acima; o visualizador recebe 403 em toda escrita; `created_by` só muda por admin; há teste de integração por rota e um smoke com Postgres real (dois vendedores e um visualizador) passando; `./preflight.sh` sai ok.
      Origem do prazo: perguntado a Daniel Cambría em 18/12/2026 ("hoje").
      Perguntas abertas: um vendedor sem `pode_visualizar_todos` pode ver o cliente de outro vendedor quando é o dono de um pedido dele? A regra assumida é ver só os clientes em que `vendedor_id` é ele.
      Onde parou (18/12/2026): conserto feito na branch fix/idor-vendedor: middleware `escopoPorDono` (router.param no id de pedidos e clientes: vendedor sem pode_visualizar_todos só alcança o que é dele, o de outro responde 404) e `bloquearEscritaDoVisualizador` (403 em toda escrita), mais a trava de created_by só para admin no PUT de pedidos. Provado: 43 testes de integração (todas as rotas por id, com o escopo desligado 12 falham) e um smoke com Postgres 15 real, dois vendedores, um visualizador e um admin, 6 cenários, em que o banco fica intacto depois das tentativas. Suíte do backend: 538 testes. Falta mesclar, o preflight completo (está na branch do CI) e levar a produção pelo bit-infra, onde só então a falha fecha de verdade.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 6h · Prazo: 2026-12-18 · Início: 2026-12-18**
      **Impacto: 4 · Urgência: 3 · Tendência: 2 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: médio**
      Onde parou (18/12/2026, produção e smoke): 1.9.2 com o conserto no ar no cambrasair (health 1.9.2). A prova manual com sessão de vendedor foi trocada por backend/tests/smoke/idor-smoke.sh, que sobe Postgres descartável e o backend real e confere por HTTP 20 casos (vendedor não lê, edita, cancela, entrega, exclui nem gera PDF do que é de outro; visualizador não escreve; admin alcança tudo e reatribui). Sem o escopo ele reprova 11 casos; com, passa todos. Ele roda no preflight.sh. Não foi feita requisição autenticada contra a produção, que exigiria credencial de usuário real.
      ClickUp: <https://app.clickup.com/t/17tr6jhka2f>
- [/] **CI do ERP vermelho: Backend Tests reprova por cobertura e o deploy.yml não publica**
      Achado em 17/12/2026 nesta sessão e confirmado pela sessão bit-claude-plugins-80 (card 17tr6jhjmq0): o CI falhou em 81 das 82 execuções de dezembro e as versões 1.8.0 a 1.9.2 saíram mesmo assim, pelo caminho manual. O ci.yml reprova sempre no Backend Tests e o deploy.yml sempre no Build Backend Image; Deploy to Production e Verify Deployment nunca rodaram no mês. Com tudo sempre vermelho, um vermelho verdadeiro não se distingue do ruído.
      Medido: em 17/12/2026, em cópia limpa da main (git archive, npm ci, npm test com as variáveis do CI): 24 suítes e 444 testes passam e a saída é 1 só pelos limites de cobertura do backend/jest.config.js: global de linhas em 53,44% contra 55% (apiKey.js e contatos.js com 0%), emailService.js em 17,39% contra 85%, logs.js em 97,24% contra 98%, e o limite do seedPasswords.js aponta um arquivo que não existe mais. O Build Backend Image cai com 404 do @bureau/auth-rp 0.2.0 no registry, segundo a sessão bit-claude-plugins-80 (não reproduzido aqui).
      Em uma frase: o CI do ERP está vermelho por limites de cobertura que nunca foram cumpridos e por um pacote privado que não resolve; é preciso o vermelho voltar a significar algo antes do próximo deploy.
      Decisão pedida: Só executar; o Daniel já decidiu começar pelo ajuste do jest.config.js e abrir esta pendência para o resto.
      Se nada for feito: o ERP segue sendo publicado à mão sem nenhuma conferência automática, e uma regressão real passa sem ser notada.
      O que muda: backend/jest.config.js (tira o limite do seedPasswords.js e declara fora do limite contatos.js, apiKey.js e emailService.js até ganharem teste); depois testes novos para os três e para o logs.js, o deploy.yml (dependência do auth-rp), o ci.yml (continue-on-error nas linhas 67 e 170, o `|| true` do lint na 96 e nomes distintos para ci.yml e deploy.yml) e um preflight.sh local que o deploy chame antes do build, com as migrações; o código de produção fica intacto.
      Feito quando: npm test no backend sai 0 numa cópia limpa da main, com a lacuna de cobertura registrada no jest.config.js; os três arquivos sem teste ganham teste e o limite deles volta; o deploy.yml constrói a imagem do backend; o ci.yml deixa de esconder falha; e o preflight.sh roda tudo isso na máquina.
      Origem do prazo: perguntado a Daniel Cambría em 17/12/2026 ("hoje").
      Perguntas abertas: como o Build Backend Image deve obter o @bureau/auth-rp (versão publicada ou token do registry no Actions); a decisão sobre o continue-on-error do E2E.
      Onde parou (17/12/2026): PR #29 mesclada (npm test sai 0, lacuna declarada) e testes escritos: apiKey.js, contatos.js e emailService.js voltaram à cobertura com o limite do emailService, e o logs.js voltou a 98%. Suíte inteira: 27 suítes, 495 testes, saída 0 (global de linhas em 91%). Faltam o deploy.yml (404 do @bureau/auth-rp), o ci.yml (continue-on-error, `|| true` e nomes) e o preflight.sh local.
      Onde parou (18/12/2026): PR #30 mesclada (testes de apiKey, contatos e emailService). Feito na branch ci/preflight-e-workflows: preflight.sh local (versão, lint e testes do backend, banco descartável com init.sql e as migrações duas vezes mais testes de schema, lint e build do frontend e 34 E2E simulados no Chrome instalado; saiu ok em 1m29), ci.yml reduzido a um job que o chama, sem continue-on-error nem `|| true`, deploy.yml com nome distinto, ESLint do backend (nunca funcionou, sem configuração) e jest.retryTimes(2) para a intermitência do supertest (404 e socket hang up ao acaso, 2 a 4 de 8 execuções, também na main antiga; 10 de 10 limpas com o retry). Falta só o deploy.yml: o Build Backend Image não passa o segredo npm_token_bureau que o Dockerfile pede, e o workflow não segue as regras dos bit-apps (GitHub pago, imagem só amd64, deploy por SSH ao Plesk que não existe mais; o ERP roda no cambrasair, via bit-infra); o caminho certo é release local multi-arch, como o bit-transcribe/app/release.sh.
      Onde parou (18/12/2026, depois): PR #32 mesclada (preflight.sh e ci.yml de um job). Na branch fix/deploy-cambrasair: o deploy.yml e o deploy-quatrelati.sh (Plesk, mortos) saíram, e CLAUDE.md e DEPLOYMENT.md apontam o cambrasair e o bit-infra; o deploy da 1.9.2 foi pedido à sessão do bit-infra. Falta só decidir a tabela de controle de migrações; o release local multi-arch deixou de valer, porque a imagem é construída no próprio cambrasair.
      Onde parou (18/12/2026, tabela de migrações): PR #33 mesclada. db/migrar.sh cria schema_migrations e aplica só as pendentes, uma transação por arquivo, com --status e --baseline; testado em Postgres descartável (aplica 13, segunda passada aplica 0, edição vira aviso, falha desfaz tudo) e ligado ao preflight.sh e ao smoke. Falta o bit-infra rodar `db/migrar.sh --baseline` uma vez na produção.
      Onde parou (18/12/2026, produção): 1.9.2 no ar no cambrasair (health 1.9.2, backup antes, imagens anteriores com a tag antes-1-9-2) e baseline feito pelo bit-infra: schema_migrations com 13 linhas e 0 pendentes. O bit-infra notou que o --status criava a tabela; corrigido numa PR própria. Nada mais pendente nesta linha; falta só o Daniel mandar fechá-la com as horas consumidas.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 8h · Prazo: 2026-12-17 · Início: 2026-12-17**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: silencioso · Aconteceu: sim · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhk737>
- [/] **15 · Mini app de chat da equipe no menu lateral do ERP, via bit-intercom**
      Pedido do Daniel em 16/12/2026, na sessão quatrelati-erp: "implemente o mini painel do bit-intercom na lateral do erp para que a equipe possa se comunicar a partir do multi tenant do bit-intercom. ficarao wilson, cida, daniel e fabricio no tenant da Laticinio Quatrelati". Depois de ver três abordagens no playground `docs/playground-mini-painel-intercom.html`, ele escolheu outra: "quero o mini app igual do bit-pendencias, integrado no menu da esquerda" (na área vazia entre o menu e o usuário) e "Compacte modo escuro/claro e sair no menu do usuario". Os e-mails de Wilson, Cida e Fabricio já existem no bit-auth (resposta do Daniel).
      Medido: 16/12/2026, lendo `~/bit-apps/bit-intercom/docs/BIT_PENDENCIAS.md`: o multi-tenant do bit-intercom (17tr6jhb8x2) ainda não está no ar, com prazo de 21 a 23/12; o messenger existente (`messenger/`) é o widget de visitante, e o chat da equipe só existe no painel completo.
      Em uma frase: a equipe da Quatrelati (Wilson, Cida, Daniel e Fabricio) conversa dentro do próprio ERP, num mini app no menu lateral ligado ao espaço próprio do bit-intercom.
      Decisão pedida: Só executar; o formato (mini app no menu lateral) e o prazo já foram decididos pelo Daniel. Resta a confirmar com ele, na primeira tela, se o painel embutido (iframe do modo compacto do intercom) tem o visual que ele quer.
      Se nada for feito: a equipe segue conversando fora do ERP, no WhatsApp, e perde o contexto do pedido na hora de combinar entrega.
      O que muda: no ERP, `Sidebar.js` ganha o menu do usuário (perfil, tema e Sair; já feito e testado) e uma área de mini app entre o menu e o usuário, desligada por variável de ambiente até o tenant existir; no bit-intercom (pedido à sessão de lá), o modo compacto do painel e a permissão para o ERP o embutir; no bit-auth (pedido à sessão de lá), o tenant da Laticínio Quatrelati com as quatro contas. Não muda: as telas de pedidos, clientes e produtos, nem o login.
      Feito quando: em produção, os quatro entram no ERP, abrem o mini app no menu lateral, veem só o espaço da Laticínio Quatrelati e trocam mensagens entre si em tempo real, sem alcançar nada do Bureau; o contador de não lidas aparece no menu; Modo Escuro e Sair funcionam pelo menu do usuário; há teste de tela do menu e do mini app.
      Origem do prazo: perguntado ao Daniel em 16/12/2026 ("hoje").
      Perguntas abertas: se o painel do intercom em iframe atende ao visual esperado ou se o Daniel prefere um cliente nativo no ERP (a alternativa B do playground).
      Onde parou (16/12/2026): feito o menu do usuário (tema, perfil e Sair saíram do rodapé; `frontend/tests/menu-usuario.spec.js`, 3 cenários passando). Feito também o mini app no ERP (v1.9.0): rota `GET /api/intercom/mini` (liga pela variável `INTERCOM_MINI_TOKEN` do backend, sem rebuild), componente `MiniAppEquipe` entre o menu e o usuário com contador de não lidas por `postMessage`; 8 testes de backend e 5 de tela. Pedidos enviados em 16/12: ao bit-intercom (modo compacto, `frame-ancestors`, contador, e o risco do cookie de terceiros no iframe; o painel já tem a rota `/mini` do BIT Bar, que pode servir de base) e ao bit-auth (tenant e as quatro contas). Resposta do bit-intercom (bit-intercom-fd, 16/12): a `/mini` já existe em produção e não usa cookie de terceiros; o ERP troca um token de serviço por um bilhete de uso único (60 s) em `POST /api/v1/internal/mini/bilhete` e o iframe abre `https://intercom.bureau-it.com/mini?embutido=1#bilhete=...`; os recados são `{origem:'bit-intercom', estado:'nao-lidas'|'pronto'|'sem-sessao'}`. O componente já fala esse contrato (9 cenários de tela). Decisão do Daniel (16/12): rota nova no intercom, em que um token do ERP pede bilhete para alguém do mesmo espaço (pedida ao bit-intercom-fd). Resposta do bit-auth (16/12): o tenant `quatrelati` ("Laticínio Quatrelati") já existe e tem Daniel, Fabrício e Wilson, também na ACL do client `quatrelati-erp`; a Cida da Quatrelati ainda não está (a única conta com esse nome é `cida.cambria@bureau-it.com`, e falta o Daniel confirmar se é ela); o client `bit-intercom-painel` ainda não está vinculado ao tenant, e o bit-auth recomenda vincular junto com a entrega do multi-tenant do intercom, para ninguém entrar no espaço do Bureau antes. Contrato da rota nova fechado (card do intercom: 17tr6jhjmtp, prazo 18/12, depende do 17tr6jhee74): `POST /api/v1/internal/mini/bilhete-por-pessoa` com `X-Service-Token` de aplicação (escopo `internal:mini`, preso ao espaço da Quatrelati, nasce pelo Bureau e vai ao 1Password) e corpo `{sub}`. O backend do ERP já pede o bilhete assim (`GET /api/intercom/mini`, 12 testes; desligado sem `INTERCOM_MINI_TOKEN`), o componente mostra orientação no primeiro acesso e "recarregue" no segundo `sem-sessao` (10 cenários de tela). Falta: (1) o intercom entregar a rota, o tenant e a origem do ERP em `INTERCOM_MINI_ORIGENS_EMBUTIDAS` (um token de serviço por pessoa, guardado cifrado pelo ERP, ou uma rota nova no intercom em que um token do ERP pede bilhete para alguém do mesmo espaço); (2) o token de aplicação do ERP, criado pelo Bureau e entregue ao bit-infra por 1Password, com `INTERCOM_MINI_TOKEN` (e `INTERCOM_URL`, se não for o padrão) no ambiente do backend; (3) o tenant da Quatrelati (card 17tr6jhb8x2 do bit-intercom, login por espaço em 17/12 e dois tenants ponta a ponta em 18/12); (4) `https://erp.laticinioquatrelati.com.br` em `INTERCOM_MINI_ORIGENS_EMBUTIDAS` no .env do intercom; (5) a prova com os quatro.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 8h · Prazo: 2026-12-16**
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
      Origem do prazo: Reprogramado no Gantt de 16/12/2026, aprovado pelo dono do projeto, porque o prazo de 12/12/2026 venceu (origem anterior: pedido do Daniel em 12/12/2026 ("hoje"); pode atrasar por depender do token.)
      Perguntas abertas: o contrato de `/relatos` ainda não foi lido por esta sessão; o token do app precisa ser pedido ao bit-pendencias-agente.
      Onde parou (12/12/2026): parada, esperando o card 17tr6jhhku9 do bit-pendencias-agente. Decisão do Daniel em 12/12/2026, relayada pela sessão principal do agente: o ERP não chega ao agente pela porta 8770 (só loopback no Mac do Daniel); o backend manda o relato ao walkia-hub com o token do app, e o agente colhe os relatos na resposta do push que já faz ao hub. Do lado do ERP só muda a URL (a do hub, no lugar de `127.0.0.1:8770`); o contrato do corpo é o do servertools e `origem: "quatrelati-erp"` será válida sem mudança aqui. O token ainda não existe: a sessão do agente manda o caminho do arquivo e a URL do hub, nunca o valor. Relator sem membro no ClickUp: o relato entra na fila mesmo assim e a resposta volta por `GET /relatos?relator=<sub>`; fica a confirmar quando o card for executado. O card do agente depende de o Daniel abrir a sessão lá.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-18 · Início: 2026-12-18**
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
