// =====================================================
// Mini app de chat da equipe (bit-intercom) no menu lateral
// API e painel do intercom simulados; rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const ORIGEM = 'https://intercom.test';
const PAINEL = `${ORIGEM}/mini?embutido=1#bilhete=bilhete-de-teste`;

async function simular(page, { mini = true, motivo = null } = {}) {
  const estado = { chamadasApiMini: 0 };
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
    if (caminho === '/intercom/mini') { estado.chamadasApiMini++; }
    if (caminho === '/intercom/mini') return json(mini ? { ativo: true, url: PAINEL, origem: ORIGEM } : { ativo: false, url: null, origem: null, ...(motivo ? { motivo } : {}) });
    if (caminho === '/pedidos') return json({ pedidos: [], totais: {}, pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    if (caminho === '/usuarios') return json({ usuarios: [usuario] });
    return json({});
  });
  // A /mini do intercom: lê o bilhete do fragmento e avisa 3 não lidas à página-mãe
  estado.chamadasMini = 0;
  await page.route(`${ORIGEM}/**`, (route) => {
    estado.chamadasMini++;
    return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `<body style="font-family:sans-serif;margin:0;padding:12px"><b id="t"></b><p>Painel compacto simulado</p>
        <script>
          document.getElementById('t').textContent = 'bilhete=' + new URLSearchParams(location.hash.slice(1)).get('bilhete');
          parent.postMessage({ origem: 'bit-intercom', estado: 'nao-lidas', total: 3 }, '*');
        </script></body>`,
    });
  });
  return estado;
}

const secao = (page) => page.locator('aside').getByRole('region', { name: 'Chat da equipe' });

test.describe('Mini app de chat da equipe', () => {
  test('desligado: nada aparece na lateral', async ({ page }) => {
    await simular(page, { mini: false });
    await page.goto('/pedidos');
    await expect(page.locator('aside').getByText('Wilson Teste')).toBeVisible();
    await expect(secao(page)).toHaveCount(0);
  });

  test('a altura do chat acompanha o espaço livre da lateral, com mínimo de 320 px', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1280, height: 1200 });
    await page.goto('/pedidos');
    const iframe = secao(page).locator('iframe');
    await expect(iframe).toBeVisible();
    const alta = (await iframe.boundingBox()).height;
    expect(alta).toBeGreaterThan(360); // o teto da altura fixa de antes: numa tela alta, o chat cresce além dele

    await page.setViewportSize({ width: 1280, height: 800 });
    await expect.poll(async () => (await iframe.boundingBox()).height).toBeLessThan(alta);
    expect((await iframe.boundingBox()).height).toBeGreaterThanOrEqual(270); // mínimo de 320 px da seção, menos o cabeçalho "Equipe"

    // O usuário continua à vista no pé da lateral
    await expect(page.locator('aside').getByRole('button', { name: 'Menu do usuário' })).toBeInViewport();
  });

  test('ligado: o painel aparece no menu, com o tema e o contador de não lidas', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(secao(page)).toBeVisible();
    const iframe = secao(page).locator('iframe');
    await expect(iframe).toHaveAttribute('src', /\/mini\?embutido=1#bilhete=/);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await expect(page.frameLocator('aside iframe').getByText('bilhete=bilhete-de-teste')).toBeVisible();
    if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA });
  });

  test('pessoa que ainda não entrou no intercom vê a orientação, sem painel', async ({ page }) => {
    await simular(page, { mini: false, motivo: 'primeiro_acesso' });
    await page.goto('/pedidos');
    await expect(secao(page)).toContainText('entre uma vez no bit-intercom');
    await expect(secao(page).locator('iframe')).toHaveCount(0);
  });

  test('mensagem de outra origem é ignorada', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await page.evaluate(() => window.postMessage({ origem: 'bit-intercom', estado: 'nao-lidas', total: 99 }, '*'));
    await page.waitForTimeout(300);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
  });

  test('trocar o tema do ERP não recarrega o painel (o bilhete só vale uma vez)', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasMini;
    await page.locator('aside').getByRole('button', { name: /Menu do usuário/ }).click();
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.waitForTimeout(400);
    expect(estado.chamadasMini).toBe(antes);
  });

  test('sem-sessao pede um bilhete novo uma vez só', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasApiMini;
    const aviso = () => page.evaluate(() => window.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'bilhete_invalido' }, '*'));
    // postMessage da própria página tem outra origem e é ignorado: o aviso só vale vindo do painel
    await aviso();
    await page.waitForTimeout(300);
    expect(estado.chamadasApiMini).toBe(antes);
    await page.frameLocator('aside iframe').locator('body').evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'bilhete_invalido' }, '*'));
    await expect.poll(() => estado.chamadasApiMini).toBe(antes + 1);
    await page.frameLocator('aside iframe').locator('body').evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'sessao_encerrada' }, '*'));
    await expect(secao(page).getByRole('status')).toContainText('Recarregue a página');
    expect(estado.chamadasApiMini).toBe(antes + 1);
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
