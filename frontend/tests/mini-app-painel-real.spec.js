// =====================================================
// Chat da equipe contra o painel REAL do bit-intercom (rodado à mão, não faz parte do preflight)
// O defeito da 1.12.0 (rolagem lateral) passou porque o painel dos outros testes é simulado, sem a
// largura mínima de 320 px do real. Este spec mede o painel verdadeiro: scrollWidth <= clientWidth
// no documento da página e no do quadro, na lista, numa conversa, na busca, em menções e em
// Nova conversa, em 6 telas e nos dois temas, com barras de rolagem sempre visíveis.
//
// Só roda com INTERCOM_LOCAL (URL do bit-intercom local, p.ex. http://localhost:8371) e
// INTERCOM_LOCAL_TOKEN_ARQUIVO (JSON do POST /api/v1/admin/tokens, escopo internal:mini-por-pessoa).
// A receita de subir o bit-intercom local e semear os dados está em docs/mini-chat-painel-real.md.
// =====================================================
const fs = require('fs');
const { test, expect, request } = require('@playwright/test');

const LOCAL = process.env.INTERCOM_LOCAL;
const ARQUIVO = process.env.INTERCOM_LOCAL_TOKEN_ARQUIVO;
const SUB = process.env.INTERCOM_LOCAL_SUB || 'dev:pessoa01@carga.local';
const EMAIL = process.env.INTERCOM_LOCAL_EMAIL || 'pessoa01@carga.local';

test.skip(!LOCAL || !ARQUIVO, 'defina INTERCOM_LOCAL e INTERCOM_LOCAL_TOKEN_ARQUIVO (ver docs/mini-chat-painel-real.md)');

// Barras de rolagem clássicas e sempre visíveis, como na máquina do Daniel (macOS "Mostrar barras: Sempre")
test.use({ launchOptions: { args: ['--disable-features=OverlayScrollbar', '--disable-smooth-scrolling'], ignoreDefaultArgs: ['--hide-scrollbars'] } }); // o headless do Playwright esconde as barras por padrão

const TELAS = [[1440, 900], [1280, 720], [1024, 600], [820, 700], [390, 844], [360, 640]];

async function bilhete() {
  const token = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')).token;
  const api = await request.newContext();
  const r = await api.post(`${LOCAL}/api/v1/internal/mini/bilhete-por-pessoa`, {
    headers: { 'X-Service-Token': token },
    data: { sub: SUB },
  });
  expect(r.status(), await r.text()).toBe(201);
  const { url } = await r.json();
  await api.dispose();
  return new URL(url, LOCAL).toString();
}

async function simular(page) {
  const usuario = { id: 7, nome: 'Wilson Teste', email: 'wilson@example.com', nivel: 'vendedor', is_vendedor: true, pode_visualizar_todos: true };
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuario.id}`);
  // Só a API do ERP: as chamadas do painel real ao bit-intercom (/api/v1/...) passam direto
  await page.route((u) => u.origin !== new URL(LOCAL).origin && u.pathname.startsWith('/api/'), async (route) => {
    const caminho = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const json = (corpo) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
    if (caminho.startsWith('/auth/cabecalho/') && /\.(js|css)$/.test(caminho)) {
      const path = require('path');
      const { pathToFileURL } = require('url');
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      const r = respostaDoComponente(caminho.endsWith('.js') ? 'js' : 'css');
      return route.fulfill({ status: 200, contentType: caminho.endsWith('.js') ? 'application/javascript' : 'text/css', body: r.corpo });
    }
    if (caminho === '/auth/cabecalho/apps') return json({ disponivel: true, apps: [] });
    if (caminho === '/auth/me') return json({ user: usuario });
    // Cada chamada traz um bilhete novo e real (vale 60 s e uma troca): quadro pequeno e moldura grande
    if (caminho === '/intercom/mini') return json({ ativo: true, url: await bilhete(), origem: new URL(LOCAL).origin, lateral: true });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    if (caminho === '/usuarios') return json({ usuarios: [usuario] });
    return json({});
  });
}

const botao = (page) => page.getByRole('button', { name: /^Chat da equipe/ });
const painel = (page) => page.getByRole('region', { name: 'Chat da equipe', includeHidden: true });
const quadroReal = (page) => page.frames().find((f) => f.url().startsWith(LOCAL) && !f.url().includes('abrir='));
const moldura = (page) => page.frames().find((f) => f.url().startsWith(LOCAL) && f.url().includes('abrir='));

// Mede o documento e devolve quem passa da largura (para o relatório dizer o culpado)
const medir = (fr) => fr.evaluate(() => {
  const d = document.documentElement;
  const largos = [...document.querySelectorAll('body *')]
    .filter((e) => e.getBoundingClientRect().right > d.clientWidth + 1 && getComputedStyle(e).position !== 'fixed')
    .slice(0, 5)
    .map((e) => `${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)} dir=${Math.round(e.getBoundingClientRect().right)}`);
  const caixa = document.createElement('div');
  caixa.style.cssText = 'width:50px;height:50px;overflow:scroll;position:absolute;visibility:hidden';
  document.body.appendChild(caixa);
  const barra = caixa.offsetWidth - caixa.clientWidth;
  caixa.remove();
  return { scrollWidth: d.scrollWidth, clientWidth: d.clientWidth, barra, largos };
});

async function conferir(page, onde, relatorio) {
  const pagina = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
  const quadro = await medir(quadroReal(page));
  relatorio.push({ onde, pagina: `${pagina.scrollWidth}/${pagina.clientWidth}`, quadro: `${quadro.scrollWidth}/${quadro.clientWidth}`, barra: quadro.barra, largos: quadro.largos });
  expect(pagina.scrollWidth, `${onde}: a página rolou na horizontal`).toBeLessThanOrEqual(pagina.clientWidth);
  expect(quadro.scrollWidth, `${onde}: o quadro rolou na horizontal; passam: ${quadro.largos.join(' | ')}`).toBeLessThanOrEqual(quadro.clientWidth);
  expect(quadro.barra, 'barras de rolagem clássicas precisam estar ativas no teste').toBeGreaterThan(0);
}

for (const tema of ['claro', 'escuro']) {
  for (const [largura, altura] of TELAS) {
    test(`painel real: sem rolagem lateral — ${largura}x${altura}, tema ${tema}`, async ({ page }) => {
      test.setTimeout(180000);
      await simular(page);
      if (tema === 'escuro') await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
      await page.setViewportSize({ width: largura, height: altura });
      await page.goto('/produtos');
      const relatorio = [];

      await expect(botao(page)).toBeVisible();
      await expect(painel(page)).toBeHidden(); // nasce fechado
      // o quadro carrega mesmo fechado e o contador anda: 99+ do seed (no celular o botão some com o painel aberto)
      await expect(botao(page).getByTestId('mini-equipe-contador')).toHaveText('99+', { timeout: 90000 });
      await botao(page).click();
      await expect(painel(page)).toBeVisible();
      await expect.poll(() => !!quadroReal(page)).toBe(true);
      const q = page.frameLocator('iframe[title="Chat da equipe"]');
      await expect(q.getByText('Menções').first()).toBeVisible({ timeout: 60000 });

      const caixa = await painel(page).boundingBox();
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura);

      // 1. a lista (canais, diretas, contador)
      await conferir(page, 'lista', relatorio);
      if (process.env.CAPTURA_REAL) await page.screenshot({ path: `${process.env.CAPTURA_REAL}-lista-${largura}x${altura}-${tema}.png` });

      // 2. menções
      await q.getByText('Menções').first().click();
      await page.waitForTimeout(800);
      await conferir(page, 'menções', relatorio);
      if (process.env.CAPTURA_REAL) await page.screenshot({ path: `${process.env.CAPTURA_REAL}-mencoes-${largura}x${altura}-${tema}.png` });

      // 3. uma conversa (o canal de nome de 64 caracteres, que é o pior caso de largura)
      await q.locator('[aria-label*="Voltar"]').first().click();
      await q.getByText(/canal-com-um-nome-extremamente/).first().click();
      await expect(q.locator('[aria-label*="Voltar"]').first()).toBeVisible({ timeout: 30000 });
      await page.waitForTimeout(1500);
      await conferir(page, 'conversa (canal de nome comprido)', relatorio);
      if (process.env.CAPTURA_REAL) await page.screenshot({ path: `${process.env.CAPTURA_REAL}-conversa-${largura}x${altura}-${tema}.png` });
      await q.locator('[aria-label*="Voltar"]').first().click();

      // 4. a busca (botão do cabeçalho do ERP)
      await painel(page).getByRole('button', { name: 'Buscar nas conversas' }).click();
      await page.waitForTimeout(800);
      await conferir(page, 'busca', relatorio);
      if (process.env.CAPTURA_REAL) await page.screenshot({ path: `${process.env.CAPTURA_REAL}-busca-${largura}x${altura}-${tema}.png` });

      // 5. nova conversa: o painel pede a moldura grande; mede também o quadro da moldura
      await painel(page).getByRole('button', { name: 'Nova conversa' }).click();
      const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
      await expect(dialogo).toBeVisible({ timeout: 60000 });
      await expect.poll(() => !!moldura(page), { timeout: 60000 }).toBe(true);
      await page.waitForTimeout(1500);
      await expect(dialogo.getByRole('button', { name: 'Fechar' })).toHaveCount(0); // um X só: o do painel (o ERP não desenha o dele)
      const m = await medir(moldura(page));
      relatorio.push({ onde: 'nova conversa (moldura)', quadro: `${m.scrollWidth}/${m.clientWidth}`, largos: m.largos });
      expect(m.scrollWidth, `moldura rolou na horizontal; passam: ${m.largos.join(' | ')}`).toBeLessThanOrEqual(m.clientWidth);
      if (process.env.CAPTURA_REAL) await page.screenshot({ path: `${process.env.CAPTURA_REAL}-nova-${largura}x${altura}-${tema}.png` });

      console.log('RELATORIO', JSON.stringify({ tela: `${largura}x${altura}`, tema, relatorio }));
    });
  }
}
