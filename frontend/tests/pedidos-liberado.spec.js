// =====================================================
// Pedidos: marcação "liberado pela fábrica"
// API toda simulada via page.route, com estado em memória: marcar e desfazer mudam a
// lista e os totais como o backend faria. Rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const iso = (deslocamento) => {
  const d = new Date();
  d.setDate(d.getDate() + deslocamento);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const base = (id, cliente, dias, extra = {}) => ({
  id, numero_pedido: String(261000 + id), data_pedido: iso(-20), cliente_nome: cliente, vendedor_nome: 'Wilson',
  nf: '', peso_kg: 1000 + id, quantidade_caixas: 200, preco_unitario: 23, total: 23000 + id,
  data_entrega: iso(dias), entregue: false, liberado_em: null, itens: [], ...extra,
});

const criarPedidos = () => [...fixos(), ...extras()];
const extras = () => Array.from({ length: Number(process.env.PEDIDOS_EXTRAS || 0) }, (_, i) =>
  base(100 + i, `Cliente Extra ${String(i + 1).padStart(2, '0')}`, (i % 15) - 2, i % 7 === 0 ? { liberado_em: '2026-12-10T12:00:00.000Z' } : {}));
const fixos = () => [
  base(1, 'Cliente Atrasado', -3),
  base(2, 'Cliente Quase', 1),
  base(3, 'Cliente Folgado', 10),
  base(4, 'Cliente Liberado', 5, { liberado_em: '2026-12-10T12:00:00.000Z' }),
  base(5, 'Cliente Entregue', -8, { entregue: true, liberado_em: '2026-12-01T12:00:00.000Z' }),
];

function totaisDe(pedidos) {
  const pend = pedidos.filter((p) => !p.entregue);
  const lib = pend.filter((p) => p.liberado_em);
  const ent = pedidos.filter((p) => p.entregue);
  const soma = (L, k) => L.reduce((a, p) => a + Number(p[k]), 0);
  const hoje = iso(0);
  return {
    valor_total: soma(pedidos, 'total'), peso_total: soma(pedidos, 'peso_kg'), unidades_total: soma(pedidos, 'quantidade_caixas'),
    quantidade_pedidos: pedidos.length, entregues: ent.length, pendentes: pend.length,
    peso_pendente: soma(pend, 'peso_kg'), unidades_pendente: soma(pend, 'quantidade_caixas'), valor_pendente: soma(pend, 'total'),
    peso_entregue: soma(ent, 'peso_kg'), unidades_entregue: soma(ent, 'quantidade_caixas'), valor_entregue: soma(ent, 'total'),
    liberados: lib.length, peso_liberado: soma(lib, 'peso_kg'),
    atrasados: pend.filter((p) => !p.liberado_em && p.data_entrega < hoje).length,
  };
}

async function simularApi(page, { nivel = 'vendedor' } = {}) {
  const usuario = { id: 7, nome: 'Wilson Teste', email: 'wilson@example.com', nivel, is_vendedor: true, pode_visualizar_todos: true };
  const estado = { pedidos: criarPedidos(), chamadas: [] };
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuario.id}`);
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const caminho = url.pathname.replace(/^\/api/, '');
    const json = (corpo, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
    if (caminho === '/auth/cabecalho/cabecalho.js' || caminho === '/auth/cabecalho/cabecalho.css') {
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      const r = respostaDoComponente(caminho.endsWith('.js') ? 'js' : 'css');
      return route.fulfill({ status: 200, contentType: caminho.endsWith('.js') ? 'application/javascript' : 'text/css', body: r.corpo });
    }
    if (caminho === '/auth/cabecalho/apps') return json({ disponivel: true, apps: [] });
    if (caminho === '/auth/me') return json({ user: usuario });

    const acao = caminho.match(/^\/pedidos\/(\d+)\/(liberar|desfazer-liberacao|entregar|reverter-entrega)$/);
    if (acao && req.method() === 'PATCH') {
      const p = estado.pedidos.find((x) => x.id === Number(acao[1]));
      estado.chamadas.push(`${acao[2]}:${p.id}`);
      if (nivel === 'visualizador' && acao[2].includes('liberar')) return json({ error: 'Você não tem permissão para acessar este recurso' }, 403);
      if (acao[2] === 'liberar') p.liberado_em = p.liberado_em || new Date().toISOString();
      if (acao[2] === 'desfazer-liberacao') p.liberado_em = null;
      if (acao[2] === 'entregar') { p.entregue = true; p.liberado_em = p.liberado_em || new Date().toISOString(); }
      if (acao[2] === 'reverter-entrega') p.entregue = false;
      return json({ message: 'ok', pedido: p });
    }
    if (caminho === '/pedidos') return json({ pedidos: estado.pedidos, totais: totaisDe(estado.pedidos), pagination: { page: 1, limit: 50, total: estado.pedidos.length, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/usuarios') return json({ usuarios: [usuario] });
    if (caminho === '/produtos') return json({ produtos: [] });
    return json({});
  });
  return estado;
}

const linhas = (page) => page.getByRole('table', { name: /Lista de pedidos/i }).locator('tbody tr');

test.describe('Pedidos: liberado pela fábrica (vendedor)', () => {
  let estado;
  test.beforeEach(async ({ page }) => { estado = await simularApi(page); });

  test('ordem: liberado primeiro, depois pela data de entrega, entregue por último', async ({ page }) => {
    await page.goto('/pedidos');
    await expect(linhas(page)).toHaveCount(5);
    if (process.env.ESCURO) { await page.getByRole('button', { name: /Modo Escuro/ }).click(); await page.waitForTimeout(900); }
    if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA, fullPage: true });
    const clientes = await linhas(page).locator('td:nth-child(4)').allInnerTexts().catch(() => []);
    const texto = (await linhas(page).allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));
    const ordem = ['Cliente Liberado', 'Cliente Atrasado', 'Cliente Quase', 'Cliente Folgado', 'Cliente Entregue'];
    ordem.forEach((nome, i) => expect(texto[i]).toContain(nome));
    expect(clientes).toBeDefined();
  });

  test('LIBERADO em selo verde; vencida em vermelho; a vencer em âmbar; entregue em ouro com barra', async ({ page }) => {
    await page.goto('/pedidos');
    const liberado = linhas(page).filter({ hasText: 'Cliente Liberado' });
    await expect(liberado.getByText('LIBERADO', { exact: true })).toHaveClass(/bg-green-100/);
    const atrasado = linhas(page).filter({ hasText: 'Cliente Atrasado' });
    await expect(atrasado.locator('span.rounded-full').first()).toHaveClass(/bg-red-100/);
    const quase = linhas(page).filter({ hasText: 'Cliente Quase' });
    await expect(quase.locator('span.rounded-full').first()).toHaveClass(/bg-amber-100/);
    const entregue = linhas(page).filter({ hasText: 'Cliente Entregue' });
    await expect(entregue).toHaveClass(/border-l-quatrelati-gold-500/);
    await expect(entregue.getByRole('checkbox', { name: /entregue/ })).toHaveAttribute('aria-checked', 'true');
    // o texto LIBERADO fica centralizado na coluna
    const centro = await liberado.getByText('LIBERADO', { exact: true }).evaluate((el) => getComputedStyle(el.closest('td')).textAlign);
    expect(centro).toBe('center');
  });

  test('cartões de totais e filtros trazem as contagens do servidor', async ({ page }) => {
    await page.goto('/pedidos');
    const resumo = page.getByLabel('Resumo dos pedidos');
    await expect(resumo.getByText('1 de 4')).toBeVisible();       // 1 liberado entre 4 pendentes
    await expect(resumo.getByText(/Liberados pela fábrica/i)).toBeVisible();
    const filtros = page.getByRole('navigation', { name: 'Filtros rápidos' });
    await expect(filtros.getByRole('button', { name: /Todos\s*5/ })).toBeVisible();
    await expect(filtros.getByRole('button', { name: /A liberar\s*3/ })).toBeVisible();
    await expect(filtros.getByRole('button', { name: /Liberados\s*1/ })).toBeVisible();
    await expect(filtros.getByRole('button', { name: /Atrasados\s*1/ })).toBeVisible();
    await expect(filtros.getByRole('button', { name: /Entregues\s*1/ })).toBeVisible();
  });

  test('Liberar chama a rota, mostra LIBERADO e atualiza totais; Desfazer volta', async ({ page }) => {
    await page.goto('/pedidos');
    const alvo = linhas(page).filter({ hasText: 'Cliente Atrasado' });
    await alvo.getByRole('button', { name: /como liberado pela fábrica/ }).click();
    await expect.poll(() => estado.chamadas).toContain('liberar:1');
    await expect(linhas(page).filter({ hasText: 'Cliente Atrasado' }).getByText('LIBERADO', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Resumo dos pedidos').getByText('2 de 4')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Filtros rápidos' }).getByRole('button', { name: /Atrasados\s*0/ })).toBeVisible();

    await linhas(page).filter({ hasText: 'Cliente Atrasado' }).getByRole('button', { name: /Desfazer liberação/ }).click();
    await expect.poll(() => estado.chamadas).toContain('desfazer-liberacao:1');
    await expect(page.getByLabel('Resumo dos pedidos').getByText('1 de 4')).toBeVisible();
  });

  test('filtro Liberados mostra só os liberados e não entregues', async ({ page }) => {
    await page.goto('/pedidos');
    await page.getByRole('button', { name: /^Liberados/ }).click();
    await expect(linhas(page)).toHaveCount(1);
    await expect(linhas(page).first()).toContainText('Cliente Liberado');
    await page.getByRole('button', { name: /^Entregues/ }).click();
    await expect(linhas(page)).toHaveCount(1);
    await expect(linhas(page).first()).toContainText('Cliente Entregue');
  });

  test('entregar um pedido pelo quadrinho também o deixa liberado e sem botão Liberar', async ({ page }) => {
    await simularApi(page, { nivel: 'admin' });
    await page.goto('/pedidos');
    await linhas(page).filter({ hasText: 'Cliente Folgado' }).getByRole('checkbox', { name: /entregue/ }).click();
    await expect(linhas(page).filter({ hasText: 'Cliente Folgado' }).getByRole('button', { name: /liberad/i })).toHaveCount(0);
  });

  test('celular: cartões, totais em 2 por 2 e filtros numa faixa só', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto('/pedidos');
    await expect(page.getByRole('table')).toBeHidden();
    await expect(page.getByText('Cliente Liberado').last()).toBeVisible();
    const colunas = await page.getByLabel('Resumo dos pedidos').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(colunas).toBe(2);
    await expect(page.getByLabel('Resumo dos pedidos').getByText('Liberados', { exact: true })).toBeVisible();
    const faixa = await page.getByRole('navigation', { name: 'Filtros rápidos' }).evaluate((el) => ({ h: el.getBoundingClientRect().height, rola: el.scrollWidth > el.clientWidth }));
    expect(faixa.h).toBeLessThan(60);          // uma linha só
    expect(faixa.rola).toBe(true);             // rola na horizontal em vez de quebrar
    await page.screenshot({ path: 'test-results/pedidos-liberado-celular.png', fullPage: false });
  });
});

test.describe('Pedidos: impressão A4 paisagem', () => {
  test('Imprimir abre a folha do estilo zebra suave e só ela aparece no modo de impressão', async ({ page }) => {
    await simularApi(page);
    await page.addInitScript(() => { window.print = () => { window.__imprimiu = (window.__imprimiu || 0) + 1; }; });
    await page.goto('/pedidos');
    await page.getByRole('button', { name: 'Imprimir a lista de pedidos' }).click();
    await expect.poll(() => page.evaluate(() => window.__imprimiu || 0)).toBe(1);

    // na tela a folha fica escondida
    await expect(page.locator('.folha-impressao')).toBeHidden();
    await page.emulateMedia({ media: 'print' });
    await expect(page.locator('.folha-impressao')).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Filtros rápidos' })).toBeHidden();
    await expect(page.locator('.folha-faixa')).toContainText(/PEDIDOS - .* \d{4} - POR ORDEM DE ENTREGA/);

    const folha = page.locator('.folha-impressao');
    await expect(folha.locator('.folha-tabela tbody tr')).toHaveCount(Number(process.env.PEDIDOS_EXTRAS || 0) + 5);
    await expect(folha.locator('.folha-ent-liberado').first()).toHaveText('LIBERADO');
    await expect(folha.locator('.folha-ent-atrasado').first()).toBeVisible();
    await expect(folha.locator('tr.folha-entregue')).toHaveCount(1);
    // liberados primeiro, entregue por último
    const clientes = await folha.locator('.folha-cli').allInnerTexts();
    await expect(folha.locator('.folha-tabela tbody tr').first().locator('td').nth(4)).toHaveText('LIBERADO');
    expect(clientes[clientes.length - 1]).toBe('Cliente Entregue');
    await expect(folha.locator('.folha-totais')).toContainText('TOTAL GERAL');

    if (process.env.PDF_SAIDA) await page.pdf({ path: process.env.PDF_SAIDA, preferCSSPageSize: true, printBackground: true });
  });

  test('a impressão respeita o filtro rápido e a busca da tela', async ({ page }) => {
    await simularApi(page);
    await page.addInitScript(() => { window.print = () => {}; });
    await page.goto('/pedidos');
    await page.getByRole('button', { name: /^Liberados/ }).click();
    await page.getByRole('button', { name: 'Imprimir a lista de pedidos' }).click();
    await expect(page.locator('.folha-faixa')).toContainText('LIBERADOS PELA FÁBRICA');
    const liberados = 1 + Math.ceil(Number(process.env.PEDIDOS_EXTRAS || 0) / 7);
    await expect(page.locator('.folha-tabela tbody tr')).toHaveCount(liberados);
  });
});

test.describe('Pedidos: liberado pela fábrica (visualizador)', () => {
  test('botões Liberar e quadrinho ficam apagados', async ({ page }) => {
    await simularApi(page, { nivel: 'visualizador' });
    await page.goto('/pedidos');
    const alvo = linhas(page).filter({ hasText: 'Cliente Atrasado' });
    await expect(alvo.getByRole('button', { name: /como liberado pela fábrica/ })).toBeDisabled();
    await expect(alvo.getByRole('checkbox', { name: /entregue/ })).toBeDisabled();
  });
});
