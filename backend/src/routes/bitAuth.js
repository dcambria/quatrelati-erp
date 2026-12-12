// =====================================================
// Rotas do login pelo bit-auth
// v1.0.0 - entrar, callback, sair e backchannel-logout sobre @bureau/auth-rp
// O protocolo OIDC mora no pacote; aqui só ficam cookie, vínculo com usuarios e sessão.
// =====================================================

const express = require('express');
const {
    bitAuthConfigurado,
    carregarSdk,
    obterBitAuth,
    vincularUsuario,
} = require('../services/bitAuth');
const { criarSessoes } = require('../services/bitAuthSessoes');
const { COOKIE_SESSAO, COOKIE_FLUXO, lerCookies, opcoesDeCookie } = require('../utils/cookies');
const { entradaLimiter } = require('../middleware/rateLimit');
const { logActivity } = require('../middleware/activityLog');
const { authMiddleware } = require('../middleware/auth');
const { criarLancador } = require('../services/lancador');
const { getRealIP } = require('../utils/ipUtils');

const TTL_FLUXO_MS = 10 * 60 * 1000;

/**
 * Monta o router. `obterCliente(pool)` é injetável para os testes usarem um IdP falso.
 * @param {Object} opcoes
 * @param {Function} [opcoes.obterCliente] - (pool) => Promise<ClienteBitAuth>
 * @param {Object} [opcoes.lancador] - lançador de apps (injetável nos testes)
 */
const criarRotasBitAuth = ({
    obterCliente = obterBitAuth,
    lancador = criarLancador({ carregarSdk, autenticar: authMiddleware }),
} = {}) => {
    const router = express.Router();

    // Rotas do componente <bit-lancador>: /api/auth/cabecalho/*
    router.use(lancador.rotas());

    // Sem as cinco variáveis não há login pelo bit-auth: responde 503 em vez de lançar
    const exigirConfiguracao = (req, res, next) => {
        if (obterCliente === obterBitAuth && !bitAuthConfigurado()) {
            return res.status(503).json({ error: 'Login pelo bit-auth não configurado' });
        }
        return next();
    };

    // Recusa o acesso sem derrubar a conta local e sem deixar a sessão do IdP órfã (C11)
    const recusar = (req, res, status, codigo, mensagem) => {
        if (req.accepts(['json', 'html']) === 'html') {
            return res
                .status(status)
                .type('html')
                .send(
                    `<!doctype html><meta charset="utf-8"><title>Acesso negado</title>` +
                        `<p>${mensagem}</p><p><a href="/login">Voltar</a></p>`
                );
        }
        return res.status(status).json({ error: mensagem, codigo });
    };

    /**
     * GET /api/auth/entrar
     * Começa o login: guarda o fluxo e leva o navegador ao bit-auth.
     */
    router.get('/entrar', entradaLimiter, exigirConfiguracao, async (req, res) => {
        try {
            const cliente = await obterCliente(req.db);
            const { url, pendente } = await cliente.iniciarLogin({ destino: '/' });
            // O pendente amarra o state a este navegador (C6)
            res.cookie(COOKIE_FLUXO, pendente, opcoesDeCookie(process.env, { maxAge: TTL_FLUXO_MS }));
            return res.redirect(url);
        } catch (err) {
            console.error('[BIT-AUTH] Erro ao iniciar login:', err.name);
            return res.status(503).json({ error: 'Não foi possível iniciar o login' });
        }
    });

    /**
     * GET /api/auth/callback
     * Conclui o login com a query CRUA e cria a sessão local.
     */
    router.get('/callback', entradaLimiter, exigirConfiguracao, async (req, res) => {
        const url = req.originalUrl;
        const query = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
        const pendente = lerCookies(req)[COOKIE_FLUXO];
        res.clearCookie(COOKIE_FLUXO, opcoesDeCookie());

        if (!pendente) {
            return recusar(req, res, 400, 'fluxo_ausente', 'O login expirou. Tente entrar de novo.');
        }

        let cliente;
        let sessao;
        try {
            cliente = await obterCliente(req.db);
            sessao = await cliente.concluirLogin(query, pendente);
        } catch (err) {
            // O nome da classe basta; a mensagem pode carregar o retorno do IdP
            console.warn('[BIT-AUTH] Callback recusado:', err.name);
            return recusar(req, res, 400, 'callback_invalido', 'Não foi possível concluir o login.');
        }

        try {
            const { usuario, motivo } = await vincularUsuario(req.db, sessao.claims);
            if (!usuario) {
                await cliente.encerrar(sessao);
                console.warn('[BIT-AUTH] Login sem usuário local:', motivo);
                return recusar(
                    req,
                    res,
                    403,
                    motivo,
                    'Esta conta não tem acesso ao sistema de pedidos.'
                );
            }

            const id = await criarSessoes(req.db).criar(sessao, usuario.id);
            res.cookie(COOKIE_SESSAO, id, opcoesDeCookie());

            // Lista de apps do lançador, guardada sob o id novo da sessão (nunca rejeita)
            await lancador.carregar(cliente, sessao, id);

            // A tela de usuários lê o "último acesso" destes registros
            await logActivity(req.db, {
                userId: usuario.id,
                userNome: usuario.nome,
                userNivel: usuario.nivel,
                action: 'login',
                entity: 'auth',
                entityId: usuario.id,
                entityName: usuario.email,
                details: { metodo: 'bit-auth' },
                ipAddress: getRealIP(req),
                userAgent: req.get('User-Agent'),
            });
            return res.redirect(sessao.destinoPosLogin || '/');
        } catch (err) {
            console.error('[BIT-AUTH] Erro ao criar a sessão:', err.message);
            await cliente.encerrar(sessao);
            return res.status(500).json({ error: 'Erro ao concluir o login' });
        }
    });

    /**
     * POST /api/auth/sair
     * Encerra a sessão local, revoga o refresh e devolve a URL do end-session.
     * O frontend navega até ela (navegação de topo, nunca fetch).
     */
    router.post('/sair', exigirConfiguracao, async (req, res) => {
        const sessoes = criarSessoes(req.db);
        const local = await sessoes.ler(lerCookies(req)[COOKIE_SESSAO]);
        res.clearCookie(COOKIE_SESSAO, opcoesDeCookie());
        if (!local) return res.json({ redirect: '/' });

        await sessoes.remover(local.id);
        await lancador.esquecer(local.id);
        try {
            const cliente = await obterCliente(req.db);
            await cliente.encerrar(local.sessao);
            return res.json({ redirect: await cliente.montarLogout(local.sessao) });
        } catch (err) {
            console.error('[BIT-AUTH] Erro ao montar o logout:', err.name);
            return res.json({ redirect: '/' }); // a sessão local já foi encerrada
        }
    });

    /**
     * POST /api/auth/backchannel-logout
     * Aviso do bit-auth: valida o logout_token e derruba as sessões (por sid, ou todas do sub).
     */
    router.post(
        '/backchannel-logout',
        exigirConfiguracao,
        express.urlencoded({ extended: false, limit: '16kb' }),
        async (req, res) => {
            res.set('Cache-Control', 'no-store');
            try {
                const { ErroDeValidacao } = await carregarSdk();
                const cliente = await obterCliente(req.db);
                let aviso;
                try {
                    aviso = await cliente.validarAvisoDeLogout(req.body && req.body.logout_token);
                } catch (err) {
                    if (err instanceof ErroDeValidacao) return res.status(400).json({ error: 'invalid_request' });
                    throw err;
                }
                const derrubadas = await criarSessoes(req.db).removerPorAviso(aviso);
                for (const sessao of derrubadas) await cliente.encerrar(sessao); // C11
                return res.sendStatus(200);
            } catch (err) {
                console.error('[BIT-AUTH] Erro no back-channel:', err.name);
                return res.sendStatus(500);
            }
        }
    );

    return router;
};

module.exports = criarRotasBitAuth;
module.exports.criarRotasBitAuth = criarRotasBitAuth;
