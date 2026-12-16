// =====================================================
// Testes de Integração - GET /api/intercom/mini
// =====================================================

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken } = require('../testHelper');
const intercomRoutes = require('../../src/routes/intercom');

describe('GET /api/intercom/mini', () => {
    let app;
    let token;
    const original = process.env.INTERCOM_MINI_URL;

    beforeEach(() => {
        app = createTestApp(createMockPool());
        app.use('/api/intercom', intercomRoutes);
        token = generateTestToken({ id: 3, nivel: 'vendedor', pode_visualizar_todos: false });
        delete process.env.INTERCOM_MINI_URL;
    });

    afterAll(() => {
        if (original === undefined) delete process.env.INTERCOM_MINI_URL;
        else process.env.INTERCOM_MINI_URL = original;
    });

    it('exige login', async () => {
        const res = await request(app).get('/api/intercom/mini');
        expect(res.status).toBe(401);
    });

    it('vem desligado quando a variável não existe', async () => {
        const res = await request(app).get('/api/intercom/mini').set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ ativo: false, url: null, origem: null });
    });

    it('liga com uma URL https e devolve a origem para a checagem do postMessage', async () => {
        process.env.INTERCOM_MINI_URL = 'https://intercom.bureau-it.com/painel?modo=compacto';
        const res = await request(app).get('/api/intercom/mini').set('Authorization', `Bearer ${token}`);
        expect(res.body.ativo).toBe(true);
        expect(res.body.origem).toBe('https://intercom.bureau-it.com');
        expect(res.body.url).toBe('https://intercom.bureau-it.com/painel?modo=compacto');
    });

    it.each([
        'http://intercom.bureau-it.com/painel',
        'javascript:alert(1)',
        'https://usuario:senha@intercom.bureau-it.com/painel',
        'isso nao e url',
    ])('recusa %s e fica desligado', async (valor) => {
        process.env.INTERCOM_MINI_URL = valor;
        const res = await request(app).get('/api/intercom/mini').set('Authorization', `Bearer ${token}`);
        expect(res.body.ativo).toBe(false);
    });

    it('aceita http só em localhost, para desenvolvimento', async () => {
        process.env.INTERCOM_MINI_URL = 'http://localhost:5370/painel?modo=compacto';
        const res = await request(app).get('/api/intercom/mini').set('Authorization', `Bearer ${token}`);
        expect(res.body.ativo).toBe(true);
    });
});
