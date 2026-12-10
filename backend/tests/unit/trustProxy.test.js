// Garante que o req.ip não pode ser forjado pelo cliente via X-Forwarded-For
const express = require('express');
const request = require('supertest');
const { getTrustProxyHops } = require('../../src/utils/trustProxy');

describe('getTrustProxyHops', () => {
    it('padrão é 1 salto', () => {
        expect(getTrustProxyHops({})).toBe(1);
        expect(getTrustProxyHops({ TRUST_PROXY_HOPS: '' })).toBe(1);
    });
    it('aceita inteiro >= 0 e rejeita o resto', () => {
        expect(getTrustProxyHops({ TRUST_PROXY_HOPS: '2' })).toBe(2);
        expect(getTrustProxyHops({ TRUST_PROXY_HOPS: '0' })).toBe(0);
        expect(getTrustProxyHops({ TRUST_PROXY_HOPS: 'true' })).toBe(1);
        expect(getTrustProxyHops({ TRUST_PROXY_HOPS: '-1' })).toBe(1);
    });
});

describe('req.ip com trust proxy de 1 salto', () => {
    const app = express();
    app.set('trust proxy', getTrustProxyHops({}));
    app.get('/ip', (req, res) => res.json({ ip: req.ip }));

    it('usa a entrada anexada pelo salto confiável, não a forjada pelo cliente', async () => {
        // Cloudflare anexa o IP real à direita; o cliente forjou 1.2.3.4 à esquerda
        const res = await request(app).get('/ip').set('X-Forwarded-For', '1.2.3.4, 203.0.113.9');
        expect(res.body.ip).toBe('203.0.113.9');
    });

    it('forjar valores diferentes não muda a chave do limitador', async () => {
        const a = await request(app).get('/ip').set('X-Forwarded-For', '9.9.9.9, 203.0.113.9');
        const b = await request(app).get('/ip').set('X-Forwarded-For', '8.8.8.8, 203.0.113.9');
        expect(a.body.ip).toBe(b.body.ip);
    });
});
