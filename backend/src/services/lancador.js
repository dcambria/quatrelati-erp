// =====================================================
// Lançador "Seus apps" (cabeçalho dos bit-apps)
// v1.0.0 - Guarda em memória e as quatro rotas do @bureau/auth-rp 0.2.0
// O componente <bit-lancador> fala só com este backend, na mesma origem;
// o token da pessoa nunca vai ao navegador.
// =====================================================

const express = require('express');
const { COOKIE_SESSAO, lerCookies } = require('../utils/cookies');

const PREFIXO = '/cabecalho'; // montado sob /api/auth => /api/auth/cabecalho

/**
 * Cria o lançador. `carregarSdk` e `autenticar` são injetáveis para os testes.
 * @param {Object} opcoes
 * @param {Function} opcoes.carregarSdk - () => Promise<módulo do @bureau/auth-rp>
 * @param {Function} opcoes.autenticar - middleware que exige sessão válida (401 sem ela)
 */
const criarLancador = ({ carregarSdk, autenticar }) => {
    let pronto = null;

    // Uma guarda por processo: o SDK e a guarda nascem juntos, na primeira necessidade
    const iniciar = () => {
        if (!pronto) {
            pronto = carregarSdk()
                .then((sdk) => ({ sdk, guarda: new sdk.GuardaEmMemoria() }))
                .catch((erro) => {
                    pronto = null; // tenta de novo na próxima chamada
                    throw erro;
                });
        }
        return pronto;
    };

    /**
     * Lê a lista de apps e os logos no login e guarda sob o id da sessão do ERP
     * (criado agora, nunca reaproveitado: sem fixação). Nunca rejeita: IdP lento
     * ou fora vira lista "indisponível" e o login segue.
     */
    const carregar = async (cliente, sessao, idDaSessao) => {
        try {
            const { sdk, guarda } = await iniciar();
            await sdk.carregarLancador(cliente, sessao, guarda, idDaSessao);
        } catch (erro) {
            console.error('[LANCADOR] Lista de apps indisponível:', erro.name);
        }
    };

    /** Apaga a lista guardada da sessão (logout). Nunca rejeita. */
    const esquecer = async (idDaSessao) => {
        try {
            const { guarda } = await iniciar();
            await guarda.esquecer(idDaSessao);
        } catch (erro) {
            console.error('[LANCADOR] Erro ao esquecer a sessão:', erro.name);
        }
    };

    /**
     * Router com as rotas do componente. Sob /apps exige sessão válida do ERP
     * (mesma verificação das demais rotas); o JS e o CSS do componente são públicos.
     */
    const rotas = () => {
        const router = express.Router();
        const montado = iniciar()
            .then(({ sdk, guarda }) => {
                const sub = express.Router();
                sdk.montarCabecalho(sub, {
                    guarda,
                    chaveDaSessao: (req) => lerCookies(req)[COOKIE_SESSAO] || null,
                    prefixo: PREFIXO,
                });
                return sub;
            })
            .catch((erro) => {
                console.error('[LANCADOR] Não foi possível montar as rotas:', erro.name);
                return null;
            });

        router.use(async (req, res, next) => {
            if (!req.path.startsWith(`${PREFIXO}/`)) return next();
            const sub = await montado;
            if (!sub) return res.status(503).json({ error: 'Lançador indisponível' });
            if (req.path.startsWith(`${PREFIXO}/apps`)) {
                return autenticar(req, res, () => sub(req, res, next));
            }
            return sub(req, res, next);
        });
        return router;
    };

    return { carregar, esquecer, rotas };
};

module.exports = { criarLancador, PREFIXO };
