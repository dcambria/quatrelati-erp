// =====================================================
// Testes de Integração - escopo por dono nas rotas por id (IDOR)
// Rotas, middleware de escopo e validação de verdade; só o banco e o log de atividades são simulados.
// O pool responde pelo texto do SQL, então o teste não depende da ordem das consultas.
// =====================================================

const request = require('supertest');
const express = require('express');
const { generateTestToken } = require('../testHelper');

jest.mock('../../src/middleware/activityLog', () => ({
    activityLogMiddleware: () => (req, res, next) => next(),
    logActivity: jest.fn().mockResolvedValue(undefined),
}));

const pedidosRoutes = require('../../src/routes/pedidos');
const clientesRoutes = require('../../src/routes/clientes');

const DONO_DO_PEDIDO = 99;
const DONO_DO_CLIENTE = 99;

// Pool que responde pelo SQL. `usuario` é quem está logado; `donos` diz de quem é o pedido e o cliente.
function criarPool({ usuario, donoPedido = DONO_DO_PEDIDO, donoCliente = DONO_DO_CLIENTE, existe = true }) {
    const consultas = [];
    const responder = async (sql) => {
        const texto = String(sql);
        consultas.push(texto);
        if (/FROM usuarios WHERE id = \$1/.test(texto) && /pode_visualizar_todos/.test(texto)) {
            return { rows: [usuario], rowCount: 1 };
        }
        if (/SELECT created_by AS dono FROM pedidos/.test(texto)) {
            return existe ? { rows: [{ dono: donoPedido }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        if (/SELECT vendedor_id AS dono FROM clientes/.test(texto)) {
            return existe ? { rows: [{ dono: donoCliente }], rowCount: 1 } : { rows: [], rowCount: 0 };
        }
        return { rows: [], rowCount: 0 };
    };
    const client = { query: jest.fn(responder), release: jest.fn() };
    return { query: jest.fn(responder), connect: jest.fn().mockResolvedValue(client), consultas };
}

function criarApp(pool) {
    const app = express();
    app.use((req, res, next) => { req.db = pool; next(); });
    app.use(express.json());
    app.use('/api/pedidos', pedidosRoutes);
    app.use('/api/clientes', clientesRoutes);
    return app;
}

const token = (id, nivel) => `Bearer ${generateTestToken({ id, nivel })}`;

const VENDEDOR = { nivel: 'vendedor', pode_visualizar_todos: false };
const VENDEDOR_VE_TUDO = { nivel: 'vendedor', pode_visualizar_todos: true };
const VISUALIZADOR = { nivel: 'visualizador', pode_visualizar_todos: false };
const ADMIN = { nivel: 'admin', pode_visualizar_todos: false };

// Toda rota por id de pedidos e de clientes (o corpo vai só onde a rota exige)
const ROTAS_PEDIDO = [
    ['get', '/api/pedidos/50'],
    ['get', '/api/pedidos/50/pdf'],
    ['put', '/api/pedidos/50', { nf: '1' }],
    ['delete', '/api/pedidos/50'],
    ['patch', '/api/pedidos/50/cancelar', { motivo: 'x' }],
    ['patch', '/api/pedidos/50/reativar'],
    ['patch', '/api/pedidos/50/converter-orcamento'],
    ['patch', '/api/pedidos/50/entregar'],
    ['patch', '/api/pedidos/50/reverter-entrega'],
    ['patch', '/api/pedidos/50/liberar'],
    ['patch', '/api/pedidos/50/desfazer-liberacao'],
];
const ROTAS_CLIENTE = [
    ['get', '/api/clientes/60'],
    ['get', '/api/clientes/60/pedidos'],
    ['put', '/api/clientes/60', { nome: 'X' }],
    ['delete', '/api/clientes/60'],
];

const chamar = (app, [metodo, url, corpo], autorizacao) => {
    let r = request(app)[metodo](url).set('Authorization', autorizacao);
    if (corpo) r = r.send(corpo);
    return r;
};

describe('Escopo por dono nas rotas por id', () => {
    let erro;
    let log;
    beforeEach(() => {
        erro = jest.spyOn(console, 'error').mockImplementation(() => {});
        log = jest.spyOn(console, 'log').mockImplementation(() => {});
    });
    afterEach(() => { erro.mockRestore(); log.mockRestore(); });

    describe('vendedor sem pode_visualizar_todos', () => {
        it.each([...ROTAS_PEDIDO, ...ROTAS_CLIENTE])('%s %s de outro vendedor responde 404 e não chega ao handler', async (...rota) => {
            const pool = criarPool({ usuario: VENDEDOR });
            const r = await chamar(criarApp(pool), rota, token(5, 'vendedor'));
            expect(r.status).toBe(404);
            expect(r.body.error).toMatch(/não encontrado/);
            // só a leitura do usuário e a do dono: nenhuma consulta do handler, nenhum dado vazado
            expect(pool.query).toHaveBeenCalledTimes(2);
            expect(pool.connect).not.toHaveBeenCalled();
        });

        it.each([
            ['pedido', ['get', '/api/pedidos/50'], { donoPedido: 5 }],
            ['cliente', ['get', '/api/clientes/60'], { donoCliente: 5 }],
        ])('alcança o %s que é dele', async (_, rota, donos) => {
            const pool = criarPool({ usuario: VENDEDOR, ...donos });
            await chamar(criarApp(pool), rota, token(5, 'vendedor'));
            expect(pool.query.mock.calls.length).toBeGreaterThan(2);
        });

        it('id que não existe segue para o 404 do handler', async () => {
            const pool = criarPool({ usuario: VENDEDOR, existe: false });
            const r = await chamar(criarApp(pool), ['get', '/api/pedidos/50'], token(5, 'vendedor'));
            expect(r.status).toBe(404);
            expect(pool.query.mock.calls.length).toBeGreaterThan(2);
        });

        it('id que não é número cai na validação (400), sem consultar o dono', async () => {
            const pool = criarPool({ usuario: VENDEDOR });
            const r = await chamar(criarApp(pool), ['get', '/api/pedidos/abc'], token(5, 'vendedor'));
            expect(r.status).toBe(400);
            expect(pool.consultas.some((c) => /AS dono/.test(c))).toBe(false);
        });

        it('PUT que reatribui created_by do próprio pedido recebe 403', async () => {
            const pool = criarPool({ usuario: VENDEDOR, donoPedido: 5 });
            const r = await chamar(criarApp(pool), ['put', '/api/pedidos/50', { nf: '1', created_by: 7 }], token(5, 'vendedor'));
            expect(r.status).toBe(403);
            expect(r.body.error).toMatch(/reatribuir/);
        });

        it('PUT sem created_by do próprio pedido segue o fluxo normal', async () => {
            const pool = criarPool({ usuario: VENDEDOR, donoPedido: 5 });
            const r = await chamar(criarApp(pool), ['put', '/api/pedidos/50', { nf: '1' }], token(5, 'vendedor'));
            expect(r.status).not.toBe(403);
        });
    });

    describe('quem vê tudo', () => {
        it.each([
            ['admin', ADMIN, 'admin'],
            ['vendedor com pode_visualizar_todos', VENDEDOR_VE_TUDO, 'vendedor'],
        ])('%s alcança pedido e cliente de outro vendedor', async (_, usuario, nivel) => {
            const pool = criarPool({ usuario });
            const app = criarApp(pool);
            await chamar(app, ['get', '/api/pedidos/50'], token(5, nivel));
            await chamar(app, ['get', '/api/clientes/60'], token(5, nivel));
            // nenhuma consulta de dono: passou direto para o handler
            expect(pool.consultas.some((c) => /AS dono/.test(c))).toBe(false);
        });

        it('admin pode reatribuir created_by', async () => {
            const pool = criarPool({ usuario: ADMIN });
            const r = await chamar(criarApp(pool), ['put', '/api/pedidos/50', { nf: '1', created_by: 7 }], token(1, 'admin'));
            expect(r.status).not.toBe(403);
        });
    });

    describe('visualizador só lê', () => {
        it.each([
            ...ROTAS_PEDIDO.filter(([m]) => m !== 'get'),
            ...ROTAS_CLIENTE.filter(([m]) => m !== 'get'),
            ['post', '/api/pedidos', { cliente_id: 1 }],
            ['post', '/api/clientes', { nome: 'X' }],
        ])('%s %s recebe 403', async (...rota) => {
            const pool = criarPool({ usuario: VISUALIZADOR, donoPedido: 5, donoCliente: 5 });
            const r = await chamar(criarApp(pool), rota, token(5, 'visualizador'));
            expect(r.status).toBe(403);
            expect(pool.connect).not.toHaveBeenCalled();
        });

        it('lê o que a regra de dono permite', async () => {
            const pool = criarPool({ usuario: VISUALIZADOR, donoPedido: 5 });
            await chamar(criarApp(pool), ['get', '/api/pedidos/50'], token(5, 'visualizador'));
            expect(pool.query.mock.calls.length).toBeGreaterThan(2);
        });

        it('não lê o que é de outro', async () => {
            const pool = criarPool({ usuario: VISUALIZADOR });
            const r = await chamar(criarApp(pool), ['get', '/api/pedidos/50'], token(5, 'visualizador'));
            expect(r.status).toBe(404);
        });
    });

    describe('falhas', () => {
        it('usuário do token que não existe mais recebe 404', async () => {
            const pool = criarPool({ usuario: undefined });
            pool.query.mockImplementation(async () => ({ rows: [], rowCount: 0 }));
            const r = await chamar(criarApp(pool), ['get', '/api/pedidos/50'], token(5, 'vendedor'));
            expect(r.status).toBe(404);
            expect(r.body.error).toBe('Usuário não encontrado');
        });

        it('erro do banco na verificação vira 500 e nada passa', async () => {
            const pool = criarPool({ usuario: VENDEDOR });
            pool.query.mockRejectedValue(new Error('db'));
            const r = await chamar(criarApp(pool), ['get', '/api/pedidos/50'], token(5, 'vendedor'));
            expect(r.status).toBe(500);
        });

        it('escrita do visualizador com erro de banco na verificação vira 500', async () => {
            const pool = criarPool({ usuario: VISUALIZADOR });
            pool.query.mockRejectedValue(new Error('db'));
            const r = await chamar(criarApp(pool), ['post', '/api/pedidos', { cliente_id: 1 }], token(5, 'visualizador'));
            expect(r.status).toBe(500);
        });

        it('escrita de usuário inexistente recebe 404', async () => {
            const pool = criarPool({ usuario: undefined });
            pool.query.mockImplementation(async () => ({ rows: [], rowCount: 0 }));
            const r = await chamar(criarApp(pool), ['post', '/api/pedidos', { cliente_id: 1 }], token(5, 'vendedor'));
            expect(r.status).toBe(404);
        });
    });
});
