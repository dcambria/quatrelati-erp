// =====================================================
// Testes de Integração - Pedido liberado pela fábrica
// =====================================================
// "Liberado" é a anotação de logística de que a fábrica liberou o pedido para
// entrega. Admin e vendedor marcam e desmarcam; o visualizador só vê.

// O escopo por dono tem teste próprio (tests/integration/escopo-por-dono.integration.test.js);
// aqui ele deixa passar, para estes testes seguirem a sequência de consultas simulada da rota.
jest.mock('../../src/middleware/escopoPorDono', () => ({
    escopoPorDono: () => (req, res, next) => { req.escopo = { nivel: 'admin', isAdmin: true, canViewAll: true }; next(); },
    bloquearEscritaDoVisualizador: (req, res, next) => next(),
}));

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken } = require('../testHelper');

const pedidosRoutes = require('../../src/routes/pedidos');

describe('Pedidos - liberado pela fábrica', () => {
    let app;
    let mockPool;
    const token = (nivel, id = 1) => generateTestToken({ id, nivel, pode_visualizar_todos: true });

    // activityLogMiddleware: SELECT do usuário e INSERT do log, depois da resposta
    const mockLog = () => {
        mockPool.query.mockResolvedValueOnce({ rows: [{ nome: 'Usuário', nivel: 'vendedor' }], rowCount: 1 });
        mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });
    };

    beforeEach(() => {
        mockPool = createMockPool();
        app = createTestApp(mockPool);
        app.use('/api/pedidos', pedidosRoutes);
    });

    describe('PATCH /api/pedidos/:id/liberar', () => {
        it.each(['vendedor', 'admin', 'superadmin'])('%s marca o pedido como liberado', async (nivel) => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ id: 1, entregue: false, liberado_em: '2026-12-12T15:00:00Z', liberado_por: 2, data_entrega: '2026-12-18' }],
                rowCount: 1
            });
            mockLog();

            const res = await request(app)
                .patch('/api/pedidos/1/liberar')
                .set('Authorization', `Bearer ${token(nivel, 2)}`);

            expect(res.status).toBe(200);
            expect(res.body.pedido.liberado_em).toBeTruthy();
            // a data de entrega combinada continua intacta
            expect(res.body.pedido.data_entrega).toBe('2026-12-18');

            const [sql, params] = mockPool.query.mock.calls[0];
            expect(sql).toMatch(/SET liberado_em = COALESCE\(liberado_em, CURRENT_TIMESTAMP\)/);
            expect(sql).toMatch(/entregue = false/);
            expect(sql).not.toMatch(/data_entrega\s*=/);
            expect(params).toEqual(['1', 2]);
        });

        it('visualizador recebe 403 e nada é gravado', async () => {
            const res = await request(app)
                .patch('/api/pedidos/1/liberar')
                .set('Authorization', `Bearer ${token('visualizador')}`);

            expect(res.status).toBe(403);
            expect(mockPool.query).not.toHaveBeenCalled();
        });

        it('sem login recebe 401', async () => {
            const res = await request(app).patch('/api/pedidos/1/liberar');
            expect(res.status).toBe(401);
        });

        it('pedido inexistente devolve 404', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // UPDATE
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // SELECT de conferência

            const res = await request(app)
                .patch('/api/pedidos/999/liberar')
                .set('Authorization', `Bearer ${token('vendedor')}`);

            expect(res.status).toBe(404);
        });

        it('pedido já entregue devolve 409', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 }); // UPDATE não casou
            mockPool.query.mockResolvedValueOnce({ rows: [{ entregue: true }], rowCount: 1 });

            const res = await request(app)
                .patch('/api/pedidos/1/liberar')
                .set('Authorization', `Bearer ${token('vendedor')}`);

            expect(res.status).toBe(409);
            expect(res.body.error).toMatch(/entregue/i);
        });

        it('id inválido devolve 400', async () => {
            const res = await request(app)
                .patch('/api/pedidos/abc/liberar')
                .set('Authorization', `Bearer ${token('vendedor')}`);

            expect(res.status).toBe(400);
        });
    });

    describe('PATCH /api/pedidos/:id/desfazer-liberacao', () => {
        it('vendedor desfaz a liberação', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ id: 1, entregue: false, liberado_em: null, liberado_por: null }],
                rowCount: 1
            });
            mockLog();

            const res = await request(app)
                .patch('/api/pedidos/1/desfazer-liberacao')
                .set('Authorization', `Bearer ${token('vendedor')}`);

            expect(res.status).toBe(200);
            expect(res.body.pedido.liberado_em).toBeNull();
            expect(mockPool.query.mock.calls[0][0]).toMatch(/liberado_em = NULL/);
        });

        it('visualizador recebe 403', async () => {
            const res = await request(app)
                .patch('/api/pedidos/1/desfazer-liberacao')
                .set('Authorization', `Bearer ${token('visualizador')}`);

            expect(res.status).toBe(403);
            expect(mockPool.query).not.toHaveBeenCalled();
        });

        it('pedido entregue devolve 409: desfaça a entrega primeiro', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ entregue: true }], rowCount: 1 });

            const res = await request(app)
                .patch('/api/pedidos/1/desfazer-liberacao')
                .set('Authorization', `Bearer ${token('admin')}`);

            expect(res.status).toBe(409);
        });

        it('pedido inexistente devolve 404', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            const res = await request(app)
                .patch('/api/pedidos/999/desfazer-liberacao')
                .set('Authorization', `Bearer ${token('admin')}`);

            expect(res.status).toBe(404);
        });
    });

    describe('PATCH /api/pedidos/:id/entregar', () => {
        it('entregar também registra a liberação, sem sobrescrever a que já existe', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ id: 1, entregue: true, liberado_em: '2026-12-10T12:00:00Z' }],
                rowCount: 1
            });
            mockLog();

            const res = await request(app)
                .patch('/api/pedidos/1/entregar')
                .set('Authorization', `Bearer ${token('vendedor', 2)}`)
                .send({});

            expect(res.status).toBe(200);
            const [sql, params] = mockPool.query.mock.calls[0];
            expect(sql).toMatch(/liberado_em = COALESCE\(liberado_em, CURRENT_TIMESTAMP\)/);
            expect(params[2]).toBe(2);
        });
    });

    describe('GET /api/pedidos - totais', () => {
        it('devolve a contagem de liberados e de atrasados sem liberação, calculada no servidor', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ nivel: 'admin', pode_visualizar_todos: true }], rowCount: 1 }); // vendedorFilter
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });                       // pedidos
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: '0' }], rowCount: 1 });         // contagem
            mockPool.query.mockResolvedValueOnce({
                rows: [{ liberados: '4', peso_liberado: '9250', atrasados: '2', pendentes: '13', entregues: '3' }],
                rowCount: 1
            });

            const res = await request(app)
                .get('/api/pedidos?mes=11&ano=2026')
                .set('Authorization', `Bearer ${token('admin')}`);

            expect(res.status).toBe(200);
            expect(res.body.totais).toMatchObject({ liberados: '4', peso_liberado: '9250', atrasados: '2' });

            const sqlTotais = mockPool.query.mock.calls.map(c => c[0]).find(q => /as peso_liberado/.test(q));
            expect(sqlTotais).toMatch(/NOT p\.entregue AND p\.liberado_em IS NOT NULL/);
            // atrasado só conta o que a fábrica ainda não liberou
            expect(sqlTotais).toMatch(/NOT p\.entregue AND p\.liberado_em IS NULL AND p\.data_entrega < CURRENT_DATE/);
        });
    });
});
