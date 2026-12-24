// =====================================================
// Mini app de chat da equipe (bit-intercom): botão flutuante e painel à direita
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
      body: `<body style="font-family:sans-serif;margin:0;padding:12px"><div style="min-width:320px"><b id="t"></b><p>Painel compacto simulado</p>
        <p style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:300px">canal-com-um-nome-muito-comprido-que-nao-pode-gerar-rolagem-lateral</p>
        <div style="height:1400px">lista alta: força a barra de rolagem vertical do quadro</div></div>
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

const botao = (page) => page.getByRole('button', { name: /^Chat da equipe/ });
const painel = (page) => page.getByRole('region', { name: 'Chat da equipe', includeHidden: true });
const abrir = async (page) => { await botao(page).click(); await expect(painel(page)).toBeVisible(); };
const quadro = (page) => page.frameLocator('iframe[title="Chat da equipe"]').locator('body');
// Sem rolagem lateral na página e dentro do quadro (a barra horizontal foi o defeito da 1.12.0)
const semRolagemLateral = async (page) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  expect(await quadro(page).evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
};

test.describe('Mini app de chat da equipe (flutuante)', () => {
  test('desligado: nem botão nem painel', async ({ page }) => {
    await simular(page, { mini: false });
    await page.goto('/pedidos');
    await expect(page.locator('aside').getByText('Wilson Teste')).toBeVisible();
    await expect(botao(page)).toHaveCount(0);
    await expect(painel(page)).toHaveCount(0);
  });

  test('o menu volta a ocupar a lateral inteira: nada de chat dentro dela, e Produtos continua à vista', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.goto('/pedidos');
    await abrir(page);
    await expect(page.locator('aside iframe')).toHaveCount(0);
    await expect(page.locator('aside').getByRole('link', { name: 'Produtos' })).toBeInViewport();
    await expect(page.locator('aside').getByRole('button', { name: 'Menu do usuário' })).toBeInViewport();
  });

  test('fechado, o botão fica no canto inferior direito com o contador, e o painel segue montado', async ({ page }) => {
    const estado = await simular(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pedidos');
    await expect(botao(page)).toBeVisible();
    await expect(botao(page).getByTestId('mini-equipe-contador')).toHaveText('3');
    const b = await botao(page).boundingBox();
    expect(Math.round(1280 - (b.x + b.width))).toBe(16);
    expect(Math.round(800 - (b.y + b.height))).toBe(16);
    await expect(painel(page)).toBeHidden();
    expect(estado.chamadasMini).toBe(1); // o quadro carregou mesmo fechado, para o contador andar
  });

  test('abrir e fechar não recarregam o quadro (o bilhete só vale uma vez)', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasMini;
    await abrir(page);
    await expect(quadro(page).getByText('bilhete=bilhete-de-teste')).toBeVisible();
    await page.getByRole('button', { name: 'Fechar o chat' }).click();
    await expect(painel(page)).toBeHidden();
    await abrir(page);
    expect(estado.chamadasMini).toBe(antes);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
  });

  test('Esc fecha o painel e devolve o foco ao botão', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await abrir(page);
    await page.keyboard.press('Escape');
    await expect(painel(page)).toBeHidden();
    await expect(botao(page)).toBeFocused();
  });

  for (const [largura, altura, tema] of [[1440, 900, 'claro'], [1280, 720, 'escuro'], [1024, 600, 'claro'], [820, 700, 'escuro'], [390, 844, 'claro'], [360, 640, 'escuro']]) {
    test(`sem rolagem lateral e dentro da tela: ${largura}x${altura}, tema ${tema}`, async ({ page }) => {
      await simular(page);
      if (tema === 'escuro') await page.addInitScript(() => localStorage.setItem('theme', 'dark'));
      await page.setViewportSize({ width: largura, height: altura });
      await page.goto('/produtos'); // Produtos não tem rolagem lateral própria (a lista de Pedidos passa 33 px no celular, com ou sem o chat)
      await abrir(page);
      await expect(quadro(page).getByText('bilhete=bilhete-de-teste')).toBeVisible();
      const caixa = await painel(page).boundingBox();
      expect(caixa.x).toBeGreaterThanOrEqual(0);
      expect(caixa.y).toBeGreaterThanOrEqual(0);
      expect(caixa.x + caixa.width).toBeLessThanOrEqual(largura);
      expect(caixa.y + caixa.height).toBeLessThanOrEqual(altura);
      if (largura >= 640) expect(Math.round(caixa.width)).toBe(400); // com folga para os 320 px mínimos do painel e a barra de rolagem
      else expect(Math.round(caixa.width)).toBe(largura); // celular: tela cheia
      const quadroCaixa = await painel(page).locator('iframe').boundingBox();
      expect(quadroCaixa.width).toBeGreaterThanOrEqual(334); // 320 úteis + barra de rolagem de 14 px
      await semRolagemLateral(page);
      if (process.env.CAPTURA_FLUT) await page.screenshot({ path: `${process.env.CAPTURA_FLUT}-${largura}x${altura}-${tema}.png` });
    });
  }

  test('o botão não cobre o último item da página: o conteúdo ganha respiro embaixo', async ({ page }) => {
    await simular(page);
    await page.setViewportSize({ width: 1280, height: 700 });
    await page.goto('/pedidos');
    const pb = await page.locator('main').evaluate((m) => parseFloat(getComputedStyle(m).paddingBottom));
    expect(pb).toBeGreaterThanOrEqual(72); // botão de 56 px + 16 px de margem
  });

  for (const [rota, api, chave, linha] of [
    ['/produtos', /\/api\/produtos(\?.*)?$/, 'produtos', (i) => ({ id: i + 1, nome: `Produto ${i + 1}`, descricao: 'Queijo', peso_caixa_kg: 12, preco_padrao: 30, ativo: true })],
    ['/clientes', /\/api\/clientes(\?.*)?$/, 'clientes', (i) => ({ id: i + 1, nome: `Cliente ${i + 1}`, cidade: 'Itapeva', estado: 'SP', ativo: true, total_pedidos: 3, valor_total_pedidos: 100 })],
  ]) {
    test(`fechado, o botão não cobre nenhuma ação no fim da lista cheia de ${chave}`, async ({ page }) => {
      await simular(page);
      await page.route(api, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ [chave]: Array.from({ length: 40 }, (_, i) => linha(i)) }) }));
      await page.setViewportSize({ width: 1280, height: 700 });
      await page.goto(rota);
      await expect(botao(page)).toBeVisible();
      await expect(painel(page)).toBeHidden(); // nasce fechado
      await expect(page.getByText(/(Produto|Cliente) 40$/).first()).toBeAttached(); // a lista cheia renderizou
      expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight)).toBe(true);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(400);
      const b = await botao(page).boundingBox();
      const cobertos = await page.evaluate((r) => [...document.querySelectorAll('main a, main button, main input, main select, main [role="button"]')]
        .map((e) => ({ e, c: e.getBoundingClientRect() }))
        .filter(({ c }) => c.width > 0 && c.height > 0 && c.bottom > 0 && c.top < window.innerHeight)
        .filter(({ c }) => c.left < r.x + r.width && c.right > r.x && c.top < r.y + r.height && c.bottom > r.y)
        .map(({ e }) => `${e.tagName.toLowerCase()} ${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30)}`), b);
      expect(cobertos, `o botão cobre: ${cobertos.join(' | ')}`).toEqual([]);
    });
  }

  test('guarda antiga: a altura e o aberto da alça/lateral são apagados do navegador', async ({ page }) => {
    await simular(page);
    await page.addInitScript(() => {
      localStorage.setItem('quatrelati_mini_equipe_altura_7', '420');
      localStorage.setItem('quatrelati_mini_equipe_aberto', 'false');
    });
    await page.goto('/pedidos');
    await expect(botao(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => [localStorage.getItem('quatrelati_mini_equipe_altura_7'), localStorage.getItem('quatrelati_mini_equipe_aberto')])).toEqual([null, null]);
  });

  test('pessoa que ainda não entrou no intercom vê a orientação, sem quadro', async ({ page }) => {
    await simular(page, { mini: false, motivo: 'primeiro_acesso' });
    await page.goto('/pedidos');
    await abrir(page);
    await expect(painel(page)).toContainText('entre uma vez no bit-intercom');
    await expect(painel(page).locator('iframe')).toHaveCount(0);
  });

  test('mensagem de outra origem é ignorada', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await page.evaluate(() => window.postMessage({ origem: 'bit-intercom', estado: 'nao-lidas', total: 99 }, '*'));
    await page.waitForTimeout(300);
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
  });

  test('trocar o tema do ERP não recarrega o painel', async ({ page }) => {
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
    // postMessage da própria página tem outra origem e é ignorado: o aviso só vale vindo do painel
    await page.evaluate(() => window.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'bilhete_invalido' }, '*'));
    await page.waitForTimeout(300);
    expect(estado.chamadasApiMini).toBe(antes);
    await quadro(page).evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'bilhete_invalido' }, '*'));
    await expect.poll(() => estado.chamadasApiMini).toBe(antes + 1);
    await quadro(page).evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'sem-sessao', motivo: 'sessao_encerrada' }, '*'));
    await abrir(page);
    await expect(painel(page).getByRole('status')).toContainText('Recarregue a página');
    expect(estado.chamadasApiMini).toBe(antes + 1);
  });

  test('modo lateral: liga lateral=1 e o tema da pessoa na URL, manda o tema depois do pronto e a cada troca, sem recarregar', async ({ page }) => {
    const estado = await simular(page, { lateral: true });
    await page.goto('/pedidos');
    const iframe = painel(page).locator('iframe');
    await expect(iframe).toHaveAttribute('src', /\/mini\?embutido=1&lateral=1&tema=light#bilhete=/);
    await expect.poll(() => quadro(page).evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', estado: 'tema', tema: 'claro', acento: '#D4A017' });
    const antes = estado.chamadasMini;
    await page.locator('aside').getByRole('button', { name: /Menu do usuário/ }).click();
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect.poll(() => quadro(page).evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', estado: 'tema', tema: 'escuro', acento: '#D4A017' });
    expect(estado.chamadasMini).toBe(antes);
    await expect(iframe).toHaveAttribute('src', /&tema=light#bilhete=/); // a URL não muda com o tema
  });

  test('modo lateral: os botões do cabeçalho mandam buscar e nova-conversa ao painel', async ({ page }) => {
    await simular(page, { lateral: true });
    await page.goto('/pedidos');
    await abrir(page);
    await painel(page).getByRole('button', { name: 'Buscar nas conversas' }).click();
    await painel(page).getByRole('button', { name: 'Nova conversa' }).click();
    const recebidas = () => quadro(page).evaluate(() => window.__recebidas);
    await expect.poll(recebidas).toContainEqual({ origem: 'erp', acao: 'buscar' });
    await expect.poll(recebidas).toContainEqual({ origem: 'erp', acao: 'nova-conversa' });
  });

  test('modo lateral: abrir-moldura abre a moldura grande com bilhete novo; fechar manda abrir-canal', async ({ page }) => {
    const estado = await simular(page, { lateral: true });
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    const antes = estado.chamadasApiMini;
    await quadro(page).evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.locator('iframe')).toHaveAttribute('src', /embutido=1&lateral=1&tema=light&abrir=nova-conversa#bilhete=/);
    expect(estado.chamadasApiMini).toBe(antes + 1);
    const canal = '0b6f6f66-1d34-4c1e-9f0a-2f6f2f0d9a11';
    await dialogo.frameLocator('iframe').locator('body').evaluate((_, c) => parent.postMessage({ origem: 'bit-intercom', estado: 'fechar-moldura', canal: c }, '*'), canal);
    await expect(dialogo).toHaveCount(0);
    await expect.poll(() => quadro(page).evaluate(() => window.__recebidas)).toContainEqual({ origem: 'erp', acao: 'abrir-canal', canal });
  });

  test('modo lateral: canal que não é uuid não é repassado, e Esc fecha a moldura', async ({ page }) => {
    await simular(page, { lateral: true });
    await page.goto('/pedidos');
    await quadro(page).evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    const dialogo = page.getByRole('dialog', { name: 'Nova conversa' });
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo).toHaveCount(0);
    await quadro(page).evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'abrir-moldura', acao: 'nova-conversa' }, '*'));
    await dialogo.frameLocator('iframe').locator('body').evaluate(() => parent.postMessage({ origem: 'bit-intercom', estado: 'fechar-moldura', canal: '<script>' }, '*'));
    await expect(dialogo).toHaveCount(0);
    const recebidas = await quadro(page).evaluate(() => window.__recebidas);
    expect(recebidas.some((m) => m.acao === 'abrir-canal')).toBe(false);
  });

  test('sem o modo lateral nada muda: sem lateral=1, sem botões e sem mensagens ao painel', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await expect(page.getByTestId('mini-equipe-contador')).toHaveText('3');
    await abrir(page);
    await expect(painel(page).locator('iframe')).toHaveAttribute('src', /\/mini\?embutido=1#bilhete=/);
    await expect(painel(page).getByRole('button', { name: 'Nova conversa' })).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await quadro(page).evaluate(() => window.__recebidas)).toEqual([]);
  });
});
