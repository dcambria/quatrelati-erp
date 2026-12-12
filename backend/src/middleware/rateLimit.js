// =====================================================
// Middleware de Rate Limiting
// v2.0.0 - Só as rotas de entrada do bit-auth; os limitadores de senha saíram com o login antigo
// =====================================================

const rateLimit = require('express-rate-limit');

/**
 * Limita o início e o retorno do login (cada pedido grava no registro do fluxo).
 * 30 por minuto por IP; o IP vem de `req.ip`, que respeita o `trust proxy` de 1 salto.
 */
const entradaLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    message: {
        error: 'Muitas tentativas de entrada. Tente novamente em 1 minuto.'
    },
    standardHeaders: true,
    legacyHeaders: false,
});

module.exports = { entradaLimiter };
