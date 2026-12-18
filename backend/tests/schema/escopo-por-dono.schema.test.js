// =====================================================
// Teste do escopo por dono contra Postgres REAL (dois vendedores e um visualizador)
// As rotas e os middlewares são os de verdade; só o login é o JWT de teste do setup.js.
// Banco descartável, nunca o de produção (ver banco-do-zero.schema.test.js para subir um).
// =====================================================

const request = require('supertest');
const express = require('express');
const { Pool } = require('pg');
const { generateTestToken } = require('../testHelper');

jest.mock('../../src/middleware/activityLog', () => ({
    activityLogMiddleware: () => (req, res, next) => next(),
    logActivity: jest.fn().mockResolvedValue(undefined),
}));

const pedidosRoutes = require('../../src/routes/pedidos');
const clientesRoutes = require('../../src/routes/clientes');

const SUFIXO = `${Date.now()}`;

describe('Escopo por dono com Postgres real', () => {
    let pool;
    let app;
    const ids = {};

    const token = (usuario) => `Bearer ${generateTestToken({ id: usuario, nivel: 'x' })}`;
    const novoUsuario = async (nome, nivel, todos = false) => {
        const r = await pool.query(
            `INSERT INTO usuarios (nome, email, senha_hash, nivel, pode_visualizar_todos)
             VALUES ($1, $2, 'x', $3, $4) RETURNING id`,
            [nome, `${nome}-${SUFIXO}@escopo.teste`, nivel, todos]
        );
        return r.rows[0].id;
    };

    beforeAll(async () => {
        const connectionString = process.env.DATABASE_URL ||
            'postgres://quatrelati:quatrelati2026@localhost:5434/quatrelati_pedidos';
        pool = new Pool({ connectionString });
        await pool.query('SELECT 1');

        ids.ana = await novoUsuario('ana', 'vendedor');
        ids.beto = await novoUsuario('beto', 'vendedor');
        ids.vis = await novoUsuario('vis', 'visualizador');
        ids.adm = await novoUsuario('adm', 'admin');

        const cliente = async (nome, vendedor) => (await pool.query(
            `INSERT INTO clientes (nome, cnpj_cpf, vendedor_id, created_by) VALUES ($1, '11.111.111/0001-11', $2, $2) RETURNING id`,
            [`${nome}-${SUFIXO}`, vendedor]
        )).rows[0].id;
        ids.clienteAna = await cliente('Cliente da Ana', ids.ana);
        ids.clienteBeto = await cliente('Cliente do Beto', ids.beto);

        const pedido = async (numero, clienteId, vendedor) => (await pool.query(
            `INSERT INTO pedidos (data_pedido, cliente_id, numero_pedido, quantidade_caixas, peso_kg, preco_unitario, total, created_by)
             VALUES (CURRENT_DATE, $1, $2, 1, 10, 1, 10, $3) RETURNING id`,
            [clienteId, `${numero}-${SUFIXO}`.slice(0, 20), vendedor]
        )).rows[0].id;
        ids.pedidoAna = await pedido('A', ids.clienteAna, ids.ana);
        ids.pedidoBeto = await pedido('B', ids.clienteBeto, ids.beto);

        app = express();
        app.use((req, res, next) => { req.db = pool; next(); });
        app.use(express.json());
        app.use('/api/pedidos', pedidosRoutes);
        app.use('/api/clientes', clientesRoutes);
    });

    afterAll(async () => {
        if (!pool) return;
        await pool.query('DELETE FROM pedidos WHERE id = ANY($1)', [[ids.pedidoAna, ids.pedidoBeto]]);
        await pool.query('DELETE FROM clientes WHERE id = ANY($1)', [[ids.clienteAna, ids.clienteBeto]]);
        await pool.query('DELETE FROM usuarios WHERE id = ANY($1)', [[ids.ana, ids.beto, ids.vis, ids.adm]]);
        await pool.end();
    });

    const pedidoNoBanco = async (id) => (await pool.query('SELECT cancelado, nf, created_by FROM pedidos WHERE id = $1', [id])).rows[0];

    it('a Ana lê o próprio pedido e o próprio cliente', async () => {
        const p = await request(app).get(`/api/pedidos/${ids.pedidoAna}`).set('Authorization', token(ids.ana));
        expect(p.status).toBe(200);
        const c = await request(app).get(`/api/clientes/${ids.clienteAna}`).set('Authorization', token(ids.ana));
        expect(c.status).toBe(200);
        expect(c.body.cnpj_cpf || c.body.cliente?.cnpj_cpf).toBeDefined();
    });

    it('a Ana não lê o pedido nem o cliente do Beto (404, sem vazar o CNPJ)', async () => {
        const p = await request(app).get(`/api/pedidos/${ids.pedidoBeto}`).set('Authorization', token(ids.ana));
        expect(p.status).toBe(404);
        const c = await request(app).get(`/api/clientes/${ids.clienteBeto}`).set('Authorization', token(ids.ana));
        expect(c.status).toBe(404);
        expect(JSON.stringify(c.body)).not.toContain('11.111.111');
        const pc = await request(app).get(`/api/clientes/${ids.clienteBeto}/pedidos`).set('Authorization', token(ids.ana));
        expect(pc.status).toBe(404);
    });

    it('a Ana não edita, não cancela nem reatribui o pedido do Beto, e o banco fica como estava', async () => {
        const antes = await pedidoNoBanco(ids.pedidoBeto);
        const put = await request(app).put(`/api/pedidos/${ids.pedidoBeto}`).set('Authorization', token(ids.ana))
            .send({ nf: 'HACK', created_by: ids.ana });
        expect(put.status).toBe(404);
        const cancel = await request(app).patch(`/api/pedidos/${ids.pedidoBeto}/cancelar`).set('Authorization', token(ids.ana)).send({ motivo: 'x' });
        expect(cancel.status).toBe(404);
        const del = await request(app).delete(`/api/pedidos/${ids.pedidoBeto}`).set('Authorization', token(ids.ana));
        expect(del.status).toBe(404);
        expect(await pedidoNoBanco(ids.pedidoBeto)).toEqual(antes);
    });

    it('a Ana não reatribui nem o próprio pedido a outro vendedor', async () => {
        const r = await request(app).put(`/api/pedidos/${ids.pedidoAna}`).set('Authorization', token(ids.ana))
            .send({ nf: 'X', created_by: ids.beto });
        expect(r.status).toBe(403);
        expect((await pedidoNoBanco(ids.pedidoAna)).created_by).toBe(ids.ana);
    });

    it('o visualizador não escreve em nada, nem no que seria dele', async () => {
        const antes = await pedidoNoBanco(ids.pedidoAna);
        const put = await request(app).put(`/api/pedidos/${ids.pedidoAna}`).set('Authorization', token(ids.vis)).send({ nf: 'HACK' });
        const cancel = await request(app).patch(`/api/pedidos/${ids.pedidoAna}/cancelar`).set('Authorization', token(ids.vis)).send({});
        const cliente = await request(app).put(`/api/clientes/${ids.clienteAna}`).set('Authorization', token(ids.vis)).send({ nome: 'HACK' });
        expect([put.status, cancel.status, cliente.status]).toEqual([403, 403, 403]);
        expect(await pedidoNoBanco(ids.pedidoAna)).toEqual(antes);
    });

    it('o admin alcança os dois lados e pode reatribuir', async () => {
        const a = await request(app).get(`/api/pedidos/${ids.pedidoBeto}`).set('Authorization', token(ids.adm));
        const b = await request(app).get(`/api/clientes/${ids.clienteAna}`).set('Authorization', token(ids.adm));
        expect([a.status, b.status]).toEqual([200, 200]);
        const r = await request(app).put(`/api/pedidos/${ids.pedidoBeto}`).set('Authorization', token(ids.adm))
            .send({ nf: 'OK', created_by: ids.ana });
        expect(r.status).toBe(200);
        expect((await pedidoNoBanco(ids.pedidoBeto)).created_by).toBe(ids.ana);
    });
});
