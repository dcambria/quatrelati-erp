// Smoke do escopo por dono por HTTP real: servidor-smoke.js (rotas e middlewares reais) sobre
// Postgres real, dois vendedores, um visualizador e um admin. Substitui a conferência manual
// "entre como vendedor e abra o pedido de outro". Uso: backend/tests/smoke/idor-smoke.sh
const { Pool } = require('pg');
const BASE = process.env.SMOKE_BASE;
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
let falhas = 0;
const confere = (nome, cond, detalhe = '') => { console.log(`${cond ? 'ok  ' : 'FALHA'} ${nome}${cond ? '' : ' ' + detalhe}`); if (!cond) falhas++; };
const chama = async (usuario, metodo, caminho, corpo) => {
    const r = await fetch(`${BASE}${caminho}`, {
        method: metodo,
        headers: { cookie: `smoke_usuario=${usuario}`, 'content-type': 'application/json' },
        body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const texto = await r.text();
    return { status: r.status, texto };
};
const pedido = async (id) => (await pool.query('SELECT cancelado, nf, created_by FROM pedidos WHERE id = $1', [id])).rows[0];

(async () => {
    const u = {};
    for (const [k, nivel, todos] of [['ana', 'vendedor', false], ['beto', 'vendedor', false], ['vis', 'visualizador', false], ['adm', 'admin', true]]) {
        u[k] = (await pool.query(
            `INSERT INTO usuarios (nome, email, senha_hash, nivel, is_vendedor, pode_visualizar_todos) VALUES ($1,$2,'x',$3,$4,$5) RETURNING id`,
            [k, `${k}@idor.smoke`, nivel, nivel === 'vendedor', todos])).rows[0].id;
    }
    const cli = async (nome, v) => (await pool.query(
        `INSERT INTO clientes (nome, cnpj_cpf, vendedor_id, created_by) VALUES ($1,'77.777.777/0001-77',$2,$2) RETURNING id`, [nome, v])).rows[0].id;
    const ped = async (num, c, v) => (await pool.query(
        `INSERT INTO pedidos (data_pedido, cliente_id, numero_pedido, quantidade_caixas, peso_kg, preco_unitario, total, created_by)
         VALUES (CURRENT_DATE,$1,$2,1,10,1,10,$3) RETURNING id`, [c, num, v])).rows[0].id;
    const cAna = await cli('Cliente Ana', u.ana), cBeto = await cli('Cliente Beto', u.beto);
    const pAna = await ped('IDOR-A', cAna, u.ana), pBeto = await ped('IDOR-B', cBeto, u.beto);

    confere('sem sessão: 401', (await fetch(`${BASE}/api/pedidos/${pAna}`)).status === 401);
    confere('Ana lê o próprio pedido', (await chama(u.ana, 'GET', `/api/pedidos/${pAna}`)).status === 200);
    confere('Ana lê o próprio cliente', (await chama(u.ana, 'GET', `/api/clientes/${cAna}`)).status === 200);

    const lePedido = await chama(u.ana, 'GET', `/api/pedidos/${pBeto}`);
    confere('Ana não lê pedido do Beto (404)', lePedido.status === 404, `status ${lePedido.status}`);
    const leCliente = await chama(u.ana, 'GET', `/api/clientes/${cBeto}`);
    confere('Ana não lê cliente do Beto (404, sem CNPJ no corpo)', leCliente.status === 404 && !leCliente.texto.includes('77.777.777'), `status ${leCliente.status}`);
    confere('Ana não lê os pedidos do cliente do Beto (404)', (await chama(u.ana, 'GET', `/api/clientes/${cBeto}/pedidos`)).status === 404);
    confere('Ana não gera o PDF do pedido do Beto (404)', (await chama(u.ana, 'GET', `/api/pedidos/${pBeto}/pdf`)).status === 404);

    const antes = await pedido(pBeto);
    const escritas = [
        ['PUT', `/api/pedidos/${pBeto}`, { nf: 'HACK', created_by: u.ana }],
        ['PATCH', `/api/pedidos/${pBeto}/cancelar`, { motivo: 'x' }],
        ['PATCH', `/api/pedidos/${pBeto}/entregar`, {}],
        ['DELETE', `/api/pedidos/${pBeto}`],
        ['PUT', `/api/clientes/${cBeto}`, { nome: 'HACK' }],
        ['DELETE', `/api/clientes/${cBeto}`],
    ];
    for (const [m, c, corpo] of escritas) {
        const r = await chama(u.ana, m, c, corpo);
        confere(`Ana ${m} ${c.replace(/\d+/g, ':id')} no alheio dá 404`, r.status === 404, `status ${r.status}`);
    }
    confere('o pedido do Beto ficou intacto no banco', JSON.stringify(await pedido(pBeto)) === JSON.stringify(antes));
    confere('o cliente do Beto continua no banco', (await pool.query('SELECT 1 FROM clientes WHERE id=$1', [cBeto])).rowCount === 1);

    const reat = await chama(u.ana, 'PUT', `/api/pedidos/${pAna}`, { nf: 'X', created_by: u.beto });
    confere('Ana não reatribui o próprio pedido ao Beto (403)', reat.status === 403 && (await pedido(pAna)).created_by === u.ana, `status ${reat.status}`);

    const visAntes = await pedido(pAna);
    const vis = [
        await chama(u.vis, 'PUT', `/api/pedidos/${pAna}`, { nf: 'HACK' }),
        await chama(u.vis, 'PATCH', `/api/pedidos/${pAna}/cancelar`, {}),
        await chama(u.vis, 'PUT', `/api/clientes/${cAna}`, { nome: 'HACK' }),
    ];
    confere('visualizador não escreve (403 nas três)', vis.every(r => r.status === 403), vis.map(r => r.status).join(','));
    confere('nada mudou depois do visualizador', JSON.stringify(await pedido(pAna)) === JSON.stringify(visAntes));

    confere('admin lê pedido e cliente de qualquer um',
        (await chama(u.adm, 'GET', `/api/pedidos/${pBeto}`)).status === 200 && (await chama(u.adm, 'GET', `/api/clientes/${cAna}`)).status === 200);
    const adm = await chama(u.adm, 'PUT', `/api/pedidos/${pBeto}`, { nf: 'OK', created_by: u.ana });
    confere('admin reatribui o pedido (200)', adm.status === 200 && (await pedido(pBeto)).created_by === u.ana, `status ${adm.status}`);

    await pool.end();
    console.log(falhas ? `\n${falhas} verificação(ões) falharam` : '\nsmoke do IDOR ok');
    process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
