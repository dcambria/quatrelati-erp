// =====================================================
// Testes de Integração - GET /api/intercom/mini (bilhete por pessoa)
// =====================================================

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken } = require('../testHelper');
const intercomRoutes = require('../../src/routes/intercom');

const ENV = ['INTERCOM_MINI_TOKEN', 'INTERCOM_URL', 'INTERCOM_MODO_LATERAL'];

describe('GET /api/intercom/mini', () => {
    let app;
    let mockPool;
    let token;
    const salvo = {};
    let fetchOriginal;

    const resposta = (status, corpo) => ({ status, json: async () => corpo });

    beforeEach(() => {
        mockPool = createMockPool();
        app = createTestApp(mockPool);
        app.use('/api/intercom', intercomRoutes);
        token = generateTestToken({ id: 3, nivel: 'vendedor', pode_visualizar_todos: false });
        ENV.forEach((k) => { salvo[k] = process.env[k]; delete process.env[k]; });
        fetchOriginal = global.fetch;
        global.fetch = jest.fn();
    });

    afterEach(() => {
        ENV.forEach((k) => { if (salvo[k] === undefined) delete process.env[k]; else process.env[k] = salvo[k]; });
        global.fetch = fetchOriginal;
    });

    const chamar = () => request(app).get('/api/intercom/mini').set('Authorization', `Bearer ${token}`);

    it('exige login', async () => {
        const res = await request(app).get('/api/intercom/mini');
        expect(res.status).toBe(401);
    });

    it('vem desligado sem o token de aplicação e nem consulta o intercom', async () => {
        const res = await chamar();
        expect(res.body).toEqual({ ativo: false, url: null, origem: null });
        expect(global.fetch).not.toHaveBeenCalled();
        expect(res.headers['cache-control']).toBe('no-store');
    });

    it('informa lateral:true quando INTERCOM_MODO_LATERAL=1', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        process.env.INTERCOM_MODO_LATERAL = '1';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: 'sub-wilson' }] });
        global.fetch.mockResolvedValueOnce(resposta(201, { bilhete: 'b1', expira_em: 'x', url: '/mini?embutido=1#bilhete=b1' }));
        const res = await chamar();
        expect(res.body.lateral).toBe(true);
    });

    it('pede o bilhete com o sub da pessoa e devolve a URL do iframe', async () => {
        process.env.INTERCOM_MINI_TOKEN = 'segredo-de-teste';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: 'sub-wilson' }] });
        global.fetch.mockResolvedValueOnce(resposta(201, {
            bilhete: 'b1', expira_em: '2026-12-16T05:00:00Z', url: '/mini?embutido=1#bilhete=b1',
        }));

        const res = await chamar();

        expect(res.body).toEqual({
            ativo: true,
            url: 'https://intercom.bureau-it.com/mini?embutido=1#bilhete=b1',
            origem: 'https://intercom.bureau-it.com',
            lateral: false,
        });
        const [alvo, opcoes] = global.fetch.mock.calls[0];
        expect(String(alvo)).toBe('https://intercom.bureau-it.com/api/v1/internal/mini/bilhete-por-pessoa');
        expect(opcoes.method).toBe('POST');
        expect(opcoes.headers['X-Service-Token']).toBe('segredo-de-teste');
        expect(JSON.parse(opcoes.body)).toEqual({ sub: 'sub-wilson' });
        // o token nunca vai na resposta ao navegador
        expect(JSON.stringify(res.body)).not.toContain('segredo-de-teste');
    });

    it('aceita a URL já absoluta da mesma origem e recusa a de outra origem', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        mockPool.query.mockResolvedValue({ rows: [{ bit_auth_sub: 's' }] });
        global.fetch.mockResolvedValueOnce(resposta(201, { url: 'https://intercom.bureau-it.com/mini?embutido=1#bilhete=x' }));
        expect((await chamar()).body.ativo).toBe(true);

        global.fetch.mockResolvedValueOnce(resposta(201, { url: 'https://outro.exemplo.com/mini#bilhete=x' }));
        expect((await chamar()).body.ativo).toBe(false);
    });

    it('pessoa sem vínculo com o bit-auth fica sem mini app e não consulta o intercom', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: null }] });
        const res = await chamar();
        expect(res.body.ativo).toBe(false);
        expect(global.fetch).not.toHaveBeenCalled();
    });

    it('404 do intercom vira primeiro_acesso', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: 's' }] });
        global.fetch.mockResolvedValueOnce(resposta(404, { erro: 'pessoa_desconhecida' }));
        const res = await chamar();
        expect(res.body).toEqual({ ativo: false, url: null, origem: null, motivo: 'primeiro_acesso' });
    });

    it.each([401, 403, 429, 503])('%s do intercom esconde o mini app sem quebrar o ERP', async (status) => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: 's' }] });
        global.fetch.mockResolvedValueOnce(resposta(status, { erro: 'x' }));
        const res = await chamar();
        expect(res.status).toBe(200);
        expect(res.body.ativo).toBe(false);
    });

    it('falha de rede esconde o mini app', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        mockPool.query.mockResolvedValueOnce({ rows: [{ bit_auth_sub: 's' }] });
        global.fetch.mockRejectedValueOnce(new Error('rede'));
        const res = await chamar();
        expect(res.status).toBe(200);
        expect(res.body.ativo).toBe(false);
    });

    it('recusa base http (fora de localhost) e fica desligado', async () => {
        process.env.INTERCOM_MINI_TOKEN = 't';
        process.env.INTERCOM_URL = 'http://intercom.bureau-it.com';
        const res = await chamar();
        expect(res.body.ativo).toBe(false);
        expect(global.fetch).not.toHaveBeenCalled();
    });
});
