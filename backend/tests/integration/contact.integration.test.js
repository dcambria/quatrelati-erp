// =====================================================
// Testes de Integração - POST /api/contact (rota pública)
// =====================================================

const request = require('supertest');
const express = require('express');

jest.mock('../../src/services/emailService', () => ({
    sendContactEmail: jest.fn().mockResolvedValue({ messageId: 'x' }),
    escaparHtml: jest.requireActual('../../src/services/emailService').escaparHtml
}));

const { sendContactEmail, escaparHtml } = require('../../src/services/emailService');

const valido = {
    nome: 'Maria Silva', empresa: 'Mercado Silva', email: 'maria@exemplo.com.br',
    telefone: '11 99999-0000', mensagem: 'Gostaria de um orçamento.'
};

// Cada teste carrega a rota num módulo novo para zerar o limitador por IP
function criarApp() {
    let router;
    jest.isolateModules(() => { router = require('../../src/routes/contact'); });
    const app = express();
    app.use(express.json());
    app.use('/api/contact', router);
    return app;
}

describe('POST /api/contact', () => {
    beforeEach(() => sendContactEmail.mockClear());

    it('envia o e-mail com dados válidos, sem exigir login', async () => {
        const res = await request(criarApp()).post('/api/contact').send(valido);
        expect(res.status).toBe(200);
        expect(sendContactEmail).toHaveBeenCalledTimes(1);
    });

    it('recusa corpo vazio e campo que não é texto', async () => {
        const app = criarApp();
        expect((await request(app).post('/api/contact').send({})).status).toBe(400);
        expect((await request(app).post('/api/contact').send({ ...valido, nome: { $ne: 1 } })).status).toBe(400);
        expect(sendContactEmail).not.toHaveBeenCalled();
    });

    it('recusa campo acima do limite de tamanho', async () => {
        const res = await request(criarApp()).post('/api/contact').send({ ...valido, mensagem: 'a'.repeat(3001) });
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/mensagem/);
        expect(sendContactEmail).not.toHaveBeenCalled();
    });

    it('recusa e-mail inválido', async () => {
        const res = await request(criarApp()).post('/api/contact').send({ ...valido, email: 'sem-arroba' });
        expect(res.status).toBe(400);
    });

    it('troca quebra de linha por espaço nos campos de uma linha e preserva na mensagem', async () => {
        await request(criarApp()).post('/api/contact').send({
            ...valido, nome: 'Maria\r\nBcc: alguem@x.com', mensagem: 'linha 1\nlinha 2'
        });
        const enviado = sendContactEmail.mock.calls[0][0];
        expect(enviado.nome).toBe('Maria  Bcc: alguem@x.com');
        expect(enviado.nome).not.toMatch(/[\r\n]/);
        expect(enviado.mensagem).toBe('linha 1\nlinha 2');
    });

    it('limita a 5 solicitações por IP e responde 429 na sexta', async () => {
        const app = criarApp();
        for (let i = 0; i < 5; i++) {
            expect((await request(app).post('/api/contact').send(valido)).status).toBe(200);
        }
        const res = await request(app).post('/api/contact').send(valido);
        expect(res.status).toBe(429);
        expect(sendContactEmail).toHaveBeenCalledTimes(5);
    });
});

describe('escaparHtml', () => {
    it('neutraliza marcação vinda do formulário', () => {
        expect(escaparHtml('<script>alert("x")</script> & \'a\'')).toBe(
            '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;a&#39;');
    });
});
