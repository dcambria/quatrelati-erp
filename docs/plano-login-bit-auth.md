# Plano: login do quatrelati-erp pelo @bureau/auth-rp 0.1.0

Data: 10/12/2026. Autoria: Daniel Cambría. Estado: PLANO, nada executado.

## Estado atual (medido)
- backend/src/routes/auth.js (820 linhas): login por senha (L52), refresh (L141), logout (L188), /me (L232), /profile (L254),
  forgot-password (L316), verify-magic-link (L374), set-initial-password (L451), change-password (L516),
  forgot-password-whatsapp (L580), verify-whatsapp-code (L684), reset-password (L746).
- backend/src/middleware/auth.js: authMiddleware valida JWT local (Bearer); popula req.userId/userEmail/userNivel.
- frontend/app/contexts/AuthContext.js: tokens em localStorage (accessToken/refreshToken).
- Backend é CommonJS, Node 22; o SDK é ESM (Node >= 20, dep única: jose).
- Sem Redis no compose; Postgres 15 é o armazenamento disponível.

## Desenho
1. Sessão no servidor (tabela `sessoes_bitauth` no Postgres) + cookie HttpOnly/Secure/SameSite=Lax. O SDK não guarda sessão.
   authMiddleware passa a ler o cookie, carregar a sessão, rodar precisaRevalidar/revalidar (só 'revogada' derruba;
   'indeterminada' nunca derruba) e popular req.userId/userEmail/userNivel como hoje. As rotas e o resto do backend não mudam.
2. Autorização continua local: `nivel`, `ativo`, `pode_visualizar_todos` seguem em `usuarios`. O bit-auth só autentica.
3. Rotas novas (backend, sob /api/auth, já roteadas pelo cloudflared): GET /entrar, GET /callback (query crua, não req.query),
   POST /sair (encerrar + montarLogout, navegação de topo por GET), POST /backchannel-logout, e /me mantida.
4. Vínculo: coluna `bit_auth_sub` (UNIQUE) em `usuarios`. No primeiro login: achar por sub; senão, por e-mail SOMENTE se
   claims.email_verified === true (booleano estrito, G4); gravar o sub; daí em diante achar pelo sub. Sem usuário local => 403.
5. armazenamento do fluxo e registroDeJti em tabelas Postgres (consumir = DELETE ... RETURNING, atômico).
6. Frontend: login vira botão "Entrar com bit-auth" => /api/auth/entrar; some o localStorage de tokens; api.js usa credentials
   same-origin (já é URL relativa /api); AuthContext lê /api/auth/me; logout faz POST /api/auth/sair e navega para a URL devolvida.
7. Sai do auth.js: senha local, refresh local, link mágico, WhatsApp/Twilio, set/change/reset-password, FirstAccessModal e
   colunas senha_hash/primeiro_acesso (coluna só some numa migração posterior, depois do corte estável).
8. ESM no CJS: `await import('@bureau/auth-rp')` num módulo único de inicialização (ou require(esm) do Node 22).
9. Dependência: .npmrc com @bureau:registry=https://packages.bureau-it.com/npm/ e _authToken=${NPM_TOKEN_BUREAU}; o índice só
   responde por VPN/allowlist, então o build da imagem no cambrasair precisa do token como build secret (não vai para a imagem).

## Ondas (cada uma entra como card ANTES de executar)
A. Fundação: .npmrc, módulo bitAuth (criarConfig), migração (bit_auth_sub, sessoes_bitauth, fluxo, jti), testes com IdP falso.
B. Backend: rotas entrar/callback/sair/backchannel, vínculo por sub, authMiddleware por sessão. Login antigo atrás de flag
   (AUTH_LEGACY=1) até o corte, para rollback sem rebuild.
C. Frontend: login, AuthContext, logout, remoção de tokens do localStorage.
D. Corte em produção: client criado, 4 usuários liberados, backup do banco ANTES da migração (nunca reverter backup sem
   consultar o Daniel), deploy pelo bit-infra, prova de login real, depois remoção do legado e das colunas.

## O que depende de terceiros
- bit-auth: criar o client do ERP em produção. URIs propostas:
  redirect https://erp.laticinioquatrelati.com.br/api/auth/callback
  post-logout https://erp.laticinioquatrelati.com.br/
  back-channel https://erp.laticinioquatrelati.com.br/api/auth/backchannel-logout
  quem entra: daniel.cambria@bureau-it.com, Wilson (admin), Camille (superadmin), Customer Care BIT BPO (superadmin) — os
  e-mails exatos saem do banco de produção, e cada um precisa de conta no bit-auth com e-mail verificado.
- bit-infra: segredo do client no cofre Bureau Infra => .env.prod (BIT_AUTH_ISSUER=https://auth.bureau-it.com,
  BIT_AUTH_CLIENT_ID, BIT_AUTH_CLIENT_SECRET, BIT_AUTH_REDIRECT_URI, BIT_AUTH_POST_LOGOUT_URI) e NPM_TOKEN_BUREAU como build
  secret no cambrasair.

## Riscos
- E-mail não verificado no IdP => ninguém entra (por desenho); conferir antes do corte.
- Sessão do ERP em uso no corte é invalidada: aviso ao pai do Daniel (vendas) e janela fora do horário comercial.
- Se o IdP cair, 'indeterminada' mantém a sessão; login novo fica indisponível. O flag AUTH_LEGACY é o plano B.

## Execução
Modelo recomendado: Opus 5.5 — fluxo de autenticação e sessão (erro caro e silencioso); as ondas C e a limpeza do legado
rodam bem em Sonnet 5.5.
