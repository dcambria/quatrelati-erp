// =====================================================
// Rotas do mini app de chat da equipe (bit-intercom)
// v2.1.0 - Informa `lateral` (INTERCOM_MODO_LATERAL=1) para o ERP ligar o modo lateral do painel
// v2.0.0 - O backend pede o bilhete de uso único por pessoa ao bit-intercom
// =====================================================
//
// O mini app embute a /mini do bit-intercom no menu lateral. O iframe não usa cookie: o
// servidor do ERP, com um token de aplicação preso ao espaço da Quatrelati (escopo
// internal:mini), pede um bilhete para a pessoa que abriu o ERP (o `sub` do bit-auth) em
// POST {INTERCOM_URL}/api/v1/internal/mini/bilhete-por-pessoa. O bilhete vale 60 s e uma troca.
//
// Nasce desligado: só liga com INTERCOM_MINI_TOKEN no ambiente do backend (sem rebuild do
// frontend). Contrato: docs/api/contrato-servico.md, seção 7, no repositório do bit-intercom.
// O token nasce pelo Bureau e vai ao 1Password; nunca entra em código, log ou resposta.

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

const INTERCOM_URL_PADRAO = 'https://intercom.bureau-it.com';
const TEMPO_LIMITE_MS = 5000;

// Base do intercom: só https (ou http em localhost, para desenvolvimento), sem credencial
function baseDoIntercom() {
    try {
        const u = new URL(process.env.INTERCOM_URL || INTERCOM_URL_PADRAO);
        const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
        if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
        if (u.username || u.password) return null;
        return u;
    } catch {
        return null;
    }
}

const DESLIGADO = { ativo: false, url: null, origem: null };

/**
 * GET /api/intercom/mini
 * { ativo, url, origem } e, quando a pessoa ainda não entrou no intercom,
 * { ativo: false, motivo: 'primeiro_acesso' }. Nunca devolve o token nem guarda o bilhete.
 */
router.get('/mini', async (req, res) => {
    res.set('Cache-Control', 'no-store');

    const token = process.env.INTERCOM_MINI_TOKEN;
    const base = baseDoIntercom();
    if (!token || !base) return res.json(DESLIGADO);

    try {
        const { rows } = await req.db.query('SELECT bit_auth_sub FROM usuarios WHERE id = $1', [req.userId]);
        const sub = rows[0]?.bit_auth_sub;
        if (!sub) return res.json(DESLIGADO);

        const resposta = await fetch(new URL('/api/v1/internal/mini/bilhete-por-pessoa', base), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-Service-Token': token },
            body: JSON.stringify({ sub }),
            signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        });

        if (resposta.status === 404) {
            // O intercom nunca viu essa pessoa: ela entra uma vez no espaço e volta
            return res.json({ ...DESLIGADO, motivo: 'primeiro_acesso' });
        }
        if (resposta.status !== 201) {
            // 401, 403, 429, 503: o mini app some em vez de quebrar o ERP; o motivo vai ao log
            const corpo = await resposta.json().catch(() => ({}));
            console.warn(`[INTERCOM] bilhete recusado: ${resposta.status} ${corpo?.erro || corpo?.error || ''}`.trim());
            return res.json(DESLIGADO);
        }

        const dados = await resposta.json();
        const url = new URL(dados.url, base);
        // A URL do bilhete tem de ser da mesma origem que o backend contactou
        if (url.origin !== base.origin) return res.json(DESLIGADO);
        // lateral: o bit-intercom já entende ?lateral=1 (tema, ações e moldura por postMessage).
        // Liga com INTERCOM_MODO_LATERAL=1 só depois de o intercom novo estar no ar.
        return res.json({ ativo: true, url: url.toString(), origem: base.origin, lateral: process.env.INTERCOM_MODO_LATERAL === '1' });
    } catch (erro) {
        console.warn(`[INTERCOM] mini app indisponível: ${erro.name}`);
        return res.json(DESLIGADO);
    }
});

module.exports = router;
