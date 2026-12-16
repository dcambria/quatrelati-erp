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
      Onde parou (16/12/2026): feito o menu do usuário (tema, perfil e Sair saíram do rodapé; `frontend/tests/menu-usuario.spec.js`, 3 cenários passando). Feito também o mini app no ERP (v1.9.0): rota `GET /api/intercom/mini` (liga pela variável `INTERCOM_MINI_URL` do backend, sem rebuild), componente `MiniAppEquipe` entre o menu e o usuário com contador de não lidas por `postMessage` e tema na URL; 8 testes de backend e 5 de tela. Pedidos enviados em 16/12: ao bit-intercom (modo compacto, `frame-ancestors`, contador, e o risco do cookie de terceiros no iframe; o painel já tem a rota `/mini` do BIT Bar, que pode servir de base) e ao bit-auth (tenant e as quatro contas). Resposta do bit-intercom (bit-intercom-fd, 16/12): a `/mini` já existe em produção e não usa cookie de terceiros; o ERP troca um token de serviço por um bilhete de uso único (60 s) em `POST /api/v1/internal/mini/bilhete` e o iframe abre `https://intercom.bureau-it.com/mini?embutido=1#bilhete=...`; os recados são `{origem:'bit-intercom', estado:'nao-lidas'|'pronto'|'sem-sessao'}`. O componente já fala esse contrato (9 cenários de tela). Falta: (1) a decisão do Daniel sobre quem pede o bilhete (um token de serviço por pessoa, guardado cifrado pelo ERP, ou uma rota nova no intercom em que um token do ERP pede bilhete para alguém do mesmo espaço); (2) o backend do ERP pedir o bilhete (hoje `GET /api/intercom/mini` devolve a URL fixa de `INTERCOM_MINI_URL`); (3) o tenant da Quatrelati (card 17tr6jhb8x2 do bit-intercom, login por espaço em 17/12 e dois tenants ponta a ponta em 18/12); (4) `https://erp.laticinioquatrelati.com.br` em `INTERCOM_MINI_ORIGENS_EMBUTIDAS` no .env do intercom; (5) a prova com os quatro.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 8h · Prazo: 2026-12-16**
      **Impacto: 3 · Urgência: 2 · Tendência: 1 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmqa>
- [/] **11 · O repositório recria o banco do zero, com `cancelado` e `is_orcamento` em `pedidos`**
      Achado no smoke test de 16/12/2026: depois de `db/init.sql` e das migrações 001 a 011 num Postgres 15 limpo, as colunas `pedidos.cancelado` e `pedidos.is_orcamento` não existem, e as rotas e as abas Orçamentos e Cancelados dependem delas. A produção funciona só porque o banco veio de um dump. Pode haver outras colunas na mesma situação.
      Medido: 16/12/2026, container postgres:15-alpine descartável; `npm run test:schema` só passou 8/8 depois de criar as duas colunas à mão.
      Em uma frase: o repositório não reconstrói um banco funcional, e uma recuperação ou um ambiente novo quebraria as abas Orçamentos e Cancelados.
      Decisão pedida: Só executar.
      Se nada for feito: recuperar o sistema a partir do repositório, ou subir um ambiente de teste, entrega um banco sem colunas que o código usa.
      O que muda: nova migração `012` com as colunas que faltam (idempotente, ajustada ao que a produção já tem), `init.sql` alinhado e um teste que cria o banco do zero e compara com as colunas que o código usa; a produção não é alterada, só confirmada.
      Feito quando: um banco novo criado só com `init.sql` e as migrações passa em `npm run test:schema` sem ajuste manual, e a comparação com o schema de produção (somente leitura) não aponta coluna faltando.
      Origem do prazo: perguntado ao Daniel em 16/12/2026 ("hoje").
      Onde parou (16/12/2026): pronto na branch `fix/qualidade-11-14`, sem deploy. Provado em Postgres 15 descartável: init.sql mais as 12 migrações sem erro, migração 012 duas vezes sem erro, 18 testes de schema passando (10 novos, `backend/tests/schema/banco-do-zero.schema.test.js`). Faltam o deploy da 1.8.1 (pelo bit-infra, com dump antes) e conferir em produção que a migração 012 não mudou nada. A comparação com o schema de produção (somente leitura) não foi feita: o Mac não alcança o servidor.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 3h · Prazo: 2026-12-16**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 2 · Confiança: alta**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: médio**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmk>
- [/] **12 · Remover ou proteger a rota pública `POST /api/contact`**
      Achado no smoke test de 16/12/2026: a rota não exige login, não tem limitador de requisições e envia e-mail com campos livres (nome, empresa, e-mail, telefone, mensagem) sem limite de tamanho nem limpeza de quebras de linha. O serviço `site`, que a usaria, não existe no compose do `cambrasair`; parece sobra.
      Medido: 16/12/2026, em produção, corpo vazio devolveu 400; sem login a rota responde.
      Em uma frase: uma rota de e-mail aberta na internet pode ser usada para enviar spam em nome do domínio.
      Decisão pedida: Só executar; se a rota não tem uso, remove.
      Se nada for feito: qualquer pessoa pode disparar e-mails pelo ERP, com risco para a reputação do remetente.
      O que muda: a rota sai (ou ganha limitador, limite de tamanho e limpeza de quebras de linha); nada mais é tocado.
      Feito quando: sem login a rota responde 404 (ou 429 após o limite, e 400 com campo acima do tamanho), com teste automatizado, e a conferência em produção após o deploy.
      Origem do prazo: perguntado ao Daniel em 16/12/2026 ("hoje").
      Onde parou (16/12/2026): a rota ficou e foi endurecida, não removida (nenhum repositório de ~/bit-apps a chama, mas o site institucional pode estar fora da máquina): 5 pedidos por IP a cada 15 min, limite por campo, caracteres de controle limpos, HTML do e-mail escapado; 7 testes novos. Falta o deploy e a conferência em produção (6ª chamada devolve 429). Se o Daniel confirmar que ninguém a usa, remover é um passo curto.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 1h · Prazo: 2026-12-16**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 1 · Confiança: alta**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmq>
- [/] **13 · Cabeçalhos de segurança nas páginas do frontend**
      Achado no smoke test de 16/12/2026: as respostas da API trazem os cabeçalhos do helmet (HSTS, CSP, X-Frame-Options, nosniff), mas as páginas HTML do Next.js não trazem nenhum.
      Medido: 16/12/2026, `curl -I` em `/login` e `/pedidos` em produção.
      Em uma frase: as telas podem ser embutidas em outro site e não têm política de conteúdo nem HSTS.
      Decisão pedida: Só executar.
      Se nada for feito: as telas ficam sem a proteção contra clickjacking e injeção que a API já tem.
      O que muda: `headers()` em `frontend/next.config.js` com CSP compatível com as telas, X-Frame-Options, nosniff, Referrer-Policy e HSTS; nada de regra de negócio.
      Feito quando: `curl -I` das páginas em produção mostra os cabeçalhos, o login e a lista de pedidos seguem abrindo, e a impressão A4 e o tema escuro continuam funcionando.
      Origem do prazo: perguntado ao Daniel em 16/12/2026 ("hoje").
      Onde parou (16/12/2026): `headers()` em `frontend/next.config.js`, conferido com curl num build local (seis cabeçalhos em /login e /pedidos). A CSP ficou restrita a frame-ancestors, base-uri, form-action e object-src; a completa (script-src, img-src) pede mapear Leaflet, OpenStreetMap, Google Fonts, ViaCEP, IBGE e Gravatar e usar nonce, e vira pendência própria. Falta o deploy e o `curl -I` em produção.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 2h · Prazo: 2026-12-16**
      **Impacto: 2 · Urgência: 2 · Tendência: 1 · Esforço: 1 · Confiança: alta**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmt>
- [/] **14 · Atualizar as dependências com vulnerabilidade crítica ou alta**
      Achado no smoke test de 16/12/2026: `npm audit --omit=dev` aponta 44 vulnerabilidades no backend (2 críticas: `fast-xml-parser` e `proxy-addr`; 33 altas, entre elas `express-rate-limit`, `multer`, `nodemailer`) e 31 no frontend (1 crítica: `next`). O `proxy-addr` e o `express-rate-limit` enfraquecem o limitador de login já endurecido (contorno por IPv4 mapeado em IPv6).
      Medido: 16/12/2026, `npm audit --omit=dev` em `backend` e `frontend`.
      Em uma frase: dependências com falha conhecida, algumas na superfície exposta (limitador, upload, e-mail, Next).
      Decisão pedida: Só executar; atualizações que quebram compatibilidade (`exceljs`, `zod`) viram avaliação própria.
      Se nada for feito: o limitador de requisições pode ser contornado e o Next fica sujeito a negação de serviço.
      O que muda: `package.json` e lockfiles do backend e do frontend; sem mudança de comportamento.
      Feito quando: `npm audit --omit=dev` não mostra crítica nem alta alcançável nos dois pacotes (o que sobrar fica listado com motivo), a suíte do backend, o lint, o build e o Playwright passam, e a versão nova está no ar.
      Origem do prazo: perguntado ao Daniel em 16/12/2026 ("hoje").
      Onde parou (16/12/2026): backend de 44 para 9 vulnerabilidades, sem crítica; frontend de 31 para 13, sem crítica. Sobram no backend o exceljs (o audit só propõe baixar para a 1.7.0; a falha está no unzipper ao extrair zip, e o código só escreve planilha) e no frontend o zod (correção só na versão 4, que muda cinco formulários) e postcss e next-pwa (só rodam no build). Backend 23 suítes e 432 testes, Playwright 21 cenários, lint e build ok. Falta o deploy da 1.8.1.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-16**
      **Impacto: 3 · Urgência: 3 · Tendência: 3 · Esforço: 2 · Confiança: alta**
      **Espera: execução · Sintoma: silencioso · Aconteceu: nunca · Reversível: sim · Risco: médio**
      ClickUp: <https://app.clickup.com/t/17tr6jhjmmu>
- [/] **9 · Marcar pedido como "liberado pela fábrica" (banco, API, log e tela)**
      Pedido do Daniel em 12/12/2026. A fábrica costuma atrasar a produção, e os vendedores precisam
      acompanhar quando ela de fato liberou o pedido para entrega. Hoje isso é anotado à mão na planilha,
      escrevendo LIBERADO no lugar da data. No ERP vira campo próprio: a data de entrega combinada
      continua guardada, e a lista e a folha mostram LIBERADO centralizado enquanto o pedido estiver
      liberado e não entregue. Admin e vendedor marcam e desmarcam; visualizador só vê.
      Em uma frase: o vendedor marca no ERP que a fábrica liberou o pedido, sem perder a data de entrega combinada.
      Decisão pedida: Só executar; as escolhas (data preservada, quem marca) já foram feitas.
      Se nada for feito: a liberação segue só na planilha de papel e os vendedores não enxergam no sistema quando a fábrica liberou.
      O que muda: coluna `liberado_em` em `pedidos` (migração 011), rota de marcar e desmarcar com registro no log de atividades, botão e selo na tela de Pedidos; pedidos existentes ficam como não liberados.
      Feito quando: admin e vendedor marcam e desmarcam um pedido pendente, o visualizador recebe 403, cada marcação aparece no log com quem e quando, o selo LIBERADO aparece centralizado na lista, e há teste automatizado das rotas; `npm run lint` e `npm run build` passam.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje").
      Perguntas abertas: nenhuma.
      Onde parou (13/12/2026): em produção desde as 15:20 (GMT-3), versão 1.8.0, commit `4033121` (PR #14 mesclada). O bit-infra rodou o dump `pre-1.8.0-20261213-151226.sql.gz` (54.319 bytes), guardou as imagens `antes-1-8-0` para rollback e aplicou a migração 011 (colunas `liberado_em` e `liberado_por` e o índice, conferidos no `\d pedidos`). Conferido por mim pela URL pública: `/api/health` com `versao` 1.8.0, `PATCH /api/pedidos/1/liberar` e `/desfazer-liberacao` dando 401 sem login, `/pedidos` 200. Falta só o Daniel marcar um pedido como liberado de verdade, com login, para fechar. A tabela `pedidos` está vazia em produção, coerente com a decisão de não migrar a planilha.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-12**
      **Impacto: 3 · Urgência: 3 · Tendência: 2 · Esforço: 2 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: sim · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhm5y>
- [/] **10 · Lista e impressão de pedidos no padrão da planilha, estilo "zebra suave"**
      Pedido do Daniel em 12/12/2026: quem opera o sistema é o pai dele, com pouca familiaridade com
      computador, e a folha impressa tem de seguir a planilha de papel "Vendas e Entregas". Playground
      aprovado: `docs/playground-impressao-pedidos.html`, estilo "zebra suave" (A4 paisagem, Calibri, faixa
      azul-marinho com título em Cambria, quadro de totais com A entregar, Entregue e Total geral, quadro
      "Próximas entregas", linha amarela para entregue com barra âmbar, atrasadas em vermelho, LIBERADO em
      verde e centralizado, cabeçalho repetido, rodapé com "Folha n de N"). A lista da tela de Pedidos
      fica parecida com essa folha. Depende do campo "liberado" da pendência 9.
      Em uma frase: a lista de Pedidos e o botão Imprimir passam a produzir a folha da planilha, com LIBERADO, totais e entregas atrasadas à vista.
      Decisão pedida: Só executar; o visual já foi escolhido no playground.
      Se nada for feito: a impressão segue fora do padrão que o operador conhece e sem destaque de atraso ou liberação.
      O que muda: `frontend/app/(dashboard)/pedidos/` (lista e impressão); dados e API de listagem intactos, fora o campo da pendência 9; versão MINOR nova nos três arquivos.
      Feito quando: o botão Imprimir gera A4 paisagem com a mesma quebra de folha da pré-visualização, conferida por captura em claro e escuro e por PDF gerado; a lista da tela mostra a mesma ordem, cores e LIBERADO; `npm run lint` e `npm run build` passam.
      Origem do prazo: pedido do Daniel em 12/12/2026 ("hoje").
      Perguntas abertas: nenhuma. Decisão do Daniel em 12/12/2026: os dados da planilha não são migrados, o sistema começa do zero; o playground usa dados de exemplo só para o visual.
      Onde parou (13/12/2026): em produção desde as 15:20 (GMT-3), versão 1.8.0 (PR #14 mesclada, junto com a pendência 9): lista da tela e impressão A4 paisagem (botão Imprimir, estilo "zebra suave"). Provado antes do deploy: lint e build sem erro, 21 cenários de Playwright e um PDF gerado em modo de impressão com 50 pedidos (A4 paisagem, 3 folhas, cabeçalho repetido). Não conferido: papel de verdade, Safari e Firefox (o "Folha n de N" usa margem de página do Chrome) e a tela com pedidos reais, já que a tabela está vazia. Falta o Daniel cadastrar um pedido, olhar a lista e imprimir uma folha.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 6h · Prazo: 2026-12-12 · Depende de: 17tr6jhhm5y**
      **Impacto: 3 · Urgência: 3 · Tendência: 1 · Esforço: 3 · Confiança: média**
      **Espera: execução · Sintoma: dá · Aconteceu: sim · Reversível: sim · Risco: baixo**
      ClickUp: <https://app.clickup.com/t/17tr6jhhm5z>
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
      Onde parou (12/12/2026): parada, esperando o card 17tr6jhhku9 do bit-pendencias-agente. Decisão do Daniel em 12/12/2026, relayada pela sessão principal do agente: o ERP não chega ao agente pela porta 8770 (só loopback no Mac do Daniel); o backend manda o relato ao walkia-hub com o token do app, e o agente colhe os relatos na resposta do push que já faz ao hub. Do lado do ERP só muda a URL (a do hub, no lugar de `127.0.0.1:8770`); o contrato do corpo é o do servertools e `origem: "quatrelati-erp"` será válida sem mudança aqui. O token ainda não existe: a sessão do agente manda o caminho do arquivo e a URL do hub, nunca o valor. Relator sem membro no ClickUp: o relato entra na fila mesmo assim e a resposta volta por `GET /relatos?relator=<sub>`; fica a confirmar quando o card for executado. O card do agente depende de o Daniel abrir a sessão lá.
      **Dono: Daniel Cambría** (executor: Dani BIT-AI).
      **Tipo: obra · Estimativa: 4h · Prazo: 2026-12-12**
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

- [x] **5 · DataTable único para as quatro tabelas do ERP** · PR #10 mesclada (`9cc8ae7`); em produção, 1.6.0: lint e build sem erro, 10 cenários de Playwright passando, e o Daniel conferiu as telas Pedidos, Clientes e Atividades em produção em 12/12/2026 · Consumido: 6h
      ClickUp: <https://app.clickup.com/t/17tr6jhhkny>
- [x] **6 · Endpoint de exportação CSV completa do log de atividades** · PR #10 mesclada (`9cc8ae7`); 49 testes de logs e csv passando (403 para admin, 401 sem login, cabeçalho de download), e o Daniel conferiu o CSV do log em produção em 12/12/2026 · Consumido: 2h
      ClickUp: <https://app.clickup.com/t/17tr6jhhknz>
- [x] **7 · Lançador "Seus apps" no cabeçalho do ERP (SDK do bit-auth)** · PR #12 mesclada (`70954d4`); em produção desde 12/12/2026 ~18:15 (GMT-3), 1.7.0: `/api/health` com `versao` 1.7.0, JS e CSS do componente 200, `/api/auth/cabecalho/apps` 401 sem sessão, e o Daniel confirmou o lançador funcionando com login real · Consumido: 3h
      ClickUp: <https://app.clickup.com/t/17tr6jhhktk>
- [x] **0 · `trust proxy` do backend em 1 salto** · PR #1 mesclada (`a541591`); em produção em 10/12/2026, com 32 logins forjados dando 30×401 e depois 429 · Consumido: 1h30
- [x] **1 · Login pelo bit-auth, onda A: fundação (`.npmrc`, Dockerfile com segredo de build, módulo do SDK e migração)** · PR #2 mesclada (`3b10b6e`); build de prova no cambrasair com o segredo `npm_token_bureau` saiu com código 0, `docker history` sem o token, `@bureau/auth-rp` 0.1.0 presente e sem `.npmrc` na imagem final · Consumido: 3h
- [x] **2 · Login pelo bit-auth, onda B: rotas `entrar`, `callback`, `sair`, `backchannel-logout`, vínculo pelo `sub` e sessão no servidor** · PR #3 mesclada (`4ee4530`); 494 testes passando com IdP falso (callback com state errado, `email_verified` falso, back-channel, `indeterminada` mantém a sessão) e o quadro de vendas lista por `is_vendedor`; sem rodar contra Postgres real nem contra o bit-auth, o que fica para o corte · Consumido: 5h
- [x] **3 · Login pelo bit-auth, onda C: frontend sem tokens no `localStorage`** · PR #4 mesclada (`ffd14b1`); `next build` passa, `localStorage` sem tokens, `FirstAccessModal` e link mágico removidos; o login e o logout contra o bit-auth de verdade ficam para o corte · Consumido: 3h
