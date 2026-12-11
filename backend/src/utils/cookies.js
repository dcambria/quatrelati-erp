// =====================================================
// Leitura de cookies e opções do login pelo bit-auth
// v1.0.0 - Sem dependência extra: o backend só precisa ler dois cookies
// =====================================================

const COOKIE_SESSAO = 'bitauth_sessao';
const COOKIE_FLUXO = 'bitauth_fluxo';

/**
 * Lê os cookies do cabeçalho Cookie.
 * @param {Object} req
 * @returns {Object} nome -> valor
 */
const lerCookies = (req) => {
    const saida = {};
    for (const parte of (req.headers.cookie || '').split(';')) {
        const igual = parte.indexOf('=');
        if (igual <= 0) continue;
        const nome = parte.slice(0, igual).trim();
        try {
            saida[nome] = decodeURIComponent(parte.slice(igual + 1).trim());
        } catch {
            // cookie malformado é ignorado
        }
    }
    return saida;
};

/**
 * Opções do cookie: HttpOnly, SameSite=Lax e Secure quando o redirect do bit-auth é https
 * (o callback é uma navegação de topo vinda do IdP, que o Lax deixa passar).
 */
const opcoesDeCookie = (env = process.env, extras = {}) => ({
    httpOnly: true,
    secure: String(env.BIT_AUTH_REDIRECT_URI || '').startsWith('https://'),
    sameSite: 'lax',
    path: '/',
    ...extras,
});

module.exports = { COOKIE_SESSAO, COOKIE_FLUXO, lerCookies, opcoesDeCookie };
