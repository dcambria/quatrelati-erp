// =====================================================
// Menu do usuário na lateral: perfil, tema e Sair saíram do rodapé e moram nele
// API simulada; rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

async function simular(page) {
  const usuario = { id: 7, nome: 'Daniel Cambria', email: 'daniel@example.com', nivel: 'superadmin', is_vendedor: false, pode_visualizar_todos: true };
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuario.id}`);
  const chamadas = [];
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
    if (caminho.includes('sair') || caminho.includes('logout')) chamadas.push(caminho);
    if (caminho === '/pedidos') return json({ pedidos: [], totais: {}, pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    if (caminho === '/usuarios') return json({ usuarios: [usuario] });
    return json({});
  });
  return chamadas;
}

test.describe('Menu do usuário', () => {
  test.beforeEach(async ({ page }) => { await simular(page); await page.goto('/pedidos'); });

  test('o rodapé não tem mais Modo Escuro nem Sair soltos', async ({ page }) => {
    const aside = page.locator('aside');
    await expect(aside.getByText('Daniel Cambria')).toBeVisible();
    await expect(aside.getByRole('button', { name: /Modo Escuro/ })).toHaveCount(0);
    await expect(aside.getByRole('button', { name: /^Sair$/ })).toHaveCount(0);
  });

  test('abre com perfil, tema e Sair; fecha com Esc e ao clicar fora', async ({ page }) => {
    const aside = page.locator('aside');
    await aside.getByRole('button', { name: /Menu do usuário/ }).click();
    await expect(page.getByRole('menuitem', { name: /Meu perfil/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Modo Escuro/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Sair/ })).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu')).toHaveCount(0);
    await aside.getByRole('button', { name: /Menu do usuário/ }).click();
    await page.mouse.click(700, 300);
    await expect(page.getByRole('menu')).toHaveCount(0);
  });

  test('trocar o tema pelo menu muda a página para escuro e o item vira Modo Claro', async ({ page }) => {
    const aside = page.locator('aside');
    await aside.getByRole('button', { name: /Menu do usuário/ }).click();
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await aside.getByRole('button', { name: /Menu do usuário/ }).click();
    await expect(page.getByRole('menuitem', { name: /Modo Claro/ })).toBeVisible();
  });

  test('Contatos e a seção Administração saíram da lateral; os itens moram no menu do usuário', async ({ page }) => {
    const aside = page.locator('aside');
    await expect(aside.getByRole('link', { name: /Contatos/ })).toHaveCount(0);
    await expect(aside.getByText(/Administra/i)).toHaveCount(0);
    await expect(aside.getByRole('link', { name: /Usuários|Atividades|Configurações/ })).toHaveCount(0);
    await aside.getByRole('button', { name: /Menu do usuário/ }).click();
    await expect(page.getByRole('menuitem', { name: /Usuários/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Atividades/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Configurações/ })).toBeVisible();
    await page.getByRole('menuitem', { name: /Atividades/ }).click();
    await expect(page).toHaveURL(/\/atividades/);
  });
});
