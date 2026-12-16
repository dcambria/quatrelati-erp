// =====================================================
// Servidor de smoke: rotas REAIS do backend sobre Postgres REAL
// v1.0.0 - Só a autenticação é substituída (o bit-auth não existe local)
// =====================================================
//
// Uso exclusivo do smoke (tests/smoke/rodar-smoke.sh). Monta as mesmas rotas do server.js,
// com o mesmo SQL, contra o banco descartável. A sessão vira um cookie `smoke_usuario=<id>`:
// o usuário vem do banco, com o nível que ele tem, então permissões e filtros por vendedor
// valem de verdade. Nunca aponte DATABASE_URL para o banco de produção.

const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const url = process.env.DATABASE_URL || '';
if (!/localhost|127\.0\.0\.1/.test(url)) {
    console.error('smoke recusa DATABASE_URL que não seja local');
    process.exit(1);
}

// Troca o middleware de autenticação ANTES de carregar as rotas, que o desestruturam no load
const auth = require('../../src/middleware/auth');
auth.authMiddleware = async (req, res, next) => {
    const id = /(?:^|;\s*)smoke_usuario=(\d+)/.exec(req.headers.cookie || '')?.[1];
    if (!id) return res.status(401).json({ error: 'Sessão inválida' });
    const { rows } = await req.db.query('SELECT id, email, nivel, ativo FROM usuarios WHERE id = $1', [Number(id)]);
    if (!rows[0] || !rows[0].ativo) return res.status(401).json({ error: 'Usuário inativo' });
    req.userId = rows[0].id; req.userEmail = rows[0].email; req.userNivel = rows[0].nivel;
    next();
};

const app = express();
const pool = new Pool({ connectionString: url });
app.use((req, res, next) => { req.db = pool; next(); });
app.use(express.json());

// Cabeçalho do SDK do bit-auth (componente estático) e a lista de apps
app.get('/api/auth/cabecalho/cabecalho.:ext', async (req, res) => {
    const { respostaDoComponente } = await import(require('url').pathToFileURL(
        path.join(__dirname, '../../node_modules/@bureau/auth-rp/dist/index.js')).href);
    const r = respostaDoComponente(req.params.ext);
    res.type(req.params.ext === 'js' ? 'application/javascript' : 'text/css').send(r.corpo);
});
app.get('/api/auth/cabecalho/apps', (req, res) => res.json({ disponivel: true, apps: [] }));
app.get('/api/auth/me', auth.authMiddleware, async (req, res) => {
    const { rows } = await req.db.query(
        'SELECT id, nome, email, telefone, nivel, ativo, pode_visualizar_todos, is_vendedor, created_at FROM usuarios WHERE id = $1', [req.userId]);
    res.json({ user: rows[0] });
});

for (const [rota, arquivo] of [
    ['pedidos', 'pedidos'], ['clientes', 'clientes'], ['produtos', 'produtos'], ['usuarios', 'usuarios'],
    ['dashboard', 'dashboard'], ['logs', 'logs'], ['configuracoes', 'configuracoes'], ['contatos', 'contatos'],
]) {
    app.use(`/api/${rota}`, require(`../../src/routes/${arquivo}`));
}
app.use((req, res) => res.status(404).json({ error: 'Rota não encontrada', path: req.path }));

const porta = Number(process.env.PORT || 3099);
app.listen(porta, () => console.log(`smoke-backend em ${porta}`));
