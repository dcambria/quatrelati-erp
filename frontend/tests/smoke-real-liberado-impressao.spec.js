// =====================================================
// Smoke REAL: liberar pedido e imprimir a folha, sem nenhuma simulação
// Frontend real -> backend real -> Postgres real. Só o login é trocado por um cookie
// (backend/tests/smoke/servidor-smoke.js). Rode por backend/tests/smoke/rodar-smoke.sh.
// =====================================================
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { Pool } = require('../../backend/node_modules/pg');

const ADMIN = 9001, VENDEDOR = 9002, VISUALIZADOR = 9003;
const WEB = 'http://localhost:3000';
const banco = new Pool({ connectionString: process.env.SMOKE_DATABASE_URL });
const q = (sql, params) => banco.query(sql, params).then((r) => r.rows);

const linhas = (page) => page.getByRole('table', { name: /Lista de pedidos/i }).locator('tbody tr');
const linhaDe = (page, numero) => linhas(page).filter({ hasText: numero });

async function entrarComo(context, page, usuarioId) {
  await context.clearCookies();
  await context.addCookies([{ name: 'smoke_usuario', value: String(usuarioId), url: WEB }]);
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuarioId}`);
}

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  // Pedidos novos no mês corrente, com datas de entrega atrasada, próxima e folgada
  const [cliente] = await q('SELECT id FROM clientes ORDER BY id LIMIT 1');
  const [produto] = await q('SELECT id, peso_caixa_kg FROM produtos ORDER BY id LIMIT 1');
  const entregas = [-3, -2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8];
  await q("DELETE FROM pedidos WHERE numero_pedido LIKE 'S0%'"); // idempotente: o Playwright repete o beforeAll nas tentativas
  for (let i = 0; i < entregas.length; i++) {
    await q(
      `INSERT INTO pedidos (data_pedido, cliente_id, numero_pedido, data_entrega, produto_id, quantidade_caixas, peso_kg, preco_unitario, total)
       VALUES (CURRENT_DATE, $1, $2, CURRENT_DATE + $3::int, $4, 100, 1000, 20, 20000)`,
      [cliente.id, `S${String(i + 1).padStart(4, '0')}`, entregas[i], produto.id]);
  }
});

test.afterAll(async () => { await banco.end(); });

test('vendedor libera um pedido: aparece LIBERADO, o banco guarda quem e quando, a data fica, o log registra', async ({ page, context }) => {
  await entrarComo(context, page, VENDEDOR);
  await page.goto('/pedidos');
  await expect(linhaDe(page, 'S0001')).toBeVisible();
  const [antes] = await q("SELECT data_entrega::text AS d, liberado_em FROM pedidos WHERE numero_pedido = 'S0001'");
  expect(antes.liberado_em).toBeNull();

  await linhaDe(page, 'S0001').getByRole('button', { name: /como liberado pela fábrica/ }).click();
  await expect(linhaDe(page, 'S0001').getByText('LIBERADO', { exact: true })).toBeVisible();

  const [depois] = await q("SELECT data_entrega::text AS d, liberado_em, liberado_por FROM pedidos WHERE numero_pedido = 'S0001'");
  expect(depois.liberado_em).not.toBeNull();
  expect(depois.liberado_por).toBe(VENDEDOR);
  expect(depois.d).toBe(antes.d); // a data combinada continua guardada
  // o log é gravado depois da resposta, então espera um instante
  await expect.poll(async () => (await q("SELECT action, entity, user_id FROM activity_logs ORDER BY id DESC LIMIT 5")).map((l) => l.action))
    .toContain('liberar');
  const [log] = await q("SELECT user_id, entity FROM activity_logs WHERE action = 'liberar' ORDER BY id DESC LIMIT 1");
  expect(log.user_id).toBe(VENDEDOR);
  expect(log.entity).toBe('pedido');

  // sobrevive ao recarregar e entra nos totais e no filtro
  await page.reload();
  await expect(linhaDe(page, 'S0001').getByText('LIBERADO', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Resumo dos pedidos')).toContainText(/1 de \d+/);
  await page.getByRole('button', { name: /^Liberados/ }).click();
  await expect(linhas(page)).toHaveCount(1);
});

test('desfazer devolve o pedido ao estado anterior no banco', async ({ page, context }) => {
  await entrarComo(context, page, VENDEDOR);
  await page.goto('/pedidos');
  await linhaDe(page, 'S0001').getByRole('button', { name: /Desfazer liberação/ }).click();
  await expect(linhaDe(page, 'S0001').getByText('LIBERADO', { exact: true })).toHaveCount(0);
  const [p] = await q("SELECT liberado_em, liberado_por FROM pedidos WHERE numero_pedido = 'S0001'");
  expect(p.liberado_em).toBeNull();
  expect(p.liberado_por).toBeNull();
});

test('visualizador não libera: botão apagado e a rota responde 403, sem mexer no banco', async ({ page, context }) => {
  await entrarComo(context, page, VISUALIZADOR);
  await page.goto('/pedidos');
  await expect(linhaDe(page, 'S0002')).toBeVisible();
  await expect(linhaDe(page, 'S0002').getByRole('button', { name: /como liberado pela fábrica/ })).toBeDisabled();
  const [{ id }] = await q("SELECT id FROM pedidos WHERE numero_pedido = 'S0002'");
  const r = await page.request.patch(`${WEB}/api/pedidos/${id}/liberar`);
  expect(r.status()).toBe(403);
  const [p] = await q("SELECT liberado_em FROM pedidos WHERE numero_pedido = 'S0002'");
  expect(p.liberado_em).toBeNull();
});

test('sem login a rota responde 401', async ({ page, context }) => {
  await context.clearCookies();
  const r = await page.request.patch(`${WEB}/api/pedidos/1/liberar`);
  expect(r.status()).toBe(401);
});

test('admin entrega um pedido pelo quadrinho: fica entregue e liberado no banco', async ({ page, context }) => {
  await entrarComo(context, page, ADMIN);
  await page.goto('/pedidos');
  await linhaDe(page, 'S0003').getByRole('checkbox', { name: /entregue/ }).click();
  await expect.poll(async () => (await q("SELECT entregue FROM pedidos WHERE numero_pedido = 'S0003'"))[0].entregue).toBe(true);
  const [p] = await q("SELECT liberado_em FROM pedidos WHERE numero_pedido = 'S0003'");
  expect(p.liberado_em).not.toBeNull();
});

test('imprimir gera uma folha A4 paisagem com LIBERADO, liberados primeiro e entregue por último', async ({ page, context }) => {
  await entrarComo(context, page, VENDEDOR);
  await page.addInitScript(() => { window.print = () => { window.__imprimiu = (window.__imprimiu || 0) + 1; }; });
  await page.goto('/pedidos');
  await linhaDe(page, 'S0004').getByRole('button', { name: /como liberado pela fábrica/ }).click();
  await expect(linhaDe(page, 'S0004').getByText('LIBERADO', { exact: true })).toBeVisible();
  await linhaDe(page, 'S0005').getByRole('button', { name: /como liberado pela fábrica/ }).click();
  await expect(linhaDe(page, 'S0005').getByText('LIBERADO', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Imprimir a lista de pedidos' }).click();
  await expect.poll(() => page.evaluate(() => window.__imprimiu || 0)).toBe(1);
  await page.emulateMedia({ media: 'print' });
  const folha = page.locator('.folha-impressao');
  await expect(folha).toBeVisible();
  await expect(folha.locator('.folha-ent-liberado').first()).toHaveText('LIBERADO');
  await expect(folha.locator('tr.folha-entregue')).toHaveCount(1);
  await expect(folha.locator('.folha-totais')).toContainText('TOTAL GERAL');

  const pdf = path.join(os.tmpdir(), 'smoke-folha-pedidos.pdf');
  await page.pdf({ path: pdf, preferCSSPageSize: true, printBackground: true });
  const info = execFileSync('pdfinfo', [pdf]).toString();
  expect(info).toMatch(/Page size:\s+84[12](\.\d+)? x 59[45](\.\d+)? pts/); // A4 em paisagem: largura maior que a altura
  expect(Number(/Pages:\s+(\d+)/.exec(info)[1])).toBeGreaterThanOrEqual(1);
  const texto = execFileSync('pdftotext', ['-layout', pdf, '-']).toString();
  expect(texto).toContain('LIBERADO');
  expect(texto).toContain('TOTAL GERAL');
  expect(texto).toContain('S0004');
  expect(texto).toContain('S0012'); // os doze pedidos novos estão na folha
  // liberados vêm antes dos não liberados; o entregue (S0003) fecha a lista
  expect(texto.indexOf('S0004')).toBeLessThan(texto.indexOf('S0006'));
  expect(texto.indexOf('S0006')).toBeLessThan(texto.indexOf('S0003'));
  fs.copyFileSync(pdf, process.env.SMOKE_PDF || path.join(os.tmpdir(), 'smoke-folha-pedidos-ultimo.pdf'));
});
