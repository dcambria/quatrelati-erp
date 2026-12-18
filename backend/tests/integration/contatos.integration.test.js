// =====================================================
// Testes de Integração - Contatos do site (/api/contatos)
// Pool, SES e log de atividades simulados; o JWT usa o authMiddleware de teste do setup.js.
// =====================================================

const request = require('supertest');
const express = require('express');
const { createMockPool, generateTestToken } = require('../testHelper');

jest.mock('../../src/services/emailService', () => ({
    sendReplyEmail: jest.fn().mockResolvedValue({ messageId: 'x' }),
}));
jest.mock('../../src/middleware/activityLog', () => ({
    activityLogMiddleware: () => (req, res, next) => next(),
    logActivity: jest.fn().mockResolvedValue(undefined),
}));

const { sendReplyEmail } = require('../../src/services/emailService');
const { logActivity } = require('../../src/middleware/activityLog');

const CHAVE = 'chave-do-site-teste';
const UUID = '123e4567-e89b-42d3-a456-426614174000';

// Cada teste carrega a rota num módulo novo: zera o limitador por IP e relê a SITE_API_KEY
function criar() {
    process.env.SITE_API_KEY = CHAVE;
    let router;
    jest.isolateModules(() => { router = require('../../src/routes/contatos'); });
    const pool = createMockPool();
    const app = express();
    app.use((req, res, next) => { req.db = pool; next(); });
    app.use(express.json());
    app.use('/api/contatos', router);
    return { app, pool };
}

const auth = (nivel = 'admin') => ({ Authorization: `Bearer ${generateTestToken({ id: 5, nivel })}` });
const valido = { nome: ' Maria ', empresa: ' Mercado ', email: ' MARIA@Exemplo.com ', telefone: ' 11 9 ', mensagem: ' Quero orçamento ' };

describe('Contatos Routes Integration', () => {
    let app;
    let pool;
    let erro;
    let log;

    beforeEach(() => {
        ({ app, pool } = criar());
        erro = jest.spyOn(console, 'error').mockImplementation(() => {});
        log = jest.spyOn(console, 'log').mockImplementation(() => {});
        sendReplyEmail.mockClear();
        logActivity.mockClear();
    });
    afterEach(() => { erro.mockRestore(); log.mockRestore(); });

    describe('POST /api/contatos (site, com API Key)', () => {
        it('recusa sem a chave', async () => {
            const r = await request(app).post('/api/contatos').send(valido);
            expect(r.status).toBe(401);
        });

        it('grava o contato normalizando os campos', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 9, recebido_em: '2026-12-17T10:00:00Z' }] });
            const r = await request(app).post('/api/contatos').set('X-Api-Key', CHAVE).send(valido);
            expect(r.status).toBe(201);
            expect(r.body).toMatchObject({ success: true, id: 9 });
            expect(pool.query.mock.calls[0][1]).toEqual(['Maria', 'Mercado', 'maria@exemplo.com', '11 9', 'Quero orçamento', 'contato', null, 'novo']);
        });

        it('aceita tipo download_lead com token UUID e status pendente, e campos opcionais vazios', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 10, recebido_em: 'x' }] });
            const r = await request(app).post('/api/contatos').set('X-Api-Key', CHAVE)
                .send({ nome: 'Ana', mensagem: 'Ficha', tipo: 'download_lead', token: UUID, status: 'pendente' });
            expect(r.status).toBe(201);
            expect(pool.query.mock.calls[0][1]).toEqual(['Ana', null, null, null, 'Ficha', 'download_lead', UUID, 'pendente']);
        });

        it.each([
            [{ ...valido, token: 'nao-uuid' }, 'token deve ser um UUID válido'],
            [{ ...valido, tipo: 'outro' }, 'tipo inválido'],
            [{ ...valido, status: 'convertido' }, 'status inválido para criação'],
            [{ empresa: 'X' }, 'Campos nome e mensagem são obrigatórios'],
        ])('valida a entrada %#', async (corpo, trecho) => {
            const r = await request(app).post('/api/contatos').set('X-Api-Key', CHAVE).send(corpo);
            expect(r.status).toBe(400);
            expect(r.body.error).toContain(trecho);
            expect(pool.query).not.toHaveBeenCalled();
        });

        it('responde 500 quando o banco falha', async () => {
            pool.query.mockRejectedValueOnce(new Error('db'));
            const r = await request(app).post('/api/contatos').set('X-Api-Key', CHAVE).send(valido);
            expect(r.status).toBe(500);
        });
    });

    describe('rastreamento público de lead', () => {
        it('pixel com UUID confirma o lead e devolve o GIF', async () => {
            pool.query.mockResolvedValueOnce({ rowCount: 1 });
            const r = await request(app).get(`/api/contatos/pixel/${UUID}`);
            expect(r.status).toBe(200);
            expect(r.headers['content-type']).toContain('image/gif');
            expect(pool.query).toHaveBeenCalledTimes(1);
        });

        it('pixel com token inválido devolve o GIF sem tocar o banco', async () => {
            const r = await request(app).get('/api/contatos/pixel/lixo');
            expect(r.status).toBe(200);
            expect(pool.query).not.toHaveBeenCalled();
        });

        it('pixel não expõe erro do banco', async () => {
            pool.query.mockRejectedValueOnce(new Error('db'));
            const r = await request(app).get(`/api/contatos/pixel/${UUID}`);
            expect(r.status).toBe(200);
        });

        it('confirmar redireciona para o PDF pedido e confirma o lead', async () => {
            pool.query.mockResolvedValueOnce({ rowCount: 1 });
            const r = await request(app).get(`/api/contatos/confirmar/${UUID}?doc=cadastro`);
            expect(r.status).toBe(302);
            expect(r.headers.location).toContain('Cadastro%20Quatrelati.pdf');
            expect(pool.query).toHaveBeenCalledTimes(1);
        });

        it('confirmar com doc desconhecido cai na ficha técnica e ignora token inválido', async () => {
            const r = await request(app).get('/api/contatos/confirmar/lixo?doc=outro');
            expect(r.status).toBe(302);
            expect(r.headers.location).toContain('Manteiga%20Extra%20Sem%20Sal%20Quatrelati.pdf');
            expect(pool.query).not.toHaveBeenCalled();
        });

        it('confirmar redireciona mesmo se o banco falhar', async () => {
            pool.query.mockRejectedValueOnce(new Error('db'));
            const r = await request(app).get(`/api/contatos/confirmar/${UUID}`);
            expect(r.status).toBe(302);
        });
    });

    describe('rotas autenticadas', () => {
        it('exigem token', async () => {
            expect((await request(app).get('/api/contatos')).status).toBe(401);
        });

        it('GET / lista com filtros, paginação e contagem de novos', async () => {
            pool.query
                .mockResolvedValueOnce({ rows: [{ id: 1, nome: 'Ana' }] })
                .mockResolvedValueOnce({ rows: [{ count: '7' }] })
                .mockResolvedValueOnce({ rows: [{ count: '3' }] });
            const r = await request(app).get('/api/contatos?status=novo&tipo=contato&search=ana&page=2&limit=10').set(auth());
            expect(r.status).toBe(200);
            expect(r.body).toMatchObject({ total: 7, novos: 3, page: 2, limit: 10 });
            expect(pool.query.mock.calls[0][0]).toContain('cs.status = $1');
            expect(pool.query.mock.calls[0][0]).toContain('ILIKE');
            expect(pool.query.mock.calls[0][1]).toEqual(['novo', 'contato', '%ana%', 10, 10]);
        });

        it('GET / sem filtros usa a paginação padrão', async () => {
            pool.query
                .mockResolvedValueOnce({ rows: [] })
                .mockResolvedValueOnce({ rows: [{ count: '0' }] })
                .mockResolvedValueOnce({ rows: [{ count: '0' }] });
            const r = await request(app).get('/api/contatos').set(auth());
            expect(r.body).toMatchObject({ page: 1, limit: 50 });
        });

        it('GET / responde 500 quando o banco falha', async () => {
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).get('/api/contatos').set(auth())).status).toBe(500);
        });

        it('GET /novos/count devolve a contagem e trata falha', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ count: '4' }] });
            const ok = await request(app).get('/api/contatos/novos/count').set(auth());
            expect(ok.body).toEqual({ count: 4 });
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).get('/api/contatos/novos/count').set(auth())).status).toBe(500);
        });

        it('GET /:id devolve o contato, 404 e 500', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 1, nome: 'Ana' }] });
            expect((await request(app).get('/api/contatos/1').set(auth())).body).toMatchObject({ nome: 'Ana' });
            pool.query.mockResolvedValueOnce({ rows: [] });
            expect((await request(app).get('/api/contatos/2').set(auth())).status).toBe(404);
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).get('/api/contatos/3').set(auth())).status).toBe(500);
            expect((await request(app).get('/api/contatos/abc').set(auth())).status).toBe(400);
        });

        it('PATCH /:id/status atualiza, valida e trata 404 e 500', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 1, status: 'em_atendimento' }] });
            const ok = await request(app).patch('/api/contatos/1/status').set(auth()).send({ status: 'em_atendimento', observacoes_internas: 'ligar' });
            expect(ok.status).toBe(200);
            expect(pool.query.mock.calls[0][1]).toEqual(['em_atendimento', 'ligar', 5, '1']);
            expect((await request(app).patch('/api/contatos/1/status').set(auth()).send({ status: 'xis' })).status).toBe(400);
            pool.query.mockResolvedValueOnce({ rows: [] });
            expect((await request(app).patch('/api/contatos/9/status').set(auth()).send({ status: 'novo' })).status).toBe(404);
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).patch('/api/contatos/1/status').set(auth()).send({ status: 'novo' })).status).toBe(500);
        });

        it('GET /:id/historico devolve o histórico e trata falha', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 1, acao: 'email_enviado' }] });
            const ok = await request(app).get('/api/contatos/1/historico').set(auth());
            expect(ok.body.historico).toHaveLength(1);
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).get('/api/contatos/1/historico').set(auth())).status).toBe(500);
        });
    });

    describe('POST /:id/email', () => {
        it('exige assunto e corpo', async () => {
            const r = await request(app).post('/api/contatos/1/email').set(auth()).field('assunto', 'x');
            expect(r.status).toBe(400);
        });

        it('404 se o contato não existe e 400 se não tem e-mail', async () => {
            pool.query.mockResolvedValueOnce({ rows: [] });
            const a = await request(app).post('/api/contatos/1/email').set(auth()).field('assunto', 'a').field('corpo', 'b');
            expect(a.status).toBe(404);
            pool.query.mockResolvedValueOnce({ rows: [{ nome: 'Ana', email: null }] });
            const b = await request(app).post('/api/contatos/1/email').set(auth()).field('assunto', 'a').field('corpo', 'b');
            expect(b.status).toBe(400);
            expect(sendReplyEmail).not.toHaveBeenCalled();
        });

        it('envia a resposta com anexo e registra a atividade', async () => {
            pool.query
                .mockResolvedValueOnce({ rows: [{ nome: 'Ana', email: 'ana@exemplo.com' }] })
                .mockResolvedValueOnce({ rows: [{ nome: 'Wilson' }] });
            const r = await request(app).post('/api/contatos/1/email').set(auth())
                .field('assunto', 'Re').field('corpo', 'Olá')
                .attach('arquivos', Buffer.from('pdf'), 'ficha.pdf');
            expect(r.status).toBe(200);
            const args = sendReplyEmail.mock.calls[0];
            expect(args.slice(0, 5)).toEqual(['ana@exemplo.com', 'Ana', 'Re', 'Olá', 'Wilson']);
            expect(args[5]).toHaveLength(1);
            expect(logActivity).toHaveBeenCalledWith(pool, expect.objectContaining({ action: 'email_enviado', entityId: 1, userNome: 'Wilson' }));
        });

        it('sem anexo e sem usuário no banco assina como Equipe Quatrelati', async () => {
            pool.query
                .mockResolvedValueOnce({ rows: [{ nome: 'Ana', email: 'ana@exemplo.com' }] })
                .mockResolvedValueOnce({ rows: [] });
            const r = await request(app).post('/api/contatos/1/email').set(auth()).field('assunto', 'Re').field('corpo', 'Olá');
            expect(r.status).toBe(200);
            expect(sendReplyEmail.mock.calls[0][4]).toBe('Equipe Quatrelati');
        });

        it('responde 500 quando o envio falha', async () => {
            pool.query
                .mockResolvedValueOnce({ rows: [{ nome: 'Ana', email: 'ana@exemplo.com' }] })
                .mockResolvedValueOnce({ rows: [{ nome: 'W' }] });
            sendReplyEmail.mockRejectedValueOnce(new Error('SES'));
            const r = await request(app).post('/api/contatos/1/email').set(auth()).field('assunto', 'Re').field('corpo', 'Olá');
            expect(r.status).toBe(500);
        });
    });

    describe('POST /:id/converter', () => {
        const corpo = { nome: ' Mercado Ana ', razao_social: ' Ana LTDA ', cnpj_cpf: ' 1 ', email: ' A@B.com ', telefone: ' 2 ', observacoes: ' o ', vendedor_id: 3 };
        let client;
        beforeEach(() => {
            client = { query: jest.fn(), release: jest.fn() };
            pool.connect.mockResolvedValue(client);
        });

        it('exige nome', async () => {
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send({});
            expect(r.status).toBe(400);
            expect(client.release).toHaveBeenCalled();
        });

        it('404 quando o contato não existe', async () => {
            client.query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [] });
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send(corpo);
            expect(r.status).toBe(404);
            expect(client.query).toHaveBeenCalledWith('ROLLBACK');
        });

        it('400 quando já foi convertido', async () => {
            client.query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [{ id: 1, status: 'convertido' }] });
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send(corpo);
            expect(r.status).toBe(400);
            expect(client.query).toHaveBeenCalledWith('ROLLBACK');
        });

        it('cria o cliente e marca o contato em uma transação', async () => {
            client.query
                .mockResolvedValueOnce({})
                .mockResolvedValueOnce({ rows: [{ id: 1, status: 'novo' }] })
                .mockResolvedValueOnce({ rows: [{ id: 77, nome: 'Mercado Ana' }] })
                .mockResolvedValueOnce({})
                .mockResolvedValueOnce({});
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send(corpo);
            expect(r.status).toBe(201);
            expect(r.body).toMatchObject({ success: true, cliente_id: 77, cliente_nome: 'Mercado Ana' });
            expect(client.query.mock.calls[2][1]).toEqual(['Mercado Ana', 'Ana LTDA', '1', 'a@b.com', '2', 'o', 5, 3]);
            expect(client.query).toHaveBeenLastCalledWith('COMMIT');
            expect(client.release).toHaveBeenCalledTimes(1);
        });

        it('converte só com o nome, deixando os opcionais nulos', async () => {
            client.query
                .mockResolvedValueOnce({})
                .mockResolvedValueOnce({ rows: [{ id: 1, status: 'novo' }] })
                .mockResolvedValueOnce({ rows: [{ id: 78, nome: 'Só nome' }] })
                .mockResolvedValueOnce({})
                .mockResolvedValueOnce({});
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send({ nome: 'Só nome' });
            expect(r.status).toBe(201);
            expect(client.query.mock.calls[2][1]).toEqual(['Só nome', null, null, null, null, null, 5, null]);
        });

        it('desfaz e responde 500 quando algo falha no meio', async () => {
            client.query
                .mockResolvedValueOnce({})
                .mockRejectedValueOnce(new Error('db'))
                .mockResolvedValueOnce({});
            const r = await request(app).post('/api/contatos/1/converter').set(auth()).send(corpo);
            expect(r.status).toBe(500);
            expect(client.query).toHaveBeenCalledWith('ROLLBACK');
            expect(client.release).toHaveBeenCalledTimes(1);
        });
    });

    describe('DELETE /:id', () => {
        it('só superadmin apaga', async () => {
            const r = await request(app).delete('/api/contatos/1').set(auth('admin'));
            expect(r.status).toBe(403);
            expect(pool.query).not.toHaveBeenCalled();
        });

        it('superadmin apaga, recebe 404 se não existe e 500 se o banco falha', async () => {
            pool.query.mockResolvedValueOnce({ rows: [{ id: 1, nome: 'Ana' }] });
            expect((await request(app).delete('/api/contatos/1').set(auth('superadmin'))).body).toEqual({ success: true });
            pool.query.mockResolvedValueOnce({ rows: [] });
            expect((await request(app).delete('/api/contatos/2').set(auth('superadmin'))).status).toBe(404);
            pool.query.mockRejectedValueOnce(new Error('db'));
            expect((await request(app).delete('/api/contatos/3').set(auth('superadmin'))).status).toBe(500);
        });
    });
});
