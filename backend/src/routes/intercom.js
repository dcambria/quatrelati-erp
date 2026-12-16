// =====================================================
// Rotas do mini app de chat da equipe (bit-intercom)
// v1.0.0 - Diz ao frontend, em tempo de execução, se o mini app está ligado e onde fica
// =====================================================
//
// O mini app embute o painel compacto do bit-intercom no menu lateral. Ele nasce desligado:
// só liga quando INTERCOM_MINI_URL está definida no ambiente do backend (sem rebuild do
// frontend), o que acontece depois que o tenant da Laticínio Quatrelati existe no bit-intercom.

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

// Só aceita https (ou http em localhost, para desenvolvimento) e devolve a URL normalizada
function urlDoMiniApp(bruta) {
    if (!bruta) return null;
    try {
        const u = new URL(bruta);
        const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
        if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
        if (u.username || u.password) return null;
        return u.toString();
    } catch {
        return null;
    }
}

/**
 * GET /api/intercom/mini
 * { ativo: boolean, url: string|null, origem: string|null }
 */
router.get('/mini', (req, res) => {
    const url = urlDoMiniApp(process.env.INTERCOM_MINI_URL);
    res.json({ ativo: Boolean(url), url, origem: url ? new URL(url).origin : null });
});

module.exports = router;
module.exports.urlDoMiniApp = urlDoMiniApp;
