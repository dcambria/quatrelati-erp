// Serviço do bit-auth: configuração, armazenamento do fluxo e anti-replay
const {
    VARIAVEIS,
    lerConfiguracao,
    criarArmazenamento,
    criarRegistroDeJti,
    criarBitAuth,
} = require('../../src/services/bitAuth');

const ENV = {
    BIT_AUTH_ISSUER: 'https://auth.exemplo.test',
    BIT_AUTH_CLIENT_ID: 'quatrelati-erp',
    BIT_AUTH_CLIENT_SECRET: 'segredo-de-teste',
    BIT_AUTH_REDIRECT_URI: 'https://erp.exemplo.test/api/auth/callback',
    BIT_AUTH_POST_LOGOUT_URI: 'https://erp.exemplo.test/',
};

describe('lerConfiguracao', () => {
    it('lê as cinco variáveis', () => {
        const cfg = lerConfiguracao(ENV);
        expect(cfg.issuer).toBe(ENV.BIT_AUTH_ISSUER);
        expect(cfg.clientId).toBe('quatrelati-erp');
        expect(cfg.redirectUri).toBe(ENV.BIT_AUTH_REDIRECT_URI);
    });

    it.each(VARIAVEIS)('lança quando %s falta, sem valor padrão (C0)', (nome) => {
        const env = { ...ENV };
        delete env[nome];
        expect(() => lerConfiguracao(env)).toThrow(nome);
    });
});

describe('armazenamento do fluxo', () => {
    it('guardar grava com TTL e limpa os expirados', async () => {
        const pool = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        await criarArmazenamento(pool).guardar('k', 'v', 600);
        expect(pool.query.mock.calls[0][1]).toEqual(['k', 'v', '600']);
        expect(pool.query.mock.calls[1][0]).toMatch(/DELETE FROM bit_auth_fluxo WHERE expira_em < NOW\(\)/);
    });

    it('consumir devolve o valor e o apaga na mesma instrução (uso único)', async () => {
        const pool = { query: jest.fn().mockResolvedValue({ rows: [{ valor: 'v' }] }) };
        expect(await criarArmazenamento(pool).consumir('k')).toBe('v');
        expect(pool.query.mock.calls[0][0]).toMatch(/DELETE FROM bit_auth_fluxo.*RETURNING valor/s);
    });

    it('consumir devolve null para chave desconhecida ou expirada', async () => {
        const pool = { query: jest.fn().mockResolvedValue({ rows: [] }) };
        expect(await criarArmazenamento(pool).consumir('k')).toBeNull();
    });
});

describe('registroDeJti (anti-replay)', () => {
    it('false na primeira vez', async () => {
        const pool = { query: jest.fn()
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [{ jti: 'a' }] }) };
        expect(await criarRegistroDeJti(pool)('a', 2000000000)).toBe(false);
    });

    it('true quando o jti já foi visto', async () => {
        const pool = { query: jest.fn()
            .mockResolvedValueOnce({ rows: [] })
            .mockResolvedValueOnce({ rows: [] }) };
        expect(await criarRegistroDeJti(pool)('a', 2000000000)).toBe(true);
    });
});

describe('criarBitAuth', () => {
    it('monta o ClienteBitAuth do SDK real com a configuração do ambiente', async () => {
        const pool = { query: jest.fn() };
        const cliente = await criarBitAuth(pool, ENV);
        expect(typeof cliente.iniciarLogin).toBe('function');
        expect(typeof cliente.concluirLogin).toBe('function');
        expect(typeof cliente.validarAvisoDeLogout).toBe('function');
    });

    it('recusa issuer em http fora de loopback', async () => {
        await expect(criarBitAuth({ query: jest.fn() }, { ...ENV, BIT_AUTH_ISSUER: 'http://auth.exemplo.test' }))
            .rejects.toThrow();
    });
});
