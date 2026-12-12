// =====================================================
// Testes unitários - utilitário de CSV
// =====================================================

const { celulaCsv, gerarCsv } = require('../../src/utils/csv');

describe('celulaCsv', () => {
    it('devolve vazio para null e undefined', () => {
        expect(celulaCsv(null)).toBe('');
        expect(celulaCsv(undefined)).toBe('');
    });

    it('envolve em aspas texto com vírgula, aspas ou quebra de linha', () => {
        expect(celulaCsv('a,b')).toBe('"a,b"');
        expect(celulaCsv('diz "oi"')).toBe('"diz ""oi"""');
        expect(celulaCsv('a\nb')).toBe('"a\nb"');
    });

    it('neutraliza injeção de fórmula', () => {
        expect(celulaCsv('=1+1')).toBe("'=1+1");
        expect(celulaCsv('@SOMA(A1)')).toBe("'@SOMA(A1)");
        expect(celulaCsv('-2')).toBe("'-2");
    });

    it('serializa objeto JSON e data ISO', () => {
        expect(celulaCsv({ a: 1 })).toBe('"{""a"":1}"');
        expect(celulaCsv(new Date('2026-12-12T12:00:00Z'))).toBe('2026-12-12T12:00:00.000Z');
    });
});

describe('gerarCsv', () => {
    it('gera BOM, cabeçalho e linhas separadas por CRLF', () => {
        const csv = gerarCsv([{ chave: 'a', titulo: 'A' }, { chave: 'b', titulo: 'B' }], [{ a: 1, b: 'x' }]);
        expect(csv).toBe('﻿A,B\r\n1,x\r\n');
    });
});
