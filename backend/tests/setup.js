// =====================================================
// Jest Setup - Configuração Global para Testes
// =====================================================

// Definir variáveis de ambiente antes de qualquer teste
process.env.JWT_SECRET = 'test-jwt-secret-for-all-tests';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-for-all-tests';
process.env.NODE_ENV = 'test';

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
