// =====================================================
// Utilitário de CSV
// Escapa aspas, vírgulas e quebras de linha e neutraliza
// injeção de fórmula (=, +, -, @) ao abrir no Excel/Sheets
// =====================================================

/**
 * Converte um valor em célula CSV segura
 */
function celulaCsv(valor) {
    if (valor === null || valor === undefined) return '';
    let texto = valor instanceof Date
        ? valor.toISOString()
        : typeof valor === 'object'
            ? JSON.stringify(valor)
            : String(valor);

    // Neutraliza fórmulas: prefixa com apóstrofo
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;

    return /[",;\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * Monta o CSV (com BOM, para o Excel abrir acentos em UTF-8)
 * @param {Array<{chave: string, titulo: string}>} colunas
 * @param {Array<Object>} linhas
 */
function gerarCsv(colunas, linhas) {
    const cabecalho = colunas.map((c) => celulaCsv(c.titulo)).join(',');
    const corpo = linhas.map((l) => colunas.map((c) => celulaCsv(l[c.chave])).join(','));
    return '﻿' + [cabecalho, ...corpo].join('\r\n') + '\r\n';
}

module.exports = { celulaCsv, gerarCsv };
