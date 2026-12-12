// =====================================================
// Testes unitários - /api/health no formato padrão dos bit apps
// =====================================================

const request = require('supertest');
const express = require('express');
const { version } = require('../../package.json');

describe('GET /api/health', () => {
    it('devolve status, service e versao do package.json', async () => {
        const fonte = require('fs').readFileSync(require.resolve('../../src/server.js'), 'utf8');
        const bloco = fonte.match(/app\.get\('\/api\/health'[\s\S]*?\n\}\);/)[0];
        const app = express();
        // Executa só o handler de health, sem subir o servidor inteiro
        new Function('app', 'VERSAO', bloco)(app, version);
        const res = await request(app).get('/api/health');
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ status: 'ok', service: 'quatrelati-erp', versao: version });
    });
});
