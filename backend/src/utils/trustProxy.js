// =====================================================
// Configuração do 'trust proxy' do Express
// Salto único e exato: o IP do cliente nunca é escolhido por ele
// =====================================================

/**
 * Número de saltos de proxy confiáveis entre a Cloudflare e o Express.
 * Hoje há um só: o cloudflared. Com `true` o Express aceitaria qualquer
 * X-Forwarded-For e o cliente escolheria o próprio req.ip, burlando os
 * limitadores de tentativa (ERR_ERL_PERMISSIVE_TRUST_PROXY).
 * Override: TRUST_PROXY_HOPS (inteiro >= 0). Valor inválido volta para 1.
 * @param {Object} env - process.env
 * @returns {number}
 */
function getTrustProxyHops(env = process.env) {
    const raw = env.TRUST_PROXY_HOPS;
    if (raw === undefined || raw === '') return 1;
    const hops = Number(raw);
    return Number.isInteger(hops) && hops >= 0 ? hops : 1;
}

module.exports = { getTrustProxyHops };
