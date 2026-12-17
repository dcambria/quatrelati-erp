// =====================================================
// Testes unitários - middleware de API Key (site -> ERP)
// A chave é lida na carga do módulo, então cada cenário carrega um módulo novo.
// =====================================================

function carregar(chave) {
    const anterior = process.env.SITE_API_KEY;
    if (chave === undefined) delete process.env.SITE_API_KEY;
    else process.env.SITE_API_KEY = chave;
    let modulo;
    jest.isolateModules(() => { modulo = require('../../src/middleware/apiKey'); });
    if (anterior === undefined) delete process.env.SITE_API_KEY;
    else process.env.SITE_API_KEY = anterior;
    return modulo.apiKeyMiddleware;
}

function resposta() {
    const res = {};
    res.status = jest.fn().mockReturnValue(res);
    res.json = jest.fn().mockReturnValue(res);
    return res;
}

describe('apiKeyMiddleware', () => {
    let erro;
    beforeEach(() => { erro = jest.spyOn(console, 'error').mockImplementation(() => {}); });
    afterEach(() => erro.mockRestore());

    it('sem SITE_API_KEY configurada deixa passar e registra o erro na carga', () => {
        const mw = carregar(undefined);
        const next = jest.fn();
        mw({ headers: {} }, resposta(), next);
        expect(next).toHaveBeenCalledTimes(1);
        expect(erro).toHaveBeenCalledWith(expect.stringContaining('SITE_API_KEY não definida'));
    });

    it('recusa com 401 quando o header X-Api-Key falta', () => {
        const mw = carregar('chave-correta');
        const res = resposta();
        const next = jest.fn();
        mw({ headers: {} }, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: 'API Key ausente' });
        expect(next).not.toHaveBeenCalled();
    });

    it('recusa com 401 chave de tamanho diferente', () => {
        const mw = carregar('chave-correta');
        const res = resposta();
        const next = jest.fn();
        mw({ headers: { 'x-api-key': 'curta' } }, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: 'API Key inválida' });
        expect(next).not.toHaveBeenCalled();
    });

    it('recusa com 401 chave errada do mesmo tamanho', () => {
        const mw = carregar('chave-correta');
        const res = resposta();
        const next = jest.fn();
        mw({ headers: { 'x-api-key': 'chave-incorrt' } }, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: 'API Key inválida' });
        expect(next).not.toHaveBeenCalled();
    });

    it('recusa com 401 quando o header não vira Buffer (cai no catch)', () => {
        const mw = carregar('chave-correta');
        const res = resposta();
        const next = jest.fn();
        mw({ headers: { 'x-api-key': { nao: 'string' } } }, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(res.json).toHaveBeenCalledWith({ error: 'API Key inválida' });
        expect(next).not.toHaveBeenCalled();
    });

    it('deixa passar com a chave correta', () => {
        const mw = carregar('chave-correta');
        const res = resposta();
        const next = jest.fn();
        mw({ headers: { 'x-api-key': 'chave-correta' } }, res, next);
        expect(next).toHaveBeenCalledTimes(1);
        expect(res.status).not.toHaveBeenCalled();
    });
});
