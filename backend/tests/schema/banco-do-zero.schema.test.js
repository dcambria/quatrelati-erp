// =====================================================
// Teste do banco criado do zero (init.sql + migrações)
// v1.0.0 - Roda contra Postgres REAL, sem simulação
// =====================================================
//
// Por quê: os testes de integração usam um pool simulado, então o SQL nunca roda neles.
// Em dezembro de 2026 se descobriu que `init.sql` + migrações não criavam
// `pedidos.cancelado`, `pedidos.is_orcamento` nem `pedido_sequencias`: a produção só
// funcionava porque o banco veio de um dump. Este teste fecha essa lacuna.
//
// Como rodar (banco descartável, nunca o de produção):
//   docker run -d --name qt-schema -e POSTGRES_USER=quatrelati -e POSTGRES_PASSWORD=x \
//     -e POSTGRES_DB=quatrelati_pedidos -p 55432:5432 postgres:15-alpine
//   docker exec -i qt-schema psql -U quatrelati -d quatrelati_pedidos < db/init.sql
//   for f in db/migrations/*.sql; do docker exec -i qt-schema psql -U quatrelati \
//     -d quatrelati_pedidos < "$f"; done
//   DATABASE_URL=postgres://quatrelati:x@localhost:55432/quatrelati_pedidos npm run test:schema
// =====================================================

const { Pool } = require('pg');

// Colunas que o código de backend/src usa e que precisam existir. Ao escrever SQL novo
// que toque coluna nova, acrescente aqui: é o que impede o "só funciona no dump".
const COLUNAS_EXIGIDAS = {
    pedidos: [
        'id', 'data_pedido', 'cliente_id', 'numero_pedido', 'nf', 'data_entrega',
        'data_entrega_real', 'quantidade_caixas', 'peso_kg', 'preco_unitario', 'total',
        'entregue', 'liberado_em', 'liberado_por', 'is_orcamento', 'cancelado',
        'motivo_cancelamento', 'observacoes', 'preco_descarga_pallet',
        'horario_recebimento', 'created_by', 'created_at', 'updated_at'
    ],
    pedido_sequencias: ['ano_mes', 'ultimo_sequencial'],
    pedido_itens: ['id', 'pedido_id', 'produto_id', 'quantidade_caixas', 'peso_kg'],
    clientes: ['id', 'nome', 'razao_social', 'cnpj_cpf', 'email', 'telefone', 'vendedor_id', 'ativo'],
    produtos: ['id', 'nome', 'preco_padrao', 'peso_caixa_kg', 'ativo'],
    usuarios: ['id', 'nome', 'email', 'nivel', 'is_vendedor', 'pode_visualizar_todos', 'bit_auth_sub'],
    activity_logs: ['id', 'user_id', 'user_nome', 'user_nivel', 'action', 'entity', 'entity_id', 'entity_name', 'details', 'ip_address', 'user_agent', 'country'],
    error_logs: ['id', 'error_type', 'error_message', 'stack_trace', 'ip_address', 'user_agent', 'country', 'attempted_email', 'request_method', 'request_url']
};

describe('Banco criado do zero', () => {
    let pool;

    beforeAll(async () => {
        const connectionString = process.env.DATABASE_URL ||
            'postgres://quatrelati:quatrelati2026@localhost:5434/quatrelati_pedidos';
        pool = new Pool({ connectionString });
        await pool.query('SELECT 1');
    });

    afterAll(async () => {
        if (pool) await pool.end();
    });

    test.each(Object.entries(COLUNAS_EXIGIDAS))('tabela %s tem as colunas que o código usa', async (tabela, colunas) => {
        const { rows } = await pool.query(
            'SELECT column_name FROM information_schema.columns WHERE table_schema = \'public\' AND table_name = $1',
            [tabela]
        );
        const existentes = rows.map(r => r.column_name);
        expect(existentes.length).toBeGreaterThan(0);
        expect(colunas.filter(c => !existentes.includes(c))).toEqual([]);
    });

    test('abas Orçamentos, Cancelados e Pedidos executam sem erro de coluna', async () => {
        for (const filtro of ['p.cancelado = true', 'p.is_orcamento = true', 'p.is_orcamento = false AND p.cancelado = false']) {
            const { rows } = await pool.query(`SELECT count(*)::int AS n FROM pedidos p WHERE ${filtro}`);
            expect(typeof rows[0].n).toBe('number');
        }
    });

    test('a restrição de nível aceita todos os níveis que o código usa e recusa os de fora', async () => {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            for (const nivel of ['superadmin', 'admin', 'vendedor', 'visualizador']) {
                await client.query('SAVEPOINT s');
                await client.query(
                    "INSERT INTO usuarios (nome, email, senha_hash, nivel) VALUES ($1, $2, 'x', $3)",
                    [`Teste ${nivel}`, `${nivel}-schema@teste.local`, nivel]);
                await client.query('RELEASE SAVEPOINT s');
            }
            await client.query('SAVEPOINT s');
            await expect(client.query(
                "INSERT INTO usuarios (nome, email, senha_hash, nivel) VALUES ('X', 'x-schema@teste.local', 'x', 'chefe')"
            )).rejects.toThrow(/usuarios_nivel_check/);
        } finally {
            await client.query('ROLLBACK');
            client.release();
        }
    });

    test('o log de atividades grava de verdade (o INSERT do middleware roda sem erro de coluna)', async () => {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            await client.query(`
                INSERT INTO activity_logs (user_id, user_nome, user_nivel, action, entity, entity_id, entity_name, details, ip_address, user_agent, country)
                VALUES (NULL, 'Teste', 'admin', 'liberar', 'pedido', 1, 'S1', '{}', '127.0.0.1', 'jest', 'BR')`);
        } finally {
            await client.query('ROLLBACK');
            client.release();
        }
    });

    test('numeração: o sequencial avança e não repete número de pedido existente', async () => {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const chave = '9912';
            const sql = `INSERT INTO pedido_sequencias (ano_mes, ultimo_sequencial) VALUES ($1, 1)
                         ON CONFLICT (ano_mes) DO UPDATE SET ultimo_sequencial = pedido_sequencias.ultimo_sequencial + 1
                         RETURNING ultimo_sequencial`;
            const a = await client.query(sql, [chave]);
            const b = await client.query(sql, [chave]);
            expect(a.rows[0].ultimo_sequencial).toBe(1);
            expect(b.rows[0].ultimo_sequencial).toBe(2);

            // O sequencial de cada mês com pedido já existente não pode ficar atrás do maior número.
            const { rows } = await client.query(`
                SELECT s.ano_mes, s.ultimo_sequencial, m.maior
                FROM pedido_sequencias s
                JOIN (SELECT left(numero_pedido, 4) AS chave, MAX(substr(numero_pedido, 5)::int) AS maior
                      FROM pedidos WHERE numero_pedido ~ '^[0-9]{5,}$' GROUP BY 1) m ON m.chave = s.ano_mes`);
            for (const r of rows) expect(r.ultimo_sequencial).toBeGreaterThanOrEqual(r.maior);
        } finally {
            await client.query('ROLLBACK');
            client.release();
        }
    });

    test('orçamento, cancelamento e reativação funcionam de ponta a ponta no SQL', async () => {
        const client = await pool.connect();
        try {
            await client.query('BEGIN');
            const cli = await client.query('SELECT id FROM clientes LIMIT 1');
            const ins = await client.query(`
                INSERT INTO pedidos (data_pedido, cliente_id, numero_pedido, quantidade_caixas, peso_kg, preco_unitario, total, is_orcamento)
                VALUES (CURRENT_DATE, $1, 'O9912TESTE', 1, 10, 5, 50, true) RETURNING *`, [cli.rows[0].id]);
            expect(ins.rows[0].is_orcamento).toBe(true);
            expect(ins.rows[0].cancelado).toBe(false);

            const canc = await client.query(
                'UPDATE pedidos SET cancelado = true, motivo_cancelamento = $1 WHERE id = $2 RETURNING cancelado, motivo_cancelamento',
                ['teste', ins.rows[0].id]);
            expect(canc.rows[0]).toEqual({ cancelado: true, motivo_cancelamento: 'teste' });

            const reat = await client.query(
                'UPDATE pedidos SET cancelado = false, motivo_cancelamento = NULL WHERE id = $1 RETURNING cancelado, motivo_cancelamento',
                [ins.rows[0].id]);
            expect(reat.rows[0]).toEqual({ cancelado: false, motivo_cancelamento: null });
        } finally {
            await client.query('ROLLBACK');
            client.release();
        }
    });
});
