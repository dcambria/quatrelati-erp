/**
 * ===========================================
 * Quatrelati - Rota de Contato Site Institucional
 * POST /api/contact
 * v1.1.0 - limitador, limite de tamanho e limpeza de caracteres de controle
 * ===========================================
 *
 * Rota pública (sem login) que envia e-mail ao responsável. Por ser aberta à internet,
 * tem limitador por IP e limite de tamanho em cada campo. O envio estruturado do SES
 * não aceita quebra de linha em cabeçalho, mas os campos são limpos mesmo assim, e o
 * e-mail escapa o HTML (ver emailService).
 */

const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();
const { sendContactEmail } = require('../services/emailService');

// 5 solicitações por IP a cada 15 minutos: um formulário de contato não precisa de mais
const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 5,
    message: { success: false, error: 'Muitas solicitações. Tente novamente em 15 minutos.' },
    standardHeaders: true,
    legacyHeaders: false,
});

// Tamanho máximo de cada campo, em caracteres
const LIMITES = { nome: 100, empresa: 120, email: 254, telefone: 30, mensagem: 3000 };

// Remove caracteres de controle (inclui CR e LF); na mensagem preserva a quebra de linha
function limpar(valor, preservarQuebra = false) {
    const padrao = preservarQuebra ? /[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
    return valor.replace(padrao, ' ').trim();
}

router.post('/', contactLimiter, async (req, res) => {
    const corpo = req.body || {};
    const campos = {};

    for (const campo of Object.keys(LIMITES)) {
        const valor = corpo[campo];
        if (typeof valor !== 'string' || !valor.trim()) {
            return res.status(400).json({ success: false, error: 'Todos os campos são obrigatórios.' });
        }
        if (valor.length > LIMITES[campo]) {
            return res.status(400).json({ success: false, error: `Campo ${campo} excede ${LIMITES[campo]} caracteres.` });
        }
        campos[campo] = limpar(valor, campo === 'mensagem');
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(campos.email)) {
        return res.status(400).json({ success: false, error: 'E-mail inválido.' });
    }

    try {
        await sendContactEmail(campos);
        return res.json({ success: true, message: 'Solicitação enviada! Em breve entraremos em contato.' });
    } catch (error) {
        console.error('[CONTACT] Erro:', error.message);
        return res.status(500).json({ success: false, error: 'Erro ao enviar solicitação. Tente novamente.' });
    }
});

module.exports = router;
