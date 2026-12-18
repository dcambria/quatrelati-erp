// =====================================================
// Jest Setup - Configuração Global para Testes
// =====================================================

// Definir variáveis de ambiente antes de qualquer teste
process.env.JWT_SECRET = 'test-jwt-secret-for-all-tests';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-all-tests';
process.env.NODE_ENV = 'test';

// Tentativas extras para a intermitência do supertest. Medido em 18/12/2026: a suíte falha ao
// acaso em 2 a 4 de 8 execuções, sempre com 404 ou "socket hang up" numa requisição que o
// supertest faz ao próprio app, em testes diferentes a cada vez, e também na main anterior aos
// testes de cobertura. Hipótese (não provada): o supertest escuta com listen(0) em `::` e a porta
// sorteada coincide com a de outro servidor da máquina que escuta só em 127.0.0.1. Fixar o host
// não resolve (address() volta nulo até o DNS responder e quebra 377 testes). Um teste com defeito
// de verdade falha nas três tentativas; o acaso não.
jest.retryTimes(2, { logErrorsBeforeRetry: false });

// O login real é a sessão do bit-auth (cookie + banco). Os testes das rotas de negócio
// não exercitam isso: usam um authMiddleware de teste que lê o JWT gerado por
// generateTestToken (testHelper). A sessão do bit-auth é coberta em
// tests/integration/bitAuth.integration.test.js, que usa o middleware de verdade.
jest.mock('../src/middleware/auth', () => {
    const real = jest.requireActual('../src/middleware/auth');
    const jwt = require('jsonwebtoken');
    return {
        ...real,
        authMiddleware: (req, res, next) => {
            const header = req.headers.authorization || '';
            const [scheme, token] = header.split(' ');
            if (!header) return res.status(401).json({ error: 'Token não fornecido' });
            if (!/^Bearer$/i.test(scheme) || !token) {
                return res.status(401).json({ error: 'Token malformado' });
            }
            try {
                const decoded = jwt.verify(token, process.env.JWT_SECRET);
                req.userId = decoded.id;
                req.userEmail = decoded.email;
                req.userNivel = decoded.nivel;
                return next();
            } catch (err) {
                return res.status(401).json({ error: 'Token inválido' });
            }
        },
    };
});
