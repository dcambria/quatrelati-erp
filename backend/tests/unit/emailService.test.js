// =====================================================
// Testes unitários - emailService (AWS SES)
// O SES é simulado; o nodemailer gera o MIME de verdade para o caso com anexos.
// =====================================================

const mockSend = jest.fn();

jest.mock('@aws-sdk/client-ses', () => ({
    SESClient: jest.fn(() => ({ send: (...args) => mockSend(...args) })),
    SendEmailCommand: jest.fn((params) => ({ tipo: 'simples', params })),
    SendRawEmailCommand: jest.fn((params) => ({ tipo: 'raw', params })),
}));

const { escaparHtml, sendContactEmail, sendReplyEmail } = require('../../src/services/emailService');

const contato = {
    nome: 'Maria <b>Silva</b>', empresa: 'Mercado "Silva"', email: 'maria@exemplo.com.br',
    telefone: '11 99999-0000', mensagem: 'Linha 1\nLinha 2 & mais',
};

describe('emailService', () => {
    let log;
    let erro;
    beforeEach(() => {
        mockSend.mockReset();
        log = jest.spyOn(console, 'log').mockImplementation(() => {});
        erro = jest.spyOn(console, 'error').mockImplementation(() => {});
    });
    afterEach(() => { log.mockRestore(); erro.mockRestore(); });

    describe('escaparHtml', () => {
        it('escapa os cinco caracteres de HTML', () => {
            expect(escaparHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
        });
        it('converte valores que não são texto', () => {
            expect(escaparHtml(42)).toBe('42');
        });
    });

    describe('sendContactEmail', () => {
        it('envia o contato do site com os campos escapados e responde o messageId', async () => {
            mockSend.mockResolvedValueOnce({ MessageId: 'abc' });
            const r = await sendContactEmail(contato);
            expect(r).toEqual({ messageId: 'abc' });
            const { params } = mockSend.mock.calls[0][0];
            expect(params.ReplyToAddresses).toEqual(['maria@exemplo.com.br']);
            expect(params.Message.Body.Html.Data).toContain('Maria &lt;b&gt;Silva&lt;/b&gt;');
            expect(params.Message.Body.Html.Data).not.toContain('<b>Silva</b>');
            expect(params.Message.Body.Html.Data).toContain('Linha 1<br>Linha 2 &amp; mais');
            expect(params.Message.Body.Text.Data).toContain('Linha 2 & mais');
        });

        it('propaga o erro do SES depois de registrá-lo', async () => {
            mockSend.mockRejectedValueOnce(new Error('SES fora'));
            await expect(sendContactEmail(contato)).rejects.toThrow('SES fora');
            expect(erro).toHaveBeenCalledWith(expect.stringContaining('contato via SES'), 'SES fora');
        });
    });

    describe('sendReplyEmail', () => {
        it('pula destinatário de domínio de teste sem chamar o SES', async () => {
            const r = await sendReplyEmail('x@teste.local', 'Fulano', 'Assunto', 'Corpo', 'Atendente');
            expect(r).toEqual({ skipped: true, reason: 'test_email' });
            expect(mockSend).not.toHaveBeenCalled();
        });

        it('envia resposta simples, tratando o primeiro nome', async () => {
            mockSend.mockResolvedValueOnce({ MessageId: 'simples-1' });
            const r = await sendReplyEmail('cliente@exemplo.com.br', 'Maria Silva', 'Re: orçamento', 'Olá\nobrigado', 'Wilson');
            expect(r).toEqual({ messageId: 'simples-1' });
            const cmd = mockSend.mock.calls[0][0];
            expect(cmd.tipo).toBe('simples');
            expect(cmd.params.Destination.ToAddresses).toEqual(['cliente@exemplo.com.br']);
            expect(cmd.params.Message.Subject.Data).toBe('Re: orçamento');
            expect(cmd.params.Message.Body.Html.Data).toContain('Olá, Maria!');
            expect(cmd.params.Message.Body.Html.Data).toContain('Olá<br>obrigado');
            expect(cmd.params.Message.Body.Text.Data).toContain('Wilson');
        });

        it('com anexos monta o MIME e envia pelo SendRawEmail', async () => {
            mockSend.mockResolvedValueOnce({ MessageId: 'raw-1' });
            const r = await sendReplyEmail('cliente@exemplo.com.br', 'Maria', 'Ficha', 'Segue', 'Wilson', [
                { originalname: 'ficha.pdf', buffer: Buffer.from('conteudo'), mimetype: 'application/pdf' },
            ]);
            expect(r).toEqual({ messageId: 'raw-1' });
            const cmd = mockSend.mock.calls[0][0];
            expect(cmd.tipo).toBe('raw');
            const mime = Buffer.from(cmd.params.RawMessage.Data).toString();
            expect(mime).toContain('ficha.pdf');
            expect(mime).toContain('Subject: Ficha');
        });

        it('propaga o erro do SES depois de registrá-lo', async () => {
            mockSend.mockRejectedValueOnce(new Error('limite de envio'));
            await expect(sendReplyEmail('cliente@exemplo.com.br', 'Maria', 'A', 'B', 'W')).rejects.toThrow('limite de envio');
            expect(erro).toHaveBeenCalledWith(expect.stringContaining('reply via SES'), 'limite de envio');
        });
    });
});
