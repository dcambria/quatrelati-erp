// =====================================================
// Mini app de chat da equipe (bit-intercom) no menu lateral
// API e painel do intercom simulados; rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const ORIGEM = 'https://intercom.test';
const PAINEL = `${ORIGEM}/mini?embutido=1#bilhete=bilhete-de-teste`;

async function simular(page, { mini = true, motivo = null, lateral = false } = {}) {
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
    if (caminho === '/intercom/mini') return json(mini ? { ativo: true, url: PAINEL, origem: ORIGEM, lateral } : { ativo: false, url: null, origem: null, ...(motivo ? { motivo } : {}) });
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
          window.__recebidas = [];
          addEventListener('message', (e) => window.__recebidas.push(e.data));
          parent.postMessage({ origem: 'bit-intercom', estado: 'pronto' }, '*');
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
    expect((await iframe.boundingBox()).height).toBeGreaterThanOrEqual(220); // mínimo de 280 px do cartão, menos o cabeçalho "Equipe"

    // O usuário continua à vista no pé da lateral
    await expect(page.locator('aside').getByRole('button', { name: 'Menu do usuário' })).toBeInViewport();
  });

  test('o chat é um cartão separado do menu, com rótulo, cantos de 10 px e respiro de 16 px', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto('/pedidos');
    await expect(secao(page).getByText('Conversas', { exact: true })).toBeVisible();
    const cartao = page.getByTestId('mini-equipe-cartao');
    await expect(cartao).toBeVisible();
    await expect(cartao).toHaveCSS('border-top-left-radius', '10px');
    const lateral = await page.locator('aside').boundingBox();
    const caixa = await cartao.boundingBox();
    expect(Math.round(caixa.x - lateral.x)).toBe(16);
    // O cabeçalho é uma linha só, igual a um item do menu: ícone, "Equipe" e o selo na ponta
    const cab = secao(page).getByRole('button', { name: /Equipe/ });
    expect((await cab.boundingBox()).height).toBeLessThan(60);
    await expect(cab.getByTestId('mini-equipe-contador')).toHaveText('3');
  });

  test('a lateral recolhida mostra um ponto sobre o ícone, e o painel não é recarregado', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasMini;
    await page.locator('aside').getByRole('button', { name: /Recolher|Expandir/ }).first().click();
    await expect(page.getByTestId('mini-equipe-ponto')).toBeVisible();
    await expect(page.getByTestId('mini-equipe-contador')).toBeHidden();
    await page.locator('aside').getByRole('button', { name: /Recolher|Expandir/ }).first().click();
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    expect(estado.chamadasMini).toBe(antes); // o bilhete só vale uma vez
  });

  test('a alça ajusta a altura, guarda a escolha por usuário e o duplo clique volta ao automático', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1280, height: 1000 });
    await page.goto('/pedidos');
    const cartao = page.getByTestId('mini-equipe-cartao');
    const alca = secao(page).getByRole('separator', { name: 'Ajustar a altura do chat' });
    await expect(alca).toBeVisible();
    const inicial = (await cartao.boundingBox()).height;

    const caixa = await alca.boundingBox();
    const x = caixa.x + caixa.width / 2;
    const y = caixa.y + 4;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 60, { steps: 6 }); // para baixo: o chat encolhe
    await page.mouse.up();
    const menor = (await cartao.boundingBox()).height;
    expect(menor).toBeLessThan(inicial - 40);
    expect(await page.evaluate(() => localStorage.getItem('quatrelati_mini_equipe_altura_7'))).toBe(String(Math.round(menor)));

    await page.reload();
    await expect(cartao).toBeVisible();
    await expect.poll(async () => Math.round((await cartao.boundingBox()).height)).toBe(Math.round(menor));

    await secao(page).getByRole('separator', { name: 'Ajustar a altura do chat' }).dblclick();
    await expect.poll(async () => (await cartao.boundingBox()).height).toBeGreaterThan(menor + 40);
    expect(await page.evaluate(() => localStorage.getItem('quatrelati_mini_equipe_altura_7'))).toBeNull();
  });

  test('modo lateral: liga lateral=1, manda o tema depois do pronto e a cada troca, sem recarregar', async ({ page }) => {
    const estado = await simular(page, { lateral: true });
    await page.goto('/pedidos');
    const iframe = secao(page).locator('iframe');
    await expect(iframe).toHaveAttribute('src', /\/mini\?embutido=1&lateral=1&tema=light#bilhete=/);
    const quadro = page.frameLocator('aside iframe').locator('body');
    await expect.poll(() => quadro.evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', estado: 'tema', tema: 'claro', acento: '#D4A017' });
    const antes = estado.chamadasMini;
    await page.locator('aside').getByRole('button', { name: /Menu do usuário/ }).click();
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect.poll(() => quadro.evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', estado: 'tema', tema: 'escuro', acento: '#D4A017' });
    expect(estado.chamadasMini).toBe(antes);
    await expect(iframe).toHaveAttribute('src', /&tema=light#bilhete=/); // a URL não muda com o tema
  });

  test('modo lateral: os botões do cabeçalho mandam buscar e nova-conversa ao painel', async ({ page }) => {
    await simular(page, { lateral: true });
    await page.goto('/pedidos');
    const quadro = page.frameLocator('aside iframe').locator('body');
    await secao(page).getByRole('button', { name: 'Buscar nas conversas' }).click();
    await secao(page).getByRole('button', { name: 'Nova conversa' }).click();
    const recebidas = () => quadro.evaluate(() => window.__recebidas);
    await expect.poll(recebidas).toContainEqual({ origem: 'erp', acao: 'buscar' });
    await expect.poll(recebidas).toContainEqual({ origem: 'erp', acao: 'nova-conversa' });
  });

  test('modo lateral: abrir-moldura abre a moldura grande com bilhete novo; fechar manda abrir-canal', async ({ page }) => {
    const estado = await simular(page, { lateral: true });
    await page.goto('/pedidos');
    const pequeno = page.frameLocator('aside iframe').locator('body');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasApiMini;
    await pequeno.evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.locator('iframe')).toHaveAttribute('src', /embutido=1&lateral=1&tema=light&abrir=nova-conversa#bilhete=/);
    expect(estado.chamadasApiMini).toBe(antes + 1);

    const canal = '0b6f6f66-1d34-4c1e-9f0a-2f6f2f0d9a11';
    await dialogo.frameLocator('iframe').locator('body').evaluate((_, c) => parent.postMessage({ origem: 'bit-intercom', estado: 'fechar-moldura', canal: c }, '*'), canal);
    await expect(dialogo).toHaveCount(0);
    await expect.poll(() => pequeno.evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', acao: 'abrir-canal', canal });
  });

  test('modo lateral: canal que não é uuid não é repassado, e Esc fecha a moldura', async ({ page }) => {
    await simular(page, { lateral: true });
    await page.goto('/pedidos');
    const pequeno = page.frameLocator('aside iframe').locator('body');
    await pequeno.evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await pequeno.evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    await dialogo.frameLocator('iframe').locator('body').evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'fechar-moldura', canal: '<script>' }, '*'));
    await expect(dialogo).toHaveCount(0);
    const recebidas = await pequeno.evaluate(() => window.__recebidas);
    expect(recebidas.some((m) => m.acao === 'abrir-canal')).toBe(false);
  });

  test('sem o modo lateral nada muda: sem lateral=1, sem botões e sem mensagens ao painel', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await expect(secao(page).locator('iframe')).toHaveAttribute('src', /\/mini\?embutido=1#bilhete=/);
    await expect(secao(page).getByRole('button', { name: 'Nova conversa' })).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await page.frameLocator('aside iframe').locator('body').evaluate(() => window.__recebidas)).toEqual([]);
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
