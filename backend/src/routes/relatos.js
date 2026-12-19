// =====================================================
// Rotas de relatos de problema (bit-pendencias-agente)
// v1.0.0 - Botão "Relatar problema": o backend repassa o relato com o token do app
// =====================================================
//
// Contrato: bit-servertools/docs/superpowers/specs/2026-10-07-relatos-painel-design.md,
// seção Contrato (POST /relatos e GET /relatos?relator=<sub>, Bearer próprio do app).
// O ERP não chega ao agente diretamente (a porta dele é só loopback no Mac do Daniel): o relato
// vai ao walkia-hub, e o agente o colhe na resposta do push que já faz ao hub. Por isso a base
// vem de RELATOS_URL e o ERP só acrescenta /relatos.
//
// Nasce desligado: sem RELATOS_TOKEN (ou sem RELATOS_URL válida) todas as rotas respondem 404 e o
// frontend esconde o botão. O token nunca vai ao navegador, a log nem a resposta.
// Identidade SEMPRE da sessão: o `sub` vem do vínculo do usuário logado com o bit-auth, nunca do
// corpo da requisição; nome, e-mail e nível também vêm do banco.

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { version: VERSAO } = require('../../package.json');

const ORIGEM = 'quatrelati-erp';
const TEMPO_LIMITE_MS = 10000;
const LIMITES = { titulo: 150, descricao: 5000, url: 2000, navegador: 500 };

// Base do agente: só https (ou http em localhost, para desenvolvimento), sem credencial
function baseDosRelatos() {
    const bruta = (process.env.RELATOS_URL || '').trim();
    if (!bruta) return null;
    try {
        const u = new URL(bruta);
        const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
        if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) return null;
        if (u.username || u.password) return null;
        return u;
    } catch {
        return null;
    }
}

function configuracao() {
    const token = (process.env.RELATOS_TOKEN || '').trim();
    const base = baseDosRelatos();
    return token && base ? { token, base } : null;
}

// Desligado: a rota "não existe" para ninguém, logado ou não
router.use((req, res, next) => {
    const config = configuracao();
    if (!config) return res.status(404).json({ error: 'Rota não encontrada' });
    req.relatos = config;
    return next();
});

router.use(authMiddleware);

router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

// Monta a URL do agente: base + /relatos, preservando um prefixo de caminho da base
function urlDoAgente(base, consulta = '') {
    const caminho = `${base.pathname.replace(/\/+$/, '')}/relatos`;
    return new URL(`${caminho}${consulta}`, base.origin);
}

async function chamarAgente(config, consulta, init) {
    try {
        return await fetch(urlDoAgente(config.base, consulta), {
            ...init,
            headers: { ...(init.headers || {}), Authorization: `Bearer ${config.token}` },
            signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        });
    } catch (erro) {
        // Recusado, DNS, timeout: para quem relata é tudo "agente fora"
        console.warn(`[RELATOS] agente indisponível: ${erro.name}`);
        return null;
    }
}

function motivoHttp(status) {
    if (status === 401 || status === 403) return 'token-recusado';
    if (status === 404) return 'agente-sem-rota';
    return `http-${status}`;
}

async function usuarioLogado(req) {
    const { rows } = await req.db.query(
        'SELECT id, nome, email, nivel, bit_auth_sub FROM usuarios WHERE id = $1',
        [req.userId]
    );
    return rows[0] || null;
}

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function validar(body) {
    if (!body || typeof body !== 'object') return 'Corpo inválido.';
    if (typeof body.titulo !== 'string' || !body.titulo.trim()) return 'Informe um título.';
    if (body.titulo.trim().length > LIMITES.titulo) return `O título passa de ${LIMITES.titulo} caracteres.`;
    if (typeof body.descricao !== 'string' || !body.descricao.trim()) return 'Descreva o problema.';
    if (body.descricao.trim().length > LIMITES.descricao) return `A descrição passa de ${LIMITES.descricao} caracteres.`;
    return null;
}

/**
 * GET /api/relatos/estado
 * 200 { ativo: true } quando ligado; 404 quando desligado. Não consulta o agente.
 */
router.get('/estado', (req, res) => res.json({ ativo: true }));

/**
 * POST /api/relatos
 * Corpo: { titulo, descricao, contexto?: { url, navegador } }. Devolve 201 { id }.
 */
router.post('/', async (req, res) => {
    const erro = validar(req.body);
    if (erro) return res.status(400).json({ error: erro });

    try {
        const usuario = await usuarioLogado(req);
        if (!usuario?.bit_auth_sub) {
            return res.status(409).json({ error: 'Sua conta ainda não está ligada ao bit-auth; fale com o suporte.' });
        }

        const ctx = req.body.contexto && typeof req.body.contexto === 'object' ? req.body.contexto : {};
        const contrato = {
            origem: ORIGEM,
            relator: {
                sub: usuario.bit_auth_sub,
                nome: usuario.nome,
                email: usuario.email,
                papeis: usuario.nivel ? [usuario.nivel] : [],
            },
            texto: `${req.body.titulo.trim()}\n\n${req.body.descricao.trim()}`,
            contexto: {
                versao: VERSAO,
                url: texto(ctx.url, LIMITES.url),
                navegador: texto(ctx.navegador, LIMITES.navegador),
            },
            anexos: [],
        };

        const resposta = await chamarAgente(req.relatos, '', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(contrato),
        });
        if (!resposta) return res.status(502).json({ error: 'Não foi possível enviar agora. Tente de novo.', motivo: 'indisponivel' });
        if (resposta.status !== 201) {
            const motivo = motivoHttp(resposta.status);
            console.warn(`[RELATOS] envio recusado: ${resposta.status}`);
            return res.status(502).json({ error: 'Não foi possível enviar agora. Tente de novo.', motivo });
        }
        const dados = await resposta.json().catch(() => null);
        if (typeof dados?.id !== 'string') {
            return res.status(502).json({ error: 'Não foi possível enviar agora. Tente de novo.', motivo: 'resposta-invalida' });
        }
        return res.status(201).json({ id: dados.id });
    } catch (falha) {
        console.error('[RELATOS] erro ao enviar relato:', falha.message);
        return res.status(500).json({ error: 'Erro ao enviar o relato' });
    }
});

/**
 * GET /api/relatos
 * Os relatos do próprio usuário logado, pelo `sub` da sessão.
 */
router.get('/', async (req, res) => {
    try {
        const usuario = await usuarioLogado(req);
        if (!usuario?.bit_auth_sub) return res.json([]);

        const resposta = await chamarAgente(req.relatos, `?relator=${encodeURIComponent(usuario.bit_auth_sub)}`, { method: 'GET' });
        if (!resposta) return res.status(502).json({ error: 'Não foi possível buscar seus relatos agora.', motivo: 'indisponivel' });
        if (resposta.status !== 200) {
            return res.status(502).json({ error: 'Não foi possível buscar seus relatos agora.', motivo: motivoHttp(resposta.status) });
        }
        const lista = await resposta.json().catch(() => null);
        if (!Array.isArray(lista)) {
            return res.status(502).json({ error: 'Não foi possível buscar seus relatos agora.', motivo: 'resposta-invalida' });
        }
        return res.json(lista);
    } catch (falha) {
        console.error('[RELATOS] erro ao listar relatos:', falha.message);
        return res.status(500).json({ error: 'Erro ao buscar os relatos' });
    }
});

module.exports = router;
