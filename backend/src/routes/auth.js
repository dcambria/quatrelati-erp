// =====================================================
// Rotas de Autenticação
// v2.0.0 - Só /me e /profile: o login é do bit-auth (routes/bitAuth.js)
// =====================================================

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../middleware/auth');
const { logActivity } = require('../middleware/activityLog');
const { getRealIP, getCountryFromIP } = require('../utils/ipUtils');

/**
 * GET /api/auth/me
 * Retorna dados do usuário autenticado
 */
router.get('/me', authMiddleware, async (req, res) => {
    try {
        const result = await req.db.query(
            'SELECT id, nome, email, telefone, nivel, ativo, pode_visualizar_todos, is_vendedor, created_at FROM usuarios WHERE id = $1',
            [req.userId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Usuário não encontrado' });
        }

        res.json({ user: result.rows[0] });
    } catch (error) {
        console.error('Erro ao buscar usuário:', error);
        res.status(500).json({ error: 'Erro ao buscar dados do usuário' });
    }
});

/**
 * PUT /api/auth/profile
 * Atualiza dados do perfil do usuário autenticado
 */
router.put('/profile', authMiddleware, async (req, res) => {
    try {
        const { nome, telefone } = req.body;

        if (!nome || nome.trim().length < 2) {
            return res.status(400).json({ error: 'Nome é obrigatório (mínimo 2 caracteres)' });
        }

        // Buscar dados anteriores para comparação no log
        const userBefore = await req.db.query(
            'SELECT nome, telefone, nivel FROM usuarios WHERE id = $1',
            [req.userId]
        );

        const result = await req.db.query(`
            UPDATE usuarios
            SET nome = $1, telefone = $2
            WHERE id = $3
            RETURNING id, nome, email, telefone, nivel, ativo, is_vendedor, created_at
        `, [nome.trim(), telefone || null, req.userId]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Usuário não encontrado' });
        }

        const user = result.rows[0];

        // Registrar atualização de perfil no activity log
        await logActivity(req.db, {
            userId: req.userId,
            userNome: user.nome,
            userNivel: user.nivel,
            action: 'atualizar_perfil',
            entity: 'auth',
            entityId: req.userId,
            entityName: user.email,
            details: {
                before: userBefore.rows[0],
                after: { nome: user.nome, telefone: user.telefone }
            },
            ipAddress: getRealIP(req),
            userAgent: req.get('User-Agent'),
            country: await getCountryFromIP(getRealIP(req)),
        });

        res.json({
            message: 'Perfil atualizado com sucesso',
            user
        });
    } catch (error) {
        console.error('Erro ao atualizar perfil:', error);
        res.status(500).json({ error: 'Erro ao atualizar perfil' });
    }
});

module.exports = router;
