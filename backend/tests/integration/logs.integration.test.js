// =====================================================
// Testes de Integração - Logs Routes
// =====================================================

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken } = require('../testHelper');

const logsRoutes = require('../../src/routes/logs');

describe('Logs Routes Integration', () => {
    let app;
    let mockPool;
    let superadminToken;
    let adminToken;

    beforeEach(() => {
        mockPool = createMockPool();
        app = createTestApp(mockPool);

        // Routes use authMiddleware + superadminOnly internally
        app.use('/api/logs', logsRoutes);

        superadminToken = generateTestToken({ id: 1, nivel: 'superadmin' });
        adminToken = generateTestToken({ id: 2, nivel: 'admin' });
    });

    describe('GET /api/logs', () => {
        it('deve listar logs para superadmin', async () => {
            // Mock para lista de logs
            mockPool.query.mockResolvedValueOnce({
                rows: [{
                    id: 1,
                    user_id: 1,
                    user_nome: 'Admin',
                    action: 'criar',
                    entity: 'pedido',
                    created_at: new Date()
                }],
                rowCount: 1
            });
            // Mock para contagem total
            mockPool.query.mockResolvedValueOnce({
                rows: [{ total: 1 }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('logs');
            expect(response.body).toHaveProperty('pagination');
        });

        it('deve filtrar por user_id', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?user_id=1')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por action', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?action=criar')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por entity', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?entity=pedido')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por data_inicio', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?data_inicio=2026-01-01')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por data_fim', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?data_fim=2026-12-31')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve paginar resultados', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 100 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs?page=2&limit=10')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body.pagination.page).toBe(2);
            expect(response.body.pagination.limit).toBe(10);
        });

        it('deve rejeitar acesso por admin', async () => {
            const response = await request(app)
                .get('/api/logs')
                .set('Authorization', `Bearer ${adminToken}`);

            expect(response.status).toBe(403);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/usuarios', () => {
        it('deve listar usuários dos logs', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [
                    { user_id: 1, user_nome: 'Admin', user_nivel: 'admin' },
                    { user_id: 2, user_nome: 'User', user_nivel: 'vendedor' }
                ],
                rowCount: 2
            });

            const response = await request(app)
                .get('/api/logs/usuarios')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('usuarios');
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/usuarios')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/acoes', () => {
        it('deve listar ações distintas', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ action: 'criar' }, { action: 'atualizar' }, { action: 'excluir' }],
                rowCount: 3
            });

            const response = await request(app)
                .get('/api/logs/acoes')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('acoes');
            expect(response.body.acoes).toContain('criar');
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/acoes')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/entidades', () => {
        it('deve listar entidades distintas', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ entity: 'pedido' }, { entity: 'cliente' }, { entity: 'produto' }],
                rowCount: 3
            });

            const response = await request(app)
                .get('/api/logs/entidades')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('entidades');
            expect(response.body.entidades).toContain('pedido');
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/entidades')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/estatisticas', () => {
        it('deve retornar estatísticas dos logs', async () => {
            // Mock para total
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 100 }], rowCount: 1 });
            // Mock para por usuário
            mockPool.query.mockResolvedValueOnce({
                rows: [{ user_nome: 'Admin', total: 50 }],
                rowCount: 1
            });
            // Mock para por ação
            mockPool.query.mockResolvedValueOnce({
                rows: [{ action: 'criar', total: 30 }],
                rowCount: 1
            });
            // Mock para por dia
            mockPool.query.mockResolvedValueOnce({
                rows: [{ data: '2026-01-15', total: 10 }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs/estatisticas')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('total');
            expect(response.body).toHaveProperty('porUsuario');
            expect(response.body).toHaveProperty('porAcao');
            expect(response.body).toHaveProperty('porDia');
        });

        it('deve aceitar parâmetro dias', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 50 }], rowCount: 1 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            const response = await request(app)
                .get('/api/logs/estatisticas?dias=7')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve limitar dias entre 1 e 365', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            // Valor maior que 365 deve ser limitado a 365
            const response = await request(app)
                .get('/api/logs/estatisticas?dias=1000')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/estatisticas')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    // =====================================================
    // TESTES DE ERROR LOGS
    // =====================================================

    describe('GET /api/logs/errors', () => {
        it('deve listar error logs para superadmin', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{
                    id: 1,
                    user_id: 1,
                    user_nome: 'Admin',
                    error_type: 'validation',
                    error_message: 'Email inválido',
                    endpoint: '/api/clientes',
                    method: 'PUT',
                    created_at: new Date()
                }],
                rowCount: 1
            });
            mockPool.query.mockResolvedValueOnce({
                rows: [{ total: 1 }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs/errors')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('errors');
            expect(response.body).toHaveProperty('pagination');
        });

        it('deve filtrar por user_id', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs/errors?user_id=1')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por error_type', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs/errors?error_type=validation')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por endpoint', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs/errors?endpoint=/api/clientes')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve filtrar por data_inicio e data_fim', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 0 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs/errors?data_inicio=2026-01-01&data_fim=2026-12-31')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve paginar resultados', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 100 }], rowCount: 1 });

            const response = await request(app)
                .get('/api/logs/errors?page=2&limit=25')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body.pagination.page).toBe(2);
            expect(response.body.pagination.limit).toBe(25);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/errors')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/errors/tipos', () => {
        it('deve listar tipos de erro distintos', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [
                    { error_type: 'validation' },
                    { error_type: 'authentication' },
                    { error_type: 'server_error' }
                ],
                rowCount: 3
            });

            const response = await request(app)
                .get('/api/logs/errors/tipos')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('tipos');
            expect(response.body.tipos).toContain('validation');
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/errors/tipos')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('GET /api/logs/errors/estatisticas', () => {
        it('deve retornar estatísticas de erros', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 50 }], rowCount: 1 });
            mockPool.query.mockResolvedValueOnce({
                rows: [{ error_type: 'validation', total: 30 }],
                rowCount: 1
            });
            mockPool.query.mockResolvedValueOnce({
                rows: [{ endpoint: '/api/clientes', total: 20 }],
                rowCount: 1
            });
            mockPool.query.mockResolvedValueOnce({
                rows: [{ data: '2026-01-15', total: 5 }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs/errors/estatisticas')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('total');
            expect(response.body).toHaveProperty('porTipo');
            expect(response.body).toHaveProperty('porEndpoint');
            expect(response.body).toHaveProperty('porDia');
        });

        it('deve aceitar parâmetro dias', async () => {
            mockPool.query.mockResolvedValueOnce({ rows: [{ total: 10 }], rowCount: 1 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            const response = await request(app)
                .get('/api/logs/errors/estatisticas?dias=7')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/logs/errors/estatisticas')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    // =====================================================
    // TESTES DE LIMPAR LOGS
    // =====================================================

    describe('DELETE /api/logs/clear', () => {
        it('deve limpar activity logs mantendo últimos 7 dias por padrão', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 25 });

            const response = await request(app)
                .delete('/api/logs/clear')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('message');
            expect(response.body).toHaveProperty('deletados');
        });

        it('deve aceitar parâmetro dias customizado', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 100 });

            const response = await request(app)
                .delete('/api/logs/clear?dias=30')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body.deletados).toBe(100);
        });

        it('deve limpar todos os logs quando dias=0', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 500 });

            const response = await request(app)
                .delete('/api/logs/clear?dias=0')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .delete('/api/logs/clear')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });

    describe('DELETE /api/logs/errors/clear', () => {
        it('deve limpar error logs mantendo últimos 7 dias por padrão', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 10 });

            const response = await request(app)
                .delete('/api/logs/errors/clear')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('message');
            expect(response.body).toHaveProperty('deletados');
        });

        it('deve aceitar parâmetro dias customizado', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 50 });

            const response = await request(app)
                .delete('/api/logs/errors/clear?dias=1')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.body.deletados).toBe(50);
        });

        it('deve limpar todos os error logs quando dias=0', async () => {
            mockPool.query.mockResolvedValueOnce({ rowCount: 200 });

            const response = await request(app)
                .delete('/api/logs/errors/clear?dias=0')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
        });

        it('deve retornar 500 em caso de erro', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .delete('/api/logs/errors/clear')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(500);
        });
    });
    describe('GET /api/logs/export', () => {
        it('exporta o log inteiro em CSV para superadmin', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{
                    id: 1, user_nome: 'Admin', user_nivel: 'superadmin', action: 'criar',
                    entity: 'pedido', entity_id: 5, entity_name: 'PED-1', details: { a: 1 },
                    ip_address: '1.1.1.1', user_agent: 'Chrome', created_at: new Date('2026-12-12T12:00:00Z')
                }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs/export?action=criar')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.headers['content-type']).toMatch(/text\/csv/);
            expect(response.headers['content-disposition']).toMatch(/attachment; filename="atividades-/);
            expect(response.text).toContain('Data/hora,Ação,Usuário');
            expect(response.text).toContain('criar');
            // filtro vai como parâmetro, nunca concatenado
            expect(mockPool.query.mock.calls[0][1]).toEqual(['criar']);
        });

        it('nega para admin comum', async () => {
            const response = await request(app)
                .get('/api/logs/export')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(response.status).toBe(403);
        });

        it('exige autenticação', async () => {
            const response = await request(app).get('/api/logs/export');
            expect(response.status).toBe(401);
        });
    });

    describe('GET /api/logs/errors/export', () => {
        it('exporta o log de erros em CSV com filtro de endpoint', async () => {
            mockPool.query.mockResolvedValueOnce({
                rows: [{ error_type: 'ValidationError', error_message: 'CNPJ inválido', method: 'POST', endpoint: '/api/clientes', created_at: new Date() }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/logs/errors/export?endpoint=clientes')
                .set('Authorization', `Bearer ${superadminToken}`);

            expect(response.status).toBe(200);
            expect(response.headers['content-disposition']).toMatch(/filename="erros-/);
            expect(response.text).toContain('CNPJ inválido');
            expect(mockPool.query.mock.calls[0][1]).toEqual(['%clientes%']);
        });

        it('nega para admin comum', async () => {
            const response = await request(app)
                .get('/api/logs/errors/export')
                .set('Authorization', `Bearer ${adminToken}`);
            expect(response.status).toBe(403);
        });
    });

    describe('falha do banco nas exportações CSV', () => {
        let erro;
        beforeEach(() => { erro = jest.spyOn(console, 'error').mockImplementation(() => {}); });
        afterEach(() => erro.mockRestore());

        it('GET /api/logs/export responde 500', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('db'));
            const response = await request(app)
                .get('/api/logs/export')
                .set('Authorization', `Bearer ${superadminToken}`);
            expect(response.status).toBe(500);
            expect(response.body).toEqual({ error: 'Erro ao exportar logs' });
        });

        it('GET /api/logs/errors/export responde 500', async () => {
            mockPool.query.mockRejectedValueOnce(new Error('db'));
            const response = await request(app)
                .get('/api/logs/errors/export')
                .set('Authorization', `Bearer ${superadminToken}`);
            expect(response.status).toBe(500);
            expect(response.body).toEqual({ error: 'Erro ao exportar logs de erro' });
        });
    });
});
