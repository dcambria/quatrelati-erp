/**
 * ===========================================
 * Quatrelati - Email Service
 * Envio de emails via AWS SES
 * v2.4.0 - sendReplyEmail com suporte a anexos (nodemailer SES transport)
 * ===========================================
 */

const nodemailer = require('nodemailer');
const { SESClient, SendEmailCommand, SendRawEmailCommand } = require('@aws-sdk/client-ses');

// Configurar cliente SES (usa IAM role automaticamente em EC2/Docker)
const sesClient = new SESClient({
    region: process.env.AWS_REGION || 'us-east-1',
});

// Email remetente (deve estar verificado no SES)
const FROM_EMAIL = process.env.SES_FROM_EMAIL || 'daniel.cambria@bureau-it.com';
const FROM_NAME = 'Quatrelati';

// Dominios de teste que nao devem receber emails reais
const TEST_DOMAINS = ['teste.local', 'test.local', 'exemplo.local', 'example.local'];

/**
 * Verifica se o email eh de teste e deve ser pulado
 */
function isTestEmail(email) {
    if (!email) return false;
    const domain = email.split('@')[1]?.toLowerCase();
    return TEST_DOMAINS.some(testDomain => domain?.endsWith(testDomain));
}

/**
 * Envia email de contato do site institucional via AWS SES
 */
// Escapa HTML: os campos vêm de formulário público e entram no corpo do e-mail
function escaparHtml(valor) {
    return String(valor)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

async function sendContactEmail(dados) {
    const { nome, empresa, email, telefone, mensagem } = dados;
    const h = {
        nome: escaparHtml(nome), empresa: escaparHtml(empresa), email: escaparHtml(email),
        telefone: escaparHtml(telefone), mensagem: escaparHtml(mensagem)
    };
    const CONTATO_TO = process.env.CONTATO_EMAIL || 'daniel.cambria@gmail.com';

    const htmlBody = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#f0f4f8;">
  <table role="presentation" style="width:100%;background:#f0f4f8;">
    <tr><td align="center" style="padding:40px 20px;">
      <table role="presentation" style="width:100%;max-width:520px;">
        <tr>
          <td style="padding:32px 40px;text-align:center;background:linear-gradient(135deg,#314c97 0%,#0d2436 100%);border-radius:16px 16px 0 0;">
            <img src="https://s3.amazonaws.com/bureau-it.com/quatrelati/logo-email.png" alt="Quatrelati" style="max-width:180px;height:auto;">
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:40px;">
            <h2 style="margin:0 0 24px;color:#0d2436;font-size:20px;">Novo contato pelo site</h2>
            <table style="width:100%;border-collapse:collapse;">
              <tr><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#6B7280;font-size:13px;width:120px;">Nome</td><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#1F2937;font-size:14px;font-weight:600;">${h.nome}</td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#6B7280;font-size:13px;">Empresa</td><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#1F2937;font-size:14px;">${h.empresa}</td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#6B7280;font-size:13px;">E-mail</td><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#314c97;font-size:14px;"><a href="mailto:${h.email}" style="color:#314c97;">${h.email}</a></td></tr>
              <tr><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#6B7280;font-size:13px;">Telefone</td><td style="padding:10px 0;border-bottom:1px solid #f3f3f3;color:#1F2937;font-size:14px;">${h.telefone}</td></tr>
              <tr><td style="padding:10px 0;color:#6B7280;font-size:13px;vertical-align:top;">Mensagem</td><td style="padding:10px 0;color:#1F2937;font-size:14px;line-height:1.6;">${h.mensagem.replace(/\n/g, '<br>')}</td></tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 40px;text-align:center;background:#F9FAFB;border-radius:0 0 16px 16px;border-top:1px solid #E5E7EB;">
            <p style="margin:0;color:#9CA3AF;font-size:12px;">Quatrelati Alimentos — Site Institucional</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const textBody = `Novo contato pelo site — Quatrelati\n\nNome: ${nome}\nEmpresa: ${empresa}\nE-mail: ${email}\nTelefone: ${telefone}\n\nMensagem:\n${mensagem}`;

    const params = {
        Source: `Quatrelati Site <${FROM_EMAIL}>`,
        Destination: { ToAddresses: [CONTATO_TO] },
        ReplyToAddresses: [email],
        Message: {
            Subject: { Data: `Orçamento: ${nome} — ${empresa}`, Charset: 'UTF-8' },
            Body: {
                Html: { Data: htmlBody, Charset: 'UTF-8' },
                Text: { Data: textBody, Charset: 'UTF-8' },
            },
        },
    };

    try {
        const command = new SendEmailCommand(params);
        const response = await sesClient.send(command);
        console.log(`[EMAIL] Contato site enviado via SES. MessageId: ${response.MessageId}`);
        return { messageId: response.MessageId };
    } catch (error) {
        console.error('[EMAIL] Erro ao enviar contato via SES:', error.message);
        throw error;
    }
}

/**
 * Envia email de resposta para um contato do site
 * @param {string} to - Email do destinatário (contato)
 * @param {string} toName - Nome do contato
 * @param {string} assunto - Assunto do email
 * @param {string} corpo - Corpo em texto simples
 * @param {string} remetenteNome - Nome do atendente que enviou
 * @param {Array} attachments - Arquivos anexados (objetos multer: { originalname, buffer, mimetype })
 */
async function sendReplyEmail(to, toName, assunto, corpo, remetenteNome, attachments = []) {
    if (isTestEmail(to)) {
        console.log(`[EMAIL] Pulando reply para email de teste: ${to}`);
        return { skipped: true, reason: 'test_email' };
    }

    const firstName = toName.split(' ')[0];

    const htmlBody = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;background:#f0f4f8;">
  <table role="presentation" style="width:100%;background:#f0f4f8;">
    <tr><td align="center" style="padding:40px 20px;">
      <table role="presentation" style="width:100%;max-width:520px;">
        <tr>
          <td style="padding:32px 40px;text-align:center;background:linear-gradient(135deg,#314c97 0%,#0d2436 100%);border-radius:16px 16px 0 0;">
            <img src="https://s3.amazonaws.com/bureau-it.com/quatrelati/logo-email.png" alt="Quatrelati" style="max-width:180px;height:auto;">
          </td>
        </tr>
        <tr>
          <td style="background:#fff;padding:40px;">
            <p style="margin:0 0 8px;color:#6B7280;font-size:13px;">Olá, ${firstName}!</p>
            <p style="margin:0 0 32px;color:#1F2937;font-size:15px;line-height:1.7;white-space:pre-wrap;">${corpo.replace(/\n/g, '<br>')}</p>
            <hr style="margin:32px 0;border:none;border-top:1px solid #E5E7EB;">
            <p style="margin:0;color:#9CA3AF;font-size:12px;">
              Atenciosamente,<br>
              <strong>${remetenteNome}</strong><br>
              Laticinio Quatrelati
            </p>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 40px;text-align:center;background:#F9FAFB;border-radius:0 0 16px 16px;border-top:1px solid #E5E7EB;">
            <p style="margin:0;color:#9CA3AF;font-size:12px;">Quatrelati Alimentos — Fabricando Manteiga para Industria e Food Service</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

    const textBody = `Olá, ${firstName}!\n\n${corpo}\n\n--\n${remetenteNome}\nLaticinio Quatrelati`;

    try {
        if (attachments.length > 0) {
            // Com anexos: nodemailer gera MIME raw → SendRawEmailCommand via @aws-sdk/client-ses
            const streamTransport = nodemailer.createTransport({
                streamTransport: true,
                newline: 'windows',
                buffer: true,
            });

            const info = await streamTransport.sendMail({
                from: `"${FROM_NAME}" <${FROM_EMAIL}>`,
                to,
                subject: assunto,
                html: htmlBody,
                text: textBody,
                attachments: attachments.map(f => ({
                    filename: f.originalname,
                    content: f.buffer,
                    contentType: f.mimetype,
                })),
            });

            const command = new SendRawEmailCommand({
                RawMessage: { Data: info.message },
            });
            const response = await sesClient.send(command);

            console.log(`[EMAIL] Reply com ${attachments.length} anexo(s) enviado para: ${to} — MessageId: ${response.MessageId}`);
            return { messageId: response.MessageId };
        }

        // Sem anexos: usar SendEmailCommand (mais simples)
        const params = {
            Source: `${FROM_NAME} <${FROM_EMAIL}>`,
            Destination: { ToAddresses: [to] },
            Message: {
                Subject: { Data: assunto, Charset: 'UTF-8' },
                Body: {
                    Html: { Data: htmlBody, Charset: 'UTF-8' },
                    Text: { Data: textBody, Charset: 'UTF-8' },
                },
            },
        };

        const command = new SendEmailCommand(params);
        const response = await sesClient.send(command);
        console.log(`[EMAIL] Reply enviado para: ${to} — MessageId: ${response.MessageId}`);
        return { messageId: response.MessageId };
    } catch (error) {
        console.error('[EMAIL] Erro ao enviar reply via SES:', error.message);
        throw error;
    }
}

module.exports = {
    escaparHtml,
    sendContactEmail,
    sendReplyEmail,
};
