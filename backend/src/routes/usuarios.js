// =====================================================
// Rotas de Usuários
// v2.0.0 - Sem senha, convite nem tour por primeiro acesso: o login é do bit-auth
// =====================================================

const express = require('express');
const router = express.Router();
const { authMiddleware, adminOnly } = require('../middleware/auth');
const { usuarioValidation, usuarioUpdateValidation, idValidation } = require('../middleware/validation');
const { activityLogMiddleware } = require('../middleware/activityLog');

const SEM_SENHA_LOCAL = '!sem-senha-local';

// Todas as rotas requerem autenticação e nível admin ou superadmin
router.use(authMiddleware);
router.use(adminOnly);

/**
 * GET /api/usuarios
 * Lista todos os usuários (inclui último acesso)
 */
router.get('/', async (req, res) => {
    try {
        const { ativo } = req.query;

        let whereClause = '';
        let params = [];

        if (ativo !== undefined) {
            whereClause = 'WHERE u.ativo = $1';
            params.push(ativo === 'true');
        }

        // Busca usuários com último login (do activity_logs)
        const result = await req.db.query(`
            SELECT
                u.id, u.nome, u.email, u.telefone, u.nivel, u.ativo,
                u.is_vendedor, u.created_at, u.updated_at,
                (
                    SELECT created_at
                    FROM activity_logs
                    WHERE user_id = u.id AND action = 'login'
                    ORDER BY created_at DESC
                    LIMIT 1
                ) as ultimo_acesso
            FROM usuarios u
            ${whereClause}
            ORDER BY u.nome ASC
        `, params);

        res.json({ usuarios: result.rows });
    } catch (error) {
        console.error('Erro ao listar usuários:', error);
        res.status(500).json({ error: 'Erro ao listar usuários' });
    }
});

/**
 * GET /api/usuarios/:id
 * Detalhes de um usuário
 */
router.get('/:id', idValidation, async (req, res) => {
    try {
        const { id } = req.params;

        const result = await req.db.query(`
            SELECT id, nome, email, telefone, nivel, ativo, is_vendedor, created_at, updated_at
            FROM usuarios
            WHERE id = $1
        `, [id]);

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Usuário não encontrado' });
        }

        res.json({ usuario: result.rows[0] });
    } catch (error) {
        console.error('Erro ao buscar usuário:', error);
        res.status(500).json({ error: 'Erro ao buscar usuário' });
    }
});

/**
 * POST /api/usuarios
 * Criar novo usuário
 */
router.post('/', usuarioValidation, activityLogMiddleware('criar', 'usuario'), async (req, res) => {
    try {
        const { nome, email, telefone, nivel = 'vendedor', is_vendedor = false } = req.body;

        // Verificar se email já existe
        const emailExiste = await req.db.query(
            'SELECT id FROM usuarios WHERE email = $1',
            [email]
        );

        if (emailExiste.rows.length > 0) {
            return res.status(400).json({ error: 'Email já cadastrado' });
        }

        // Sem senha local: a pessoa entra pelo bit-auth. O valor não é um hash bcrypt,
        // então nenhuma senha confere com ele (a coluna sai em migração própria).
        const senhaHash = SEM_SENHA_LOCAL;

        const result = await req.db.query(`
            INSERT INTO usuarios (nome, email, telefone, senha_hash, nivel, is_vendedor)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, nome, email, telefone, nivel, ativo, is_vendedor, created_at
        `, [nome, email, telefone || null, senhaHash, nivel, is_vendedor]);

        res.status(201).json({
            message: 'Usuário criado com sucesso',
            usuario: result.rows[0]
        });
    } catch (error) {
        console.error('Erro ao criar usuário:', error);
        res.status(500).json({ error: 'Erro ao criar usuário' });
    }
});

/**
 * PUT /api/usuarios/:id
 * Atualizar usuário
 */
router.put('/:id', idValidation, usuarioUpdateValidation, activityLogMiddleware('atualizar', 'usuario'), async (req, res) => {
    try {
        const { id } = req.params;
        const { nome, email, telefone, nivel, ativo, is_vendedor } = req.body;

        // Verificar se usuário existe
        const usuarioAtual = await req.db.query(
            'SELECT * FROM usuarios WHERE id = $1',
            [id]
        );

        if (usuarioAtual.rows.length === 0) {
            return res.status(404).json({ error: 'Usuário não encontrado' });
        }

        // Verificar se está tentando desativar o próprio usuário
        if (parseInt(id) === req.userId && ativo === false) {
            return res.status(400).json({ error: 'Você não pode desativar seu próprio usuário' });
        }

        // Admin não pode editar superadmin
        if (usuarioAtual.rows[0].nivel === 'superadmin' && req.userNivel !== 'superadmin') {
            return res.status(403).json({ error: 'Apenas superadmin pode editar outro superadmin' });
        }

        // Admin não pode promover a superadmin
        if (nivel === 'superadmin' && req.userNivel !== 'superadmin') {
            return res.status(403).json({ error: 'Apenas superadmin pode promover usuários a superadmin' });
        }

        // Verificar se email já existe (se foi alterado)
        if (email && email !== usuarioAtual.rows[0].email) {
            const emailExiste = await req.db.query(
                'SELECT id FROM usuarios WHERE email = $1 AND id != $2',
                [email, id]
            );

            if (emailExiste.rows.length > 0) {
                return res.status(400).json({ error: 'Email já cadastrado' });
            }
        }

        const result = await req.db.query(`
            UPDATE usuarios
            SET nome = COALESCE($1, nome),
                email = COALESCE($2, email),
                telefone = COALESCE($3, telefone),
                nivel = COALESCE($4, nivel),
                ativo = COALESCE($5, ativo),
                is_vendedor = COALESCE($6, is_vendedor)
            WHERE id = $7
            RETURNING id, nome, email, telefone, nivel, ativo, is_vendedor, created_at, updated_at
        `, [nome, email, telefone, nivel, ativo, is_vendedor, id]);

        res.json({
            message: 'Usuário atualizado com sucesso',
            usuario: result.rows[0]
        });
    } catch (error) {
        console.error('Erro ao atualizar usuário:', error);
        res.status(500).json({ error: 'Erro ao atualizar usuário' });
    }
});

/**
 * DELETE /api/usuarios/:id
 * Soft delete do usuário
 */
router.delete('/:id', idValidation, activityLogMiddleware('excluir', 'usuario'), async (req, res) => {
    try {
        const { id } = req.params;

        // Não permitir excluir o próprio usuário
        if (parseInt(id) === req.userId) {
            return res.status(400).json({ error: 'Você não pode excluir seu próprio usuário' });
        }

        // Verificar se usuário existe
        const usuarioAtual = await req.db.query(
            'SELECT * FROM usuarios WHERE id = $1',
            [id]
        );

        if (usuarioAtual.rows.length === 0) {
            return res.status(404).json({ error: 'Usuário não encontrado' });
        }

        // Admin não pode excluir superadmin
        if (usuarioAtual.rows[0].nivel === 'superadmin' && req.userNivel !== 'superadmin') {
            return res.status(403).json({ error: 'Apenas superadmin pode excluir outro superadmin' });
        }

        // Verificar se usuário criou pedidos
        const pedidosResult = await req.db.query(
            'SELECT COUNT(*) as total FROM pedidos WHERE created_by = $1',
            [id]
        );

        if (parseInt(pedidosResult.rows[0].total) > 0) {
            // Soft delete se criou pedidos
            const result = await req.db.query(`
                UPDATE usuarios SET ativo = false WHERE id = $1
                RETURNING id, nome, email, nivel, ativo
            `, [id]);

            // Encerrar as sessões do bit-auth (a sessão já cai no próximo pedido, pois o usuário ficou inativo)
            await req.db.query('DELETE FROM sessoes_bitauth WHERE usuario_id = $1', [id]);

            return res.json({
                message: 'Usuário desativado (possui pedidos vinculados)',
                usuario: result.rows[0]
            });
        }

        // Hard delete se não criou pedidos
        // Remover registros relacionados antes de excluir o usuário
        await req.db.query('DELETE FROM sessoes_bitauth WHERE usuario_id = $1', [id]);
        await req.db.query('DELETE FROM activity_logs WHERE user_id = $1', [id]);
        await req.db.query('DELETE FROM error_logs WHERE user_id = $1', [id]);

        const result = await req.db.query(
            'DELETE FROM usuarios WHERE id = $1 RETURNING id, nome, email',
            [id]
        );

        res.json({
            message: 'Usuário excluído com sucesso',
            usuario: result.rows[0]
        });
    } catch (error) {
        console.error('Erro ao excluir usuário:', error);
        res.status(500).json({ error: 'Erro ao excluir usuário' });
    }
});

module.exports = router;
