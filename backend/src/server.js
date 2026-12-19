// =====================================================
// Sistema de Gestão de Pedidos - Laticínio Quatrelati
// Backend API Server v1.5.0 - Orçamentos + Cancelamento
// =====================================================

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const { Pool } = require('pg');

// Importar middlewares
const { errorLogMiddleware, globalErrorHandler } = require('./middleware/errorLog');

// Importar rotas
const authRoutes = require('./routes/auth');
const bitAuthRoutes = require('./routes/bitAuth')();
const pedidosRoutes = require('./routes/pedidos');
const clientesRoutes = require('./routes/clientes');
const produtosRoutes = require('./routes/produtos');
const usuariosRoutes = require('./routes/usuarios');
const dashboardRoutes = require('./routes/dashboard');
const uploadRoutes = require('./routes/upload');
const logsRoutes = require('./routes/logs');
const configuracoesRoutes = require('./routes/configuracoes');
const contactRoutes = require('./routes/contact');
const contatosRoutes = require('./routes/contatos');
const intercomRoutes = require('./routes/intercom');
const relatosRoutes = require('./routes/relatos');

// Importar utilitários
const { getTrustProxyHops } = require('./utils/trustProxy');
const { bitAuthConfigurado } = require('./services/bitAuth');

const app = express();
const PORT = process.env.PORT || 3001;

// Confiar em exatamente 1 salto de proxy (cloudflared, atrás da Cloudflare).
// Nunca `true`: o cliente forjaria o X-Forwarded-For e escolheria o próprio req.ip,
// burlando os limitadores de tentativa. Ver utils/trustProxy.js.
app.set('trust proxy', getTrustProxyHops());

// Configuração do pool de conexão PostgreSQL
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
});

// Middleware para disponibilizar o pool em todas as rotas
app.use((req, res, next) => {
    req.db = pool;
    next();
});

// Middleware de log de erros (deve vir antes das rotas)
app.use(errorLogMiddleware());

// Middlewares de segurança e parsing
app.use(helmet());

// Configurar CORS - suporta múltiplas origens separadas por vírgula
const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(o => o.trim())
    : ['http://localhost:3000', 'http://localhost:3002'];

app.use(cors({
    origin: corsOrigins,
    credentials: true,
}));
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
// Formato padrão dos bit apps: a versão vem do package.json (fonte única)
const { version: VERSAO } = require('../package.json');
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        service: 'quatrelati-erp',
        versao: VERSAO
    });
});

// Rotas da API
app.use('/api/auth', bitAuthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/pedidos', pedidosRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/produtos', produtosRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/logs', logsRoutes);
app.use('/api/configuracoes', configuracoesRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/contatos', contatosRoutes);
app.use('/api/intercom', intercomRoutes);
app.use('/api/relatos', relatosRoutes);

// Middleware de tratamento de erros 404
app.use((req, res, next) => {
    res.status(404).json({
        error: 'Rota não encontrada',
        path: req.path
    });
});

// Middleware de tratamento de erros gerais (com logging)
app.use(globalErrorHandler);

// Iniciar servidor
app.listen(PORT, () => {
    console.log('=====================================================');
    console.log('  Sistema de Gestão de Pedidos - Laticínio Quatrelati');
    console.log('  API Server v1.5.0');
    console.log('=====================================================');
    console.log(`  Servidor rodando em http://localhost:${PORT}`);
    console.log(`  Ambiente: ${process.env.NODE_ENV || 'development'}`);
    console.log('=====================================================');

    if (!bitAuthConfigurado()) {
        console.warn('[BIT-AUTH] Variáveis BIT_AUTH_* ausentes: ninguém consegue entrar até configurá-las.');
    }
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM recebido. Encerrando conexões...');
    await pool.end();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('SIGINT recebido. Encerrando conexões...');
    await pool.end();
    process.exit(0);
});

module.exports = app;
