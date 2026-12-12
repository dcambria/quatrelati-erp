// =====================================================
// Utilitário de CSV no navegador
// Mesmas regras do backend (src/utils/csv.js): aspas,
// quebras de linha e neutralização de fórmula (=, +, -, @)
// =====================================================

export function celulaCsv(valor) {
  if (valor === null || valor === undefined) return '';
  let texto = valor instanceof Date
    ? valor.toISOString()
    : typeof valor === 'object'
      ? JSON.stringify(valor)
      : String(valor);

  if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;

  return /[",;\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

// Monta o texto do CSV (com BOM para o Excel abrir acentos)
export function gerarCsv(colunas, linhas) {
  const cabecalho = colunas.map((c) => celulaCsv(c.titulo)).join(',');
  const corpo = linhas.map((l) => colunas.map((c) => celulaCsv(c.valor(l))).join(','));
  return '﻿' + [cabecalho, ...corpo].join('\r\n') + '\r\n';
}

// Dispara o download do CSV no navegador
export function baixarCsv(nomeBase, colunas, linhas) {
  const blob = new Blob([gerarCsv(colunas, linhas)], { type: 'text/csv;charset=utf-8' });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${nomeBase}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => window.URL.revokeObjectURL(url), 1000);
}
