// =====================================================
// Mini app de chat da equipe (bit-intercom) no menu lateral
// API e painel do intercom simulados; rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const ORIGEM = 'https://intercom.test';
const PAINEL = `${ORIGEM}/painel?modo=compacto`;

async function simular(page, { mini = true } = {}) {
  const usuario = { id: 7, nome: 'Wilson Teste', email: 'wilson@example.com', nivel: 'vendedor', is_vendedor: true, pode_visualizar_todos: true };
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
    if (caminho === '/intercom/mini') return json(mini ? { ativo: true, url: PAINEL, origem: ORIGEM } : { ativo: false, url: null, origem: null });
    if (caminho === '/pedidos') return json({ pedidos: [], totais: {}, pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    if (caminho === '/usuarios') return json({ usuarios: [usuario] });
    return json({});
  });
  // O "painel do intercom": mostra o tema recebido e avisa 3 não lidas à página-mãe
  await page.route(`${ORIGEM}/**`, (route) => route.fulfill({
    status: 200,
    contentType: 'text/html',
    body: `<body style="font-family:sans-serif;margin:0;padding:12px"><b id="t"></b><p>Painel compacto simulado</p>
      <script>
        document.getElementById('t').textContent = 'tema=' + new URL(location.href).searchParams.get('tema');
        parent.postMessage({ tipo: 'bit-intercom:nao-lidas', total: 3 }, '*');
      </script></body>`,
  }));
}

const secao = (page) => page.locator('aside').getByRole('region', { name: 'Chat da equipe' });

test.describe('Mini app de chat da equipe', () => {
  test('desligado: nada aparece na lateral', async ({ page }) => {
    await simular(page, { mini: false });
    await page.goto('/pedidos');
    await expect(page.locator('aside').getByText('Wilson Teste')).toBeVisible();
    await expect(secao(page)).toHaveCount(0);
  });

  test('ligado: o painel aparece no menu, com o tema e o contador de não lidas', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(secao(page)).toBeVisible();
    const iframe = secao(page).locator('iframe');
    await expect(iframe).toHaveAttribute('src', /tema=claro/);
    await expect(iframe).toHaveAttribute('src', /modo=compacto/);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await expect(page.frameLocator('aside iframe').getByText('tema=claro')).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA });
  });

  test('mensagem de outra origem é ignorada', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await page.evaluate(() => window.postMessage({ tipo: 'bit-intercom:nao-lidas', total: 99 }, '*'));
    await page.waitForTimeout(300);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
  });

  test('trocar o tema do ERP troca o tema do painel', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await page.locator('aside').getByRole('button', { name: /Menu do usuário/ }).click();
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect(secao(page).locator('iframe')).toHaveAttribute('src', /tema=escuro/);
  });

  test('recolher esconde o painel mas o contador continua', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(secao(page).locator('iframe')).toBeVisible();
    await secao(page).getByRole('button', { name: /Equipe/ }).click();
    await expect(secao(page).locator('iframe')).toBeHidden();
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await page.reload();
    await expect(secao(page).locator('iframe')).toBeHidden();
  });
});
