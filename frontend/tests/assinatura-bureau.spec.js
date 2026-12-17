// =====================================================
// Rodapé: assinatura do Bureau (logo inline de 34px) com a versão do software.
// API simulada; rode com o app no ar (BASE_URL, padrão porta 3000).
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');
const { version } = require('../package.json');

async function simular(page) {
  const usuario = { id: 7, nome: 'Daniel Cambria', email: 'daniel@example.com', nivel: 'superadmin', is_vendedor: false, pode_visualizar_todos: true };
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuario.id}`);
  await page.route('**/api/**', async (route) => {
    const caminho = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const json = (corpo) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
    if (caminho.startsWith('/auth/cabecalho/') && /\.(js|css)$/.test(caminho)) {
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      const r = respostaDoComponente(caminho.endsWith('.js') ? 'js' : 'css');
      return route.fulfill({ status: 200, contentType: caminho.endsWith('.js') ? 'application/javascript' : 'text/css', body: r.corpo });
    }
    if (caminho === '/auth/cabecalho/apps') return json({ disponivel: true, apps: [] });
    if (caminho === '/auth/me') return json({ user: usuario });
    if (caminho === '/pedidos') return json({ pedidos: [], totais: {}, pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    return json({});
  });
}

test.describe('Assinatura do Bureau no rodapé', () => {
  test('mostra Desenvolvido por, a logo de 34px e a versão do package.json', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    const link = page.locator('a.bit-assinatura');
    await expect(link).toHaveAttribute('href', 'https://bureau-it.com/');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link.getByText('Desenvolvido por')).toBeVisible();
    await expect(link.locator('.bit-assinatura__versao')).toHaveText(`v${version}`);
    const caixa = await link.locator('svg.bit-logo').boundingBox();
    expect(Math.round(caixa.width)).toBe(34);
    expect(Math.round(caixa.height)).toBe(34);
    if (process.env.CAPTURA) await link.screenshot({ path: process.env.CAPTURA });
  });

  test('hover dispara a sequência CLI-CK: o _ pisca e depois a seta clica', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    const link = page.locator('a.bit-assinatura');
    await link.hover();
    await expect(link.locator('.bit-logo__underscore')).toHaveClass(/is-blink/);
    await expect(link.locator('.bit-logo__seta')).toHaveClass(/is-click/, { timeout: 2000 });
  });
});
