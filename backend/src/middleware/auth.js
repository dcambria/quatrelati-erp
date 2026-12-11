// =====================================================
// Middleware de Autenticação JWT
// v1.1.0 - Removido fallback inseguro do JWT_SECRET
// =====================================================

const jwt = require('jsonwebtoken');

// JWT_SECRET deve ser definido no .env - sem fallback por segurança
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
    console.error('[AUTH] ERRO CRÍTICO: JWT_SECRET não definido no .env');
    console.error('[AUTH] A aplicação não pode funcionar sem JWT_SECRET configurado.');
    process.exit(1);
}

/**
 * Autenticação legada: token JWT no cabeçalho Authorization (login antigo)
 */
const authLegado = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({ error: 'Token não fornecido' });
    }

    const parts = authHeader.split(' ');

    if (parts.length !== 2) {
        return res.status(401).json({ error: 'Token malformado' });
    }

    const [scheme, token] = parts;

    if (!/^Bearer$/i.test(scheme)) {
        return res.status(401).json({ error: 'Token malformado' });
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        req.userId = decoded.id;
        req.userEmail = decoded.email;
        req.userNivel = decoded.nivel;
        return next();
    } catch (err) {
        if (err.name === 'TokenExpiredError') {
            return res.status(401).json({ error: 'Token expirado' });
        }
        return res.status(401).json({ error: 'Token inválido' });
    }
};

/**
 * Autenticação pela sessão do bit-auth (cookie opaco -> sessão no servidor).
 * Aplica a política local de expiração e a revalidação (C3): só 'revogada' derruba;
 * 'indeterminada' nunca derruba. A autorização (nível) segue local, em usuarios.
 */
const authBitAuth = async (req, res, next) => {
    const { COOKIE_SESSAO, lerCookies, opcoesDeCookie } = require('../utils/cookies');
    const { obterBitAuth, carregarSdk } = require('../services/bitAuth');
    const { criarSessoes, agoraEmSegundos } = require('../services/bitAuthSessoes');

    const id = lerCookies(req)[COOKIE_SESSAO];
    const sessoes = criarSessoes(req.db);
    const derrubar = async (local, cliente, motivo) => {
        await sessoes.remover(local.id);
        if (cliente) await cliente.encerrar(local.sessao); // C11 — nunca lança
        res.clearCookie(COOKIE_SESSAO, opcoesDeCookie());
        return res.status(401).json({ error: motivo });
    };

    try {
        const local = await sessoes.ler(id);
        if (!local) {
            res.clearCookie(COOKIE_SESSAO, opcoesDeCookie());
            return res.status(401).json({ error: 'Sessão inválida' });
        }

        const cliente = await obterBitAuth(req.db);
        const { sessaoLocalExpirou } = await carregarSdk();
        const agora = agoraEmSegundos();

        // Política indisponível não derruba ninguém: sem política, só a revalidação não roda
        const politica = await cliente.politica().catch(() => null);
        if (politica) {
            const expirou = sessaoLocalExpirou(politica, {
                iniciadaEm: local.iniciadaEm,
                ultimaAtividadeEm: local.ultimaAtividadeEm,
                agora,
            });
            if (expirou) return derrubar(local, cliente, 'Sessão expirada');
        }

        let ultimaRevalidacao = local.ultimaRevalidacao;
        let mudou = false;
        if (politica && (await cliente.precisaRevalidar(local.ultimaRevalidacao, { politica, agora }))) {
            const situacao = await cliente.revalidar(local.sessao);
            if (situacao === 'revogada') return derrubar(local, cliente, 'Acesso revogado');
            if (situacao === 'ativa') {
                ultimaRevalidacao = agora;
                mudou = true;
            }
            // 'indeterminada': segue, e tenta de novo na próxima requisição
        }

        const resultado = await req.db.query(
            'SELECT id, email, nivel, ativo FROM usuarios WHERE id = $1',
            [local.usuarioId]
        );
        const usuario = resultado.rows[0];
        if (!usuario || !usuario.ativo) return derrubar(local, cliente, 'Usuário inativo');

        // Escreve a atividade no máximo a cada 30 s, para não gravar a cada requisição
        if (mudou) {
            await sessoes.salvar(local.id, {
                sessao: local.sessao,
                ultimaAtividadeEm: agora,
                ultimaRevalidacao,
            });
        } else if (agora - local.ultimaAtividadeEm >= 30) {
            await sessoes.tocar(local.id, agora);
        }

        req.userId = usuario.id;
        req.userEmail = usuario.email;
        req.userNivel = usuario.nivel;
        req.bitAuthSessaoId = local.id;
        return next();
    } catch (err) {
        console.error('[AUTH] Erro ao validar sessão do bit-auth:', err.message);
        return res.status(503).json({ error: 'Autenticação indisponível' });
    }
};

/**
 * Middleware de autenticação
 * Cookie de sessão do bit-auth primeiro; o JWT Bearer só vale enquanto o login antigo estiver ativo.
 */
const authMiddleware = (req, res, next) => {
    const { COOKIE_SESSAO, lerCookies } = require('../utils/cookies');
    const { legacyAtivo } = require('../services/bitAuth');

    if (lerCookies(req)[COOKIE_SESSAO]) return authBitAuth(req, res, next);
    if (legacyAtivo()) return authLegado(req, res, next); // mantém as mensagens 401 de antes
    return res.status(401).json({ error: 'Não autenticado' });
};

/**
 * Middleware de autorização por nível
 * @param {string[]} niveisPermitidos - Array de níveis permitidos
 */
const authorize = (...niveisPermitidos) => {
    return (req, res, next) => {
        if (!req.userNivel) {
            return res.status(403).json({ error: 'Acesso negado' });
        }

        if (!niveisPermitidos.includes(req.userNivel)) {
            return res.status(403).json({
                error: 'Você não tem permissão para acessar este recurso'
            });
        }

        return next();
    };
};

/**
 * Middleware que permite acesso apenas para superadmin
 */
const superadminOnly = authorize('superadmin');

/**
 * Middleware que permite acesso para admin e superadmin
 */
const adminOnly = authorize('superadmin', 'admin');

module.exports = {
    authMiddleware,
    authorize,
    superadminOnly,
    adminOnly
};
