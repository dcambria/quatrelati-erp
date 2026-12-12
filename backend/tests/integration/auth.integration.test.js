// =====================================================
// Testes de Integração - Auth Routes (/me e /profile)
// O login em si é do bit-auth: ver bitAuth.integration.test.js
// =====================================================

const request = require('supertest');
const { createTestApp, createMockPool, generateTestToken, testData } = require('../testHelper');

const authRoutes = require('../../src/routes/auth');

describe('Auth Routes Integration', () => {
    let app;
    let mockPool;

    beforeEach(() => {
        mockPool = createMockPool();
        app = createTestApp(mockPool);
        app.use('/api/auth', authRoutes);
    });

    describe('GET /api/auth/me', () => {
        it('deve retornar dados do usuário autenticado', async () => {
            const token = generateTestToken({ id: 1 });
            mockPool.query.mockResolvedValueOnce({
                rows: [{
                    id: 1,
                    nome: 'Test User',
                    email: 'test@bureau-it.com',
                    nivel: 'admin',
                    pode_visualizar_todos: true
                }],
                rowCount: 1
            });

            const response = await request(app)
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
            expect(response.body).toHaveProperty('user');
        });

        it('deve rejeitar requisição sem token', async () => {
            const response = await request(app)
                .get('/api/auth/me');

            expect(response.status).toBe(401);
        });
    });

    describe('PUT /api/auth/profile', () => {
        it('deve atualizar perfil do usuário', async () => {
            const token = generateTestToken({ id: 1 });

            // Mock for SELECT user data before update
            mockPool.query.mockResolvedValueOnce({
                rows: [{ nome: 'Old Name', telefone: null, nivel: 'admin' }],
                rowCount: 1
            });

            // Mock for UPDATE RETURNING
            mockPool.query.mockResolvedValueOnce({
                rows: [{
                    id: 1,
                    nome: 'Updated Name',
                    email: 'test@bureau-it.com',
                    nivel: 'admin',
                    telefone: '11999999999',
                    ativo: true,
                    created_at: new Date()
                }],
                rowCount: 1
            });

            // Mock for activity log INSERT
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 1 });

            const response = await request(app)
                .put('/api/auth/profile')
                .set('Authorization', `Bearer ${token}`)
                .send({
                    nome: 'Updated Name',
                    telefone: '11999999999'
                });

            expect(response.status).toBe(200);
        });
    });

    describe('GET /api/auth/me - erros adicionais', () => {
        it('deve retornar 404 quando usuário não existe', async () => {
            const token = generateTestToken({ id: 999 });
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            const response = await request(app)
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(404);
        });

        it('deve retornar 500 em caso de erro no banco', async () => {
            const token = generateTestToken({ id: 1 });
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .get('/api/auth/me')
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(500);
        });
    });

    describe('PUT /api/auth/profile - erros adicionais', () => {
        it('deve rejeitar nome muito curto', async () => {
            const token = generateTestToken({ id: 1 });

            const response = await request(app)
                .put('/api/auth/profile')
                .set('Authorization', `Bearer ${token}`)
                .send({ nome: 'A' });

            expect(response.status).toBe(400);
            expect(response.body.error).toContain('mínimo 2 caracteres');
        });

        it('deve retornar 404 quando update não encontra usuário', async () => {
            const token = generateTestToken({ id: 999 });
            // Mock para buscar dados anteriores
            mockPool.query.mockResolvedValueOnce({
                rows: [{ nome: 'Test', telefone: null, nivel: 'admin' }],
                rowCount: 1
            });
            // Mock para UPDATE que retorna vazio
            mockPool.query.mockResolvedValueOnce({ rows: [], rowCount: 0 });

            const response = await request(app)
                .put('/api/auth/profile')
                .set('Authorization', `Bearer ${token}`)
                .send({ nome: 'Updated Name' });

            expect(response.status).toBe(404);
        });

        it('deve retornar 500 em caso de erro no banco', async () => {
            const token = generateTestToken({ id: 1 });
            mockPool.query.mockRejectedValueOnce(new Error('DB Error'));

            const response = await request(app)
                .put('/api/auth/profile')
                .set('Authorization', `Bearer ${token}`)
                .send({ nome: 'Updated Name' });

            expect(response.status).toBe(500);
        });
    });
});
