// =====================================================
// Testes unitários - lançador "Seus apps"
// SDK falso: o que se testa aqui é a cola do ERP (sessão, 401, guarda),
// não o componente, que mora no @bureau/auth-rp.
// =====================================================

const express = require('express');
const request = require('supertest');
const { criarLancador } = require('../../src/services/lancador');

const criarSdkFalso = () => {
    const guarda = { esquecer: jest.fn().mockResolvedValue() };
    const sdk = {
        GuardaEmMemoria: jest.fn(() => guarda),
        carregarLancador: jest.fn().mockResolvedValue(),
        montarCabecalho: jest.fn((app, { chaveDaSessao, prefixo }) => {
            app.get(`${prefixo}/apps`, (req, res) => res.json({ chave: chaveDaSessao(req) }));
            app.get(`${prefixo}/cabecalho.js`, (req, res) => res.type('js').send('// componente'));
        }),
    };
    return { sdk, guarda };
};

// Autenticação falsa: só passa com o cookie bitauth_sessao
const autenticar = (req, res, next) =>
    (req.headers.cookie || '').includes('bitauth_sessao=') ? next() : res.status(401).json({ error: 'Não autenticado' });

describe('lançador', () => {
    it('carregar grava a lista sob o id da sessão e nunca rejeita', async () => {
        const { sdk } = criarSdkFalso();
        const lancador = criarLancador({ carregarSdk: async () => sdk, autenticar });
        await lancador.carregar({ c: 1 }, { s: 1 }, 'sess-1');
        expect(sdk.carregarLancador).toHaveBeenCalledWith({ c: 1 }, { s: 1 }, expect.anything(), 'sess-1');

        sdk.carregarLancador.mockRejectedValueOnce(new Error('IdP fora'));
        await expect(lancador.carregar({}, {}, 'sess-2')).resolves.toBeUndefined();
    });

    it('esquecer apaga a lista da sessão e nunca rejeita', async () => {
        const { sdk, guarda } = criarSdkFalso();
        const lancador = criarLancador({ carregarSdk: async () => sdk, autenticar });
        await lancador.esquecer('sess-1');
        expect(guarda.esquecer).toHaveBeenCalledWith('sess-1');

        const quebrado = criarLancador({ carregarSdk: async () => { throw new Error('sem SDK'); }, autenticar });
        await expect(quebrado.esquecer('x')).resolves.toBeUndefined();
    });

    it('usa a mesma guarda no login e nas rotas', async () => {
        const { sdk } = criarSdkFalso();
        const lancador = criarLancador({ carregarSdk: async () => sdk, autenticar });
        await lancador.carregar({}, {}, 'a');
        lancador.rotas();
        await lancador.esquecer('a');
        expect(sdk.GuardaEmMemoria).toHaveBeenCalledTimes(1);
    });

    describe('rotas', () => {
        const montarApp = (lancador) => {
            const app = express();
            app.use('/api/auth', lancador.rotas());
            return app;
        };

        it('/apps exige sessão: 401 sem cookie', async () => {
            const { sdk } = criarSdkFalso();
            const res = await request(montarApp(criarLancador({ carregarSdk: async () => sdk, autenticar })))
                .get('/api/auth/cabecalho/apps');
            expect(res.status).toBe(401);
        });

        it('/apps com sessão entrega o id da sessão como chave da guarda', async () => {
            const { sdk } = criarSdkFalso();
            const res = await request(montarApp(criarLancador({ carregarSdk: async () => sdk, autenticar })))
                .get('/api/auth/cabecalho/apps')
                .set('Cookie', 'bitauth_sessao=abc123');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ chave: 'abc123' });
        });

        it('o JS do componente é público', async () => {
            const { sdk } = criarSdkFalso();
            const res = await request(montarApp(criarLancador({ carregarSdk: async () => sdk, autenticar })))
                .get('/api/auth/cabecalho/cabecalho.js');
            expect(res.status).toBe(200);
        });

        it('rotas de outros assuntos seguem adiante', async () => {
            const { sdk } = criarSdkFalso();
            const app = express();
            const lancador = criarLancador({ carregarSdk: async () => sdk, autenticar });
            app.use('/api/auth', lancador.rotas());
            app.get('/api/auth/outra', (req, res) => res.send('ok'));
            const res = await request(app).get('/api/auth/outra');
            expect(res.text).toBe('ok');
        });

        it('SDK que não carrega vira 503, não queda do processo', async () => {
            const lancador = criarLancador({ carregarSdk: async () => { throw new Error('sem SDK'); }, autenticar });
            const res = await request(montarApp(lancador)).get('/api/auth/cabecalho/cabecalho.js');
            expect(res.status).toBe(503);
        });
    });
});
