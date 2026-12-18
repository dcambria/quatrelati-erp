// =====================================================
// Escopo por dono - fecha o IDOR nas rotas por id
// v1.0.0 - vendedor só alcança o que é dele; visualizador só lê
// =====================================================
//
// Antes: as rotas /:id de pedidos e clientes só exigiam login e consultavam `WHERE id = $1`.
// Qualquer usuário logado lia, editava e cancelava pedidos de outros vendedores e lia os dados
// pessoais dos clientes deles. O vendedorFilterMiddleware só protegia as listagens.
//
// Regra (a mesma das listagens): admin e superadmin veem tudo; quem tem
// `pode_visualizar_todos` vê tudo; os demais só alcançam o que é seu — o pedido em que
// `created_by` é o usuário, o cliente em que `vendedor_id` é o usuário. O que é de outro
// responde 404, igual ao que não existe, para não revelar que o id existe.
// O visualizador só lê: qualquer método que não seja GET, HEAD ou OPTIONS recebe 403.

const NIVEIS_ADMIN = ['superadmin', 'admin'];
const METODOS_DE_LEITURA = ['GET', 'HEAD', 'OPTIONS'];

/**
 * Carrega nível e permissão do usuário no banco (a fonte de verdade, não o token)
 * e a anexa em req.escopo.
 */
async function carregarEscopo(req) {
    const r = await req.db.query(
        'SELECT nivel, pode_visualizar_todos FROM usuarios WHERE id = $1',
        [req.userId]
    );
    if (r.rows.length === 0) return null;
    const { nivel, pode_visualizar_todos } = r.rows[0];
    const isAdmin = NIVEIS_ADMIN.includes(nivel);
    req.escopo = {
        nivel,
        isAdmin,
        canViewAll: isAdmin || Boolean(pode_visualizar_todos),
    };
    return req.escopo;
}

/**
 * Para router.use(): o visualizador só lê. Só consulta o banco em escrita.
 */
const bloquearEscritaDoVisualizador = async (req, res, next) => {
    if (METODOS_DE_LEITURA.includes(req.method)) return next();
    try {
        const escopo = await carregarEscopo(req);
        if (!escopo) return res.status(404).json({ error: 'Usuário não encontrado' });
        if (escopo.nivel === 'visualizador') {
            return res.status(403).json({ error: 'O perfil visualizador só consulta, não altera' });
        }
        return next();
    } catch (error) {
        console.error('[EscopoPorDono] Erro ao verificar o nível do usuário:', error.message);
        return res.status(500).json({ error: 'Erro interno ao verificar permissões' });
    }
};

/**
 * Para router.param('id', ...): bloqueia o id que não é do usuário.
 * `tabela` e `colunaDono` são constantes do código, nunca entrada do usuário.
 */
const escopoPorDono = (tabela, colunaDono, rotulo) => async (req, res, next, id) => {
    // Id que não é número segue para a validação da rota, que responde 400
    if (!/^\d+$/.test(String(id))) return next();
    try {
        const escopo = req.escopo || await carregarEscopo(req);
        if (!escopo) return res.status(404).json({ error: 'Usuário não encontrado' });
        if (escopo.nivel === 'visualizador' && !METODOS_DE_LEITURA.includes(req.method)) {
            return res.status(403).json({ error: 'O perfil visualizador só consulta, não altera' });
        }
        if (escopo.canViewAll) return next();

        const dono = await req.db.query(`SELECT ${colunaDono} AS dono FROM ${tabela} WHERE id = $1`, [id]);
        // Não existe: a rota responde o 404 de sempre
        if (dono.rows.length === 0) return next();
        if (dono.rows[0].dono !== req.userId) {
            return res.status(404).json({ error: `${rotulo} não encontrado` });
        }
        return next();
    } catch (error) {
        console.error('[EscopoPorDono] Erro ao verificar o dono:', error.message);
        return res.status(500).json({ error: 'Erro interno ao verificar permissões' });
    }
};

module.exports = { escopoPorDono, bloquearEscritaDoVisualizador };
