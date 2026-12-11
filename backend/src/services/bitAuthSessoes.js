// =====================================================
// Sessões do login pelo bit-auth (tabela sessoes_bitauth)
// v1.0.0 - A sessão do SDK fica no servidor; o navegador só leva um id opaco em cookie.
// Instantes em segundos (epoch), na mesma base que o SDK usa em sessaoLocalExpirou.
// =====================================================

const crypto = require('crypto');

const agoraEmSegundos = () => Math.floor(Date.now() / 1000);

const montar = (row) => ({
    id: row.id,
    usuarioId: row.usuario_id,
    sessao: JSON.parse(row.dados),
    iniciadaEm: Number(row.iniciada_em),
    ultimaAtividadeEm: Number(row.ultima_atividade_em),
    ultimaRevalidacao: row.ultima_revalidacao === null ? null : Number(row.ultima_revalidacao),
});

/**
 * Cria o repositório de sessões sobre o pool do pg.
 * @param {Object} pool - pool do pg
 */
const criarSessoes = (pool) => ({
    /** Grava a sessão recém-criada e devolve o id opaco do cookie. */
    async criar(sessao, usuarioId, agora = agoraEmSegundos()) {
        const id = crypto.randomBytes(32).toString('base64url');
        await pool.query(
            `INSERT INTO sessoes_bitauth
                (id, usuario_id, sub, sid, dados, iniciada_em, ultima_atividade_em, ultima_revalidacao)
             VALUES ($1, $2, $3, $4, $5, $6, $6, $6)`,
            [id, usuarioId, sessao.sub, sessao.sid, JSON.stringify(sessao), agora]
        );
        return id;
    },

    async ler(id) {
        if (!id) return null;
        const result = await pool.query('SELECT * FROM sessoes_bitauth WHERE id = $1', [id]);
        return result.rows.length > 0 ? montar(result.rows[0]) : null;
    },

    /** Persiste a sessão do SDK (tokens renovados) e os instantes de controle. */
    async salvar(id, { sessao, ultimaAtividadeEm, ultimaRevalidacao }) {
        await pool.query(
            `UPDATE sessoes_bitauth
                SET dados = $2, ultima_atividade_em = $3, ultima_revalidacao = $4
              WHERE id = $1`,
            [id, JSON.stringify(sessao), ultimaAtividadeEm, ultimaRevalidacao]
        );
    },

    /** Só o instante de atividade (barato, sem reescrever os tokens). */
    async tocar(id, ultimaAtividadeEm) {
        await pool.query('UPDATE sessoes_bitauth SET ultima_atividade_em = $2 WHERE id = $1', [
            id,
            ultimaAtividadeEm,
        ]);
    },

    async remover(id) {
        await pool.query('DELETE FROM sessoes_bitauth WHERE id = $1', [id]);
    },

    /**
     * Apaga as sessões de um aviso de logout: pelo sid, ou todas do sub quando não há sid.
     * Devolve as sessões apagadas para quem chama revogar os refresh tokens (C11).
     */
    async removerPorAviso({ sid, sub }) {
        const result = sid
            ? await pool.query('DELETE FROM sessoes_bitauth WHERE sid = $1 RETURNING dados', [sid])
            : await pool.query('DELETE FROM sessoes_bitauth WHERE sub = $1 RETURNING dados', [sub]);
        return result.rows.map((row) => JSON.parse(row.dados));
    },
});

module.exports = { criarSessoes, agoraEmSegundos };
