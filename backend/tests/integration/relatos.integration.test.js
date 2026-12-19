// =====================================================
// Testes de Integração - /api/relatos (botão "Relatar problema")
// =====================================================

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken } = require('../testHelper');
const relatosRoutes = require('../../src/routes/relatos');
const { version: VERSAO } = require('../../package.json');

const ENV = ['RELATOS_TOKEN', 'RELATOS_URL'];
const TOKEN_APP = 'token-do-app-de-teste';
const URL_HUB = 'https://hub.exemplo.test/agente';

describe('/api/relatos', () => {
    let app;
    let mockPool;
    let token;
    const salvo = {};
    let fetchOriginal;

    const resposta = (status, corpo) => ({ status, json: async () => corpo });
    const usuario = { id: 3, nome: 'Wilson Teste', email: 'wilson@example.com', nivel: 'vendedor', bit_auth_sub: 'sub-wilson' };
    const ligar = () => { process.env.RELATOS_TOKEN = TOKEN_APP; process.env.RELATOS_URL = URL_HUB; };

    beforeEach(() => {
        mockPool = createMockPool();
        app = createTestApp(mockPool);
        app.use('/api/relatos', relatosRoutes);
        token = generateTestToken({ id: 3, nivel: 'vendedor', pode_visualizar_todos: false });
        ENV.forEach((k) => { salvo[k] = process.env[k]; delete process.env[k]; });
        fetchOriginal = global.fetch;
        global.fetch = jest.fn();
        jest.spyOn(console, 'warn').mockImplementation(() => {});
        jest.spyOn(console, 'error').mockImplementation(() => {});
    });

    afterEach(() => {
        ENV.forEach((k) => { if (salvo[k] === undefined) delete process.env[k]; else process.env[k] = salvo[k]; });
        global.fetch = fetchOriginal;
        jest.restoreAllMocks();
    });

    const post = (corpo) => request(app).post('/api/relatos').set('Authorization', `Bearer ${token}`).send(corpo);
    const get = (caminho = '/api/relatos') => request(app).get(caminho).set('Authorization', `Bearer ${token}`);
    const corpoValido = { titulo: 'PDF do pedido não abre', descricao: 'Cliquei em baixar e veio em branco.', contexto: { url: 'https://erp/pedidos', navegador: 'Chrome' } };

    describe('desligado', () => {
        it.each([
            ['sem RELATOS_TOKEN', () => { process.env.RELATOS_URL = URL_HUB; }],
            ['sem RELATOS_URL', () => { process.env.RELATOS_TOKEN = TOKEN_APP; }],
            ['token só de espaços', () => { process.env.RELATOS_TOKEN = '   '; process.env.RELATOS_URL = URL_HUB; }],
            ['URL http fora de localhost', () => { process.env.RELATOS_TOKEN = TOKEN_APP; process.env.RELATOS_URL = 'http://hub.exemplo.test'; }],
            ['URL com credencial', () => { process.env.RELATOS_TOKEN = TOKEN_APP; process.env.RELATOS_URL = 'https://u:s@hub.exemplo.test'; }],
            ['URL inválida', () => { process.env.RELATOS_TOKEN = TOKEN_APP; process.env.RELATOS_URL = 'não é url'; }],
        ])('%s: POST, GET e estado respondem 404 e o agente não é chamado', async (_nome, preparar) => {
            preparar();
            expect((await post(corpoValido)).status).toBe(404);
            expect((await get()).status).toBe(404);
            expect((await get('/api/relatos/estado')).status).toBe(404);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it('responde 404 até para quem não está logado', async () => {
            const res = await request(app).get('/api/relatos/estado');
            expect(res.status).toBe(404);
        });
    });

    describe('ligado', () => {
        beforeEach(ligar);

        it('exige login', async () => {
            expect((await request(app).get('/api/relatos/estado')).status).toBe(401);
            expect((await request(app).post('/api/relatos').send(corpoValido)).status).toBe(401);
        });

        it('estado responde ativo sem consultar o agente', async () => {
            const res = await get('/api/relatos/estado');
            expect(res.status).toBe(200);
            expect(res.body).toEqual({ ativo: true });
            expect(res.headers['cache-control']).toBe('no-store');
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it('aceita http em localhost (desenvolvimento)', async () => {
            process.env.RELATOS_URL = 'http://127.0.0.1:8770';
            expect((await get('/api/relatos/estado')).status).toBe(200);
        });

        it('repassa o relato com o sub da sessão, o Bearer do app e o contrato do servertools', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce(resposta(201, { id: 'rel-42' }));

            // O corpo tenta se passar por outra pessoa: tem de ser ignorado
            const res = await post({ ...corpoValido, relator: { sub: 'sub-intruso', nome: 'Intruso' }, origem: 'outro', sub: 'sub-intruso' });

            expect(res.status).toBe(201);
            expect(res.body).toEqual({ id: 'rel-42' });
            expect(mockPool.query).toHaveBeenCalledWith(expect.stringContaining('bit_auth_sub'), [3]);

            const [alvo, opcoes] = global.fetch.mock.calls[0];
            expect(String(alvo)).toBe('https://hub.exemplo.test/agente/relatos');
            expect(opcoes.method).toBe('POST');
            expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN_APP}`);
            expect(opcoes.headers['Content-Type']).toBe('application/json');
            expect(JSON.parse(opcoes.body)).toEqual({
                origem: 'quatrelati-erp',
                relator: { sub: 'sub-wilson', nome: 'Wilson Teste', email: 'wilson@example.com', papeis: ['vendedor'] },
                texto: 'PDF do pedido não abre\n\nCliquei em baixar e veio em branco.',
                contexto: { versao: VERSAO, url: 'https://erp/pedidos', navegador: 'Chrome' },
                anexos: [],
            });
            // O token nunca volta ao navegador
            expect(JSON.stringify(res.body)).not.toContain(TOKEN_APP);
        });

        it('base sem caminho e com barra no fim vira {base}/relatos', async () => {
            process.env.RELATOS_URL = 'https://hub.exemplo.test/';
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce(resposta(201, { id: 'x' }));
            await post(corpoValido);
            expect(String(global.fetch.mock.calls[0][0])).toBe('https://hub.exemplo.test/relatos');
        });

        it('contexto ausente vira campos vazios e textos são cortados no limite', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce(resposta(201, { id: 'x' }));
            await post({ titulo: '  Título  ', descricao: '  corpo  ', contexto: { url: 'u'.repeat(3000), navegador: 5 } });
            const enviado = JSON.parse(global.fetch.mock.calls[0][1].body);
            expect(enviado.texto).toBe('Título\n\ncorpo');
            expect(enviado.contexto.url).toHaveLength(2000);
            expect(enviado.contexto.navegador).toBe('');

            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce(resposta(201, { id: 'y' }));
            await post({ titulo: 't', descricao: 'd' });
            expect(JSON.parse(global.fetch.mock.calls[1][1].body).contexto).toEqual({ versao: VERSAO, url: '', navegador: '' });
        });

        it.each([
            [{}, /título/],
            [{ titulo: '   ', descricao: 'x' }, /título/],
            [{ titulo: 'x'.repeat(151), descricao: 'x' }, /150/],
            [{ titulo: 'x' }, /Descreva/],
            [{ titulo: 'x', descricao: 42 }, /Descreva/],
            [{ titulo: 'x', descricao: 'y'.repeat(5001) }, /5000/],
        ])('recusa corpo inválido %#', async (corpo, mensagem) => {
            const res = await post(corpo);
            expect(res.status).toBe(400);
            expect(res.body.error).toMatch(mensagem);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it('conta sem vínculo com o bit-auth recebe 409 e o agente não é chamado', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ ...usuario, bit_auth_sub: null }] });
            const res = await post(corpoValido);
            expect(res.status).toBe(409);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it.each([
            [401, 'token-recusado'],
            [403, 'token-recusado'],
            [404, 'agente-sem-rota'],
            [500, 'http-500'],
        ])('agente responde %s: 502 com motivo %s', async (status, motivo) => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce(resposta(status, {}));
            const res = await post(corpoValido);
            expect(res.status).toBe(502);
            expect(res.body.motivo).toBe(motivo);
        });

        it('falha de rede vira 502 indisponivel', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockRejectedValueOnce(new Error('rede'));
            const res = await post(corpoValido);
            expect(res.status).toBe(502);
            expect(res.body.motivo).toBe('indisponivel');
        });

        it('201 sem id vira 502 resposta-invalida', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            global.fetch.mockResolvedValueOnce({ status: 201, json: async () => { throw new Error('não é json'); } });
            const res = await post(corpoValido);
            expect(res.status).toBe(502);
            expect(res.body.motivo).toBe('resposta-invalida');
        });

        it('erro do banco no envio vira 500', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('banco'));
            expect((await post(corpoValido)).status).toBe(500);
        });

        it('lista os relatos do próprio usuário pelo sub da sessão', async () => {
            const lista = [{ id: 'rel-1', criado_em: '2026-12-19T10:00:00-03:00', resumo: 'PDF', estado: 'recebido' }];
            mockPool.query.mockResolvedValueOnce({ rows: [{ ...usuario, bit_auth_sub: 'sub com/barra' }] });
            global.fetch.mockResolvedValueOnce(resposta(200, lista));

            const res = await get('/api/relatos?relator=sub-intruso');

            expect(res.status).toBe(200);
            expect(res.body).toEqual(lista);
            const [alvo, opcoes] = global.fetch.mock.calls[0];
            expect(String(alvo)).toBe('https://hub.exemplo.test/agente/relatos?relator=sub%20com%2Fbarra');
            expect(opcoes.method).toBe('GET');
            expect(opcoes.headers.Authorization).toBe(`Bearer ${TOKEN_APP}`);
        });

        it('lista vazia para conta sem vínculo, sem consultar o agente', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [] });
            const res = await get();
            expect(res.status).toBe(200);
            expect(res.body).toEqual([]);
            expect(global.fetch).not.toHaveBeenCalled();
        });

        it.each([
            ['rede', () => global.fetch.mockRejectedValueOnce(new Error('rede')), 'indisponivel'],
            ['401', () => global.fetch.mockResolvedValueOnce(resposta(401, {})), 'token-recusado'],
            ['corpo não é lista', () => global.fetch.mockResolvedValueOnce(resposta(200, { x: 1 })), 'resposta-invalida'],
        ])('listagem com falha (%s) vira 502', async (_nome, preparar, motivo) => {
            mockPool.query.mockResolvedValueOnce({ rows: [usuario] });
            preparar();
            const res = await get();
            expect(res.status).toBe(502);
            expect(res.body.motivo).toBe(motivo);
        });

        it('erro do banco na listagem vira 500', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('banco'));
            expect((await get()).status).toBe(500);
        });
    });
});
