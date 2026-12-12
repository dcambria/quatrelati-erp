// =====================================================
// Rotas de Logs de Atividade e Erros
// v1.4.0 - Exportação CSV completa (atividades e erros)
// v1.3.1 - Corrigido bug dias=0 na limpeza
// Apenas superadmins podem acessar
// =====================================================

const express = require('express');
const router = express.Router();
const { authMiddleware, superadminOnly } = require('../middleware/auth');
const { gerarCsv } = require('../utils/csv');

// Todas as rotas requerem autenticação e nível superadmin
router.use(authMiddleware);
router.use(superadminOnly);

// Limite de linhas por exportação (proteção do servidor)
const LIMITE_EXPORTACAO = 50000;

/**
 * Monta o WHERE dos logs de atividade (usado pela listagem e pela exportação)
 */
function filtrosAtividade(query) {
    const { user_id, action, entity, data_inicio, data_fim } = query;
    const conds = [];
    const params = [];
    if (user_id) { params.push(parseInt(user_id)); conds.push(`user_id = $${params.length}`); }
    if (action) { params.push(action); conds.push(`action = $${params.length}`); }
    if (entity) { params.push(entity); conds.push(`entity = $${params.length}`); }
    if (data_inicio) { params.push(data_inicio); conds.push(`created_at >= $${params.length}`); }
    if (data_fim) { params.push(data_fim); conds.push(`created_at <= $${params.length}::date + interval '1 day'`); }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

/**
 * Monta o WHERE dos logs de erro (usado pela listagem e pela exportação)
 */
function filtrosErro(query) {
    const { user_id, error_type, endpoint, data_inicio, data_fim } = query;
    const conds = [];
    const params = [];
    if (user_id) { params.push(parseInt(user_id)); conds.push(`user_id = $${params.length}`); }
    if (error_type) { params.push(error_type); conds.push(`error_type = $${params.length}`); }
    if (endpoint) { params.push(`%${endpoint}%`); conds.push(`endpoint ILIKE $${params.length}`); }
    if (data_inicio) { params.push(data_inicio); conds.push(`created_at >= $${params.length}`); }
    if (data_fim) { params.push(data_fim); conds.push(`created_at <= $${params.length}::date + interval '1 day'`); }
    return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

const COLUNAS_ATIVIDADE = [
    { chave: 'created_at', titulo: 'Data/hora' },
    { chave: 'action', titulo: 'Ação' },
    { chave: 'user_nome', titulo: 'Usuário' },
    { chave: 'user_nivel', titulo: 'Nível' },
    { chave: 'entity', titulo: 'Entidade' },
    { chave: 'entity_id', titulo: 'ID da entidade' },
    { chave: 'entity_name', titulo: 'Nome da entidade' },
    { chave: 'details', titulo: 'Detalhes' },
    { chave: 'ip_address', titulo: 'IP' },
    { chave: 'user_agent', titulo: 'Dispositivo' },
];

const COLUNAS_ERRO = [
    { chave: 'created_at', titulo: 'Data/hora' },
    { chave: 'error_type', titulo: 'Tipo' },
    { chave: 'error_message', titulo: 'Mensagem' },
    { chave: 'method', titulo: 'Método' },
    { chave: 'endpoint', titulo: 'Endpoint' },
    { chave: 'user_nome', titulo: 'Usuário' },
    { chave: 'user_nivel', titulo: 'Nível' },
    { chave: 'ip_address', titulo: 'IP' },
    { chave: 'user_agent', titulo: 'Dispositivo' },
];

/**
 * Envia o CSV como download
 */
function enviarCsv(res, nomeBase, colunas, linhas) {
    const carimbo = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${nomeBase}-${carimbo}.csv"`);
    if (linhas.length >= LIMITE_EXPORTACAO) res.setHeader('X-Exportacao-Truncada', 'true');
    res.send(gerarCsv(colunas, linhas));
}

/**
 * GET /api/logs
 * Lista logs de atividade com filtros
 */
router.get('/', async (req, res) => {
    try {
        const { page = 1, limit = 50 } = req.query;
        const { where: whereClause, params } = filtrosAtividade(req.query);
        const paramIndex = params.length + 1;

        const query = `
            SELECT *
            FROM activity_logs
            ${whereClause}
            ORDER BY created_at DESC
            LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `;

        const offset = (parseInt(page) - 1) * parseInt(limit);
        params.push(parseInt(limit), offset);

        const result = await req.db.query(query, params);

        // Contar total
        const countParams = params.slice(0, -2);
        const countResult = await req.db.query(
            `SELECT COUNT(*) as total FROM activity_logs ${whereClause}`,
            countParams
        );
        const total = parseInt(countResult.rows[0].total);

        res.json({
            logs: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                totalPages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Erro ao listar logs:', error);
        res.status(500).json({ error: 'Erro ao listar logs' });
    }
});

/**
 * GET /api/logs/export
 * Exporta em CSV o log de atividades inteiro, com os mesmos filtros da listagem
 */
router.get('/export', async (req, res) => {
    try {
        const { where, params } = filtrosAtividade(req.query);
        const result = await req.db.query(
            `SELECT * FROM activity_logs ${where} ORDER BY created_at DESC LIMIT ${LIMITE_EXPORTACAO}`,
            params
        );
        enviarCsv(res, 'atividades', COLUNAS_ATIVIDADE, result.rows);
    } catch (error) {
        console.error('Erro ao exportar logs:', error);
        res.status(500).json({ error: 'Erro ao exportar logs' });
    }
});

/**
 * GET /api/logs/usuarios
 * Lista usuários que aparecem nos logs (para filtro)
 */
router.get('/usuarios', async (req, res) => {
    try {
        const result = await req.db.query(`
            SELECT DISTINCT user_id, user_nome, user_nivel
            FROM activity_logs
            WHERE user_id IS NOT NULL
            ORDER BY user_nome ASC
        `);

        res.json({ usuarios: result.rows });
    } catch (error) {
        console.error('Erro ao listar usuários dos logs:', error);
        res.status(500).json({ error: 'Erro ao listar usuários' });
    }
});

/**
 * GET /api/logs/acoes
 * Lista ações distintas que aparecem nos logs
 */
router.get('/acoes', async (req, res) => {
    try {
        const result = await req.db.query(`
            SELECT DISTINCT action FROM activity_logs ORDER BY action ASC
        `);

        res.json({ acoes: result.rows.map(r => r.action) });
    } catch (error) {
        console.error('Erro ao listar ações dos logs:', error);
        res.status(500).json({ error: 'Erro ao listar ações' });
    }
});

/**
 * GET /api/logs/entidades
 * Lista entidades distintas que aparecem nos logs
 */
router.get('/entidades', async (req, res) => {
    try {
        const result = await req.db.query(`
            SELECT DISTINCT entity FROM activity_logs WHERE entity IS NOT NULL ORDER BY entity ASC
        `);

        res.json({ entidades: result.rows.map(r => r.entity) });
    } catch (error) {
        console.error('Erro ao listar entidades dos logs:', error);
        res.status(500).json({ error: 'Erro ao listar entidades' });
    }
});

/**
 * GET /api/logs/estatisticas
 * Estatísticas gerais dos logs
 */
router.get('/estatisticas', async (req, res) => {
    try {
        const { dias = 30 } = req.query;

        // Validar e sanitizar parâmetro dias (1-365)
        const diasInt = Math.min(Math.max(parseInt(dias) || 30, 1), 365);

        // Total de logs nos últimos X dias
        const totalResult = await req.db.query(`
            SELECT COUNT(*) as total
            FROM activity_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
        `, [diasInt]);

        // Logs por usuário
        const porUsuarioResult = await req.db.query(`
            SELECT user_nome, COUNT(*) as total
            FROM activity_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY user_nome
            ORDER BY total DESC
            LIMIT 10
        `, [diasInt]);

        // Logs por ação
        const porAcaoResult = await req.db.query(`
            SELECT action, COUNT(*) as total
            FROM activity_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY action
            ORDER BY total DESC
        `, [diasInt]);

        // Logs por dia
        const porDiaResult = await req.db.query(`
            SELECT DATE(created_at) as data, COUNT(*) as total
            FROM activity_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY DATE(created_at)
            ORDER BY data DESC
        `, [diasInt]);

        res.json({
            total: parseInt(totalResult.rows[0].total),
            porUsuario: porUsuarioResult.rows,
            porAcao: porAcaoResult.rows,
            porDia: porDiaResult.rows,
        });
    } catch (error) {
        console.error('Erro ao buscar estatísticas:', error);
        res.status(500).json({ error: 'Erro ao buscar estatísticas' });
    }
});

// =====================================================
// ROTAS DE ERROR LOGS
// =====================================================

/**
 * GET /api/logs/errors
 * Lista logs de erro com filtros
 */
router.get('/errors', async (req, res) => {
    try {
        const { page = 1, limit = 50 } = req.query;
        const { where: whereClause, params } = filtrosErro(req.query);
        const paramIndex = params.length + 1;

        const query = `
            SELECT *
            FROM error_logs
            ${whereClause}
            ORDER BY created_at DESC
            LIMIT $${paramIndex} OFFSET $${paramIndex + 1}
        `;

        const offset = (parseInt(page) - 1) * parseInt(limit);
        params.push(parseInt(limit), offset);

        const result = await req.db.query(query, params);

        const countParams = params.slice(0, -2);
        const countResult = await req.db.query(
            `SELECT COUNT(*) as total FROM error_logs ${whereClause}`,
            countParams
        );
        const total = parseInt(countResult.rows[0].total);

        res.json({
            errors: result.rows,
            pagination: {
                page: parseInt(page),
                limit: parseInt(limit),
                total,
                totalPages: Math.ceil(total / parseInt(limit))
            }
        });
    } catch (error) {
        console.error('Erro ao listar error logs:', error);
        res.status(500).json({ error: 'Erro ao listar error logs' });
    }
});

/**
 * GET /api/logs/errors/export
 * Exporta em CSV o log de erros inteiro, com os mesmos filtros da listagem
 */
router.get('/errors/export', async (req, res) => {
    try {
        const { where, params } = filtrosErro(req.query);
        const result = await req.db.query(
            `SELECT * FROM error_logs ${where} ORDER BY created_at DESC LIMIT ${LIMITE_EXPORTACAO}`,
            params
        );
        enviarCsv(res, 'erros', COLUNAS_ERRO, result.rows);
    } catch (error) {
        console.error('Erro ao exportar error logs:', error);
        res.status(500).json({ error: 'Erro ao exportar logs de erro' });
    }
});

/**
 * GET /api/logs/errors/tipos
 * Lista tipos de erro distintos
 */
router.get('/errors/tipos', async (req, res) => {
    try {
        const result = await req.db.query(`
            SELECT DISTINCT error_type FROM error_logs ORDER BY error_type ASC
        `);

        res.json({ tipos: result.rows.map(r => r.error_type) });
    } catch (error) {
        console.error('Erro ao listar tipos de erro:', error);
        res.status(500).json({ error: 'Erro ao listar tipos de erro' });
    }
});

/**
 * GET /api/logs/errors/estatisticas
 * Estatísticas de erros
 */
router.get('/errors/estatisticas', async (req, res) => {
    try {
        const { dias = 30 } = req.query;
        const diasInt = Math.min(Math.max(parseInt(dias) || 30, 1), 365);

        // Total de erros
        const totalResult = await req.db.query(`
            SELECT COUNT(*) as total
            FROM error_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
        `, [diasInt]);

        // Erros por tipo
        const porTipoResult = await req.db.query(`
            SELECT error_type, COUNT(*) as total
            FROM error_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY error_type
            ORDER BY total DESC
        `, [diasInt]);

        // Erros por endpoint
        const porEndpointResult = await req.db.query(`
            SELECT endpoint, COUNT(*) as total
            FROM error_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY endpoint
            ORDER BY total DESC
            LIMIT 10
        `, [diasInt]);

        // Erros por dia
        const porDiaResult = await req.db.query(`
            SELECT DATE(created_at) as data, COUNT(*) as total
            FROM error_logs
            WHERE created_at >= NOW() - make_interval(days => $1)
            GROUP BY DATE(created_at)
            ORDER BY data DESC
        `, [diasInt]);

        res.json({
            total: parseInt(totalResult.rows[0].total),
            porTipo: porTipoResult.rows,
            porEndpoint: porEndpointResult.rows,
            porDia: porDiaResult.rows,
        });
    } catch (error) {
        console.error('Erro ao buscar estatísticas de erros:', error);
        res.status(500).json({ error: 'Erro ao buscar estatísticas de erros' });
    }
});

// =====================================================
// LIMPAR LOGS
// =====================================================

/**
 * DELETE /api/logs/clear
 * Limpa todos os activity logs (mantém últimos 7 dias por padrão)
 */
router.delete('/clear', async (req, res) => {
    try {
        const { dias } = req.query;
        const diasParsed = parseInt(dias);
        const diasInt = isNaN(diasParsed) ? 7 : Math.max(diasParsed, 0);

        let result;
        if (diasInt === 0) {
            // Limpar todos
            result = await req.db.query('DELETE FROM activity_logs');
        } else {
            // Manter últimos X dias
            result = await req.db.query(
                'DELETE FROM activity_logs WHERE created_at < NOW() - make_interval(days => $1)',
                [diasInt]
            );
        }

        res.json({
            message: 'Logs de atividade limpos com sucesso',
            deletados: result.rowCount
        });
    } catch (error) {
        console.error('Erro ao limpar activity logs:', error);
        res.status(500).json({ error: 'Erro ao limpar logs' });
    }
});

/**
 * DELETE /api/logs/errors/clear
 * Limpa todos os error logs (mantém últimos 7 dias por padrão)
 */
router.delete('/errors/clear', async (req, res) => {
    try {
        const { dias } = req.query;
        const diasParsed = parseInt(dias);
        const diasInt = isNaN(diasParsed) ? 7 : Math.max(diasParsed, 0);

        let result;
        if (diasInt === 0) {
            // Limpar todos
            result = await req.db.query('DELETE FROM error_logs');
        } else {
            // Manter últimos X dias
            result = await req.db.query(
                'DELETE FROM error_logs WHERE created_at < NOW() - make_interval(days => $1)',
                [diasInt]
            );
        }

        res.json({
            message: 'Logs de erro limpos com sucesso',
            deletados: result.rowCount
        });
    } catch (error) {
        console.error('Erro ao limpar error logs:', error);
        res.status(500).json({ error: 'Erro ao limpar logs de erro' });
    }
});

module.exports = router;
