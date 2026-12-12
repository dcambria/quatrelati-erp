// =====================================================
// DataTable - tabelas do ERP (Pedidos, Clientes, Atividades)
// API toda simulada via page.route: não precisa de credenciais
// nem de backend. Rode com `npm run dev` ativo na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

const USUARIO = {
  id: 1, nome: 'Daniel Teste', email: 'daniel@example.com', nivel: 'superadmin', is_vendedor: true,
};

const APPS_DA_PESSOA = {
  disponivel: true,
  apps: [
    { client_id: 'quatrelati-erp', nome: 'ERP Quatrelati', destino: 'https://erp.laticinioquatrelati.com.br', tem_logo: false, atual: true },
    { client_id: 'bit-crm', nome: 'Bit CRM', destino: 'https://crm.bureau-it.com', tem_logo: false, atual: false },
  ],
};

const PEDIDOS = [
  { id: 1, numero_pedido: '2041', data_pedido: '2026-12-10', cliente_nome: 'Mercado São Jorge', vendedor_nome: 'Marcos', nf: '48211',
    peso_kg: 1240, quantidade_caixas: 62, preco_unitario: 38.4, total: 47616, data_entrega: '2099-12-12', entregue: false,
    itens: [{ produto_nome: 'Muçarela 4 kg', quantidade_caixas: 62, peso_kg: 1240, preco_unitario: 38.4, subtotal: 47616 }] },
  { id: 2, numero_pedido: '2040', data_pedido: '2026-12-09', cliente_nome: 'Padaria Bela Vista', vendedor_nome: 'Marcos', nf: '48198',
    peso_kg: 320, quantidade_caixas: 16, preco_unitario: 41.1, total: 13152, data_entrega: '2020-01-01', entregue: false, itens: [] },
  { id: 3, numero_pedido: '2039', data_pedido: '2026-12-09', cliente_nome: 'Empório do Queijo', vendedor_nome: 'Camila', nf: '48190',
    peso_kg: 860, quantidade_caixas: 43, preco_unitario: 39.75, total: 34185, data_entrega: '2026-12-10', entregue: true, itens: [] },
];

const CLIENTES = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1, nome: `Cliente ${String(i + 1).padStart(2, '0')}`, cidade: 'Campinas', estado: 'SP', contato_nome: 'Fulano',
  telefone: '(19) 3254-8811', email: `c${i + 1}@example.com`, vendedor_id: 1, vendedor_nome: 'Marcos', total_pedidos: i, valor_total_pedidos: i * 1000, ativo: true,
}));

const LOGS = [
  { id: 1, action: 'criar', user_nome: 'Marcos', user_nivel: 'admin', entity: 'pedido', entity_id: 5, entity_name: 'PED-1', ip_address: '1.1.1.1', created_at: '2026-12-12T12:00:00Z' },
];
const ERROS = [
  { id: 1, error_type: 'ValidationError', error_message: 'CNPJ inválido', method: 'POST', endpoint: '/api/clientes', user_nome: 'Camila', ip_address: '2.2.2.2', created_at: '2026-12-12T12:00:00Z' },
];

async function simularApi(page, { demora = 0, vazio = false } = {}) {
  // Dispensa o tour guiado, que cobre a tela no primeiro acesso
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${USUARIO.id}`);
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());
    const caminho = url.pathname.replace(/^\/api/, '');
    const json = (corpo) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
    if (demora) await new Promise((r) => setTimeout(r, demora));
    if (caminho === '/auth/cabecalho/cabecalho.js') {
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: respostaDoComponente('js').corpo });
    }
    if (caminho === '/auth/cabecalho/cabecalho.css') {
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      return route.fulfill({ status: 200, contentType: 'text/css', body: respostaDoComponente('css').corpo });
    }
    if (caminho === '/auth/cabecalho/apps') return json(APPS_DA_PESSOA);
    if (caminho === '/auth/me') return json({ user: USUARIO });
    if (caminho === '/pedidos') return json({ pedidos: vazio ? [] : PEDIDOS, totais: { total_pedidos: 3, total_caixas: 121, total_kg: 2420, total_valor: 94953 } });
    if (caminho === '/clientes') return json({ clientes: vazio ? [] : CLIENTES });
    if (caminho === '/usuarios') return json({ usuarios: [USUARIO] });
    if (caminho === '/produtos') return json({ produtos: [] });
    if (caminho === '/logs') return json({ logs: LOGS, pagination: { page: 1, limit: 50, total: 120, totalPages: 3 } });
    if (caminho === '/logs/errors') return json({ errors: ERROS, pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } });
    if (caminho === '/logs/export') return route.fulfill({ status: 200, contentType: 'text/csv', body: 'a,b\r\n1,2\r\n' });
    if (caminho.startsWith('/logs/')) return json({ usuarios: [], acoes: [], entidades: [], tipos: [], total: 0, porUsuario: [], porAcao: [], porDia: [], porTipo: [], porEndpoint: [] });
    return json({});
  });
}

test.describe('DataTable: Pedidos', () => {
  test.beforeEach(async ({ page }) => simularApi(page));

  test('cabeçalho único, ordenação por teclado com aria-sort e barra de contagem', async ({ page }) => {
    await page.goto('/pedidos');
    const tabela = page.getByRole('table', { name: /Lista de pedidos/i });
    await expect(tabela).toBeVisible();
    await expect(page.getByText(/3\s+pedidos/).first()).toBeVisible();

    const total = tabela.getByRole('button', { name: /^Total/ });
    await total.focus();
    await page.keyboard.press('Enter');
    await expect(tabela.locator('th[aria-sort="ascending"]')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(tabela.locator('th[aria-sort="descending"]')).toHaveCount(1);

    // sem linha-espaçador vazia: toda <tr> do corpo tem conteúdo
    const vazias = await tabela.locator('tbody tr').evaluateAll((trs) => trs.filter((tr) => !tr.textContent.trim() && !tr.querySelector('input,button')).length);
    expect(vazias).toBe(0);
  });

  test('seleção em lote mostra a barra "N selecionados" e limpa', async ({ page }) => {
    await page.goto('/pedidos');
    const tabela = page.getByRole('table', { name: /Lista de pedidos/i });
    await tabela.getByRole('checkbox', { name: 'Selecionar linha' }).first().check();
    await expect(page.getByText('1 selecionado')).toBeVisible();
    await page.getByRole('button', { name: 'Limpar' }).click();
    await expect(page.getByText('1 selecionado')).toHaveCount(0);
  });

  test('expande os produtos do pedido', async ({ page }) => {
    await page.goto('/pedidos');
    await page.getByRole('button', { name: 'Expandir itens' }).first().click();
    await expect(page.getByText('Muçarela 4 kg')).toBeVisible();
  });

  test('exporta CSV dos pedidos', async ({ page }) => {
    await page.goto('/pedidos');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Exportar CSV' }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^pedidos-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  test('abaixo de 768 px vira cartões', async ({ page }) => {
    await page.setViewportSize({ width: 767, height: 900 });
    await page.goto('/pedidos');
    await expect(page.getByRole('table')).toBeHidden();
    await expect(page.getByText('Mercado São Jorge').last()).toBeVisible();
  });
});

test.describe('DataTable: estados', () => {
  test('estado vazio', async ({ page }) => {
    await simularApi(page, { vazio: true });
    await page.goto('/pedidos');
    await expect(page.getByText(/Nenhum pedido neste período/).first()).toBeVisible();
  });

  test('skeleton enquanto carrega', async ({ page }) => {
    await simularApi(page, { demora: 1500 });
    await page.goto('/pedidos');
    await expect(page.getByRole('table', { name: /Lista de pedidos/i })).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('.skeleton-quatrelati').first()).toBeVisible();
  });
});

test.describe('DataTable: Clientes', () => {
  test.beforeEach(async ({ page }) => simularApi(page));

  test('uma única tabela, ordenação e limite de 10 na seleção', async ({ page }) => {
    await page.goto('/clientes');
    const tabela = page.getByRole('table', { name: /Lista de clientes/i });
    await expect(tabela).toBeVisible();
    // cabeçalho e corpo na mesma <table>
    await expect(page.locator('table')).toHaveCount(1);

    await tabela.getByRole('button', { name: /^Cliente/ }).click();
    await expect(tabela.locator('th[aria-sort]').filter({ hasText: 'Cliente' })).toHaveAttribute('aria-sort', /ascending|descending/);

    await tabela.getByRole('checkbox', { name: /Selecionar todos/ }).check();
    await expect(page.getByText('10 selecionados')).toBeVisible();
    await expect(page.getByRole('button', { name: /Criar Rota no Google Maps/ })).toBeVisible();
  });
});

test.describe('DataTable: Atividades', () => {
  test.beforeEach(async ({ page }) => simularApi(page));

  test('log mostra o total do servidor e exporta o log completo', async ({ page }) => {
    await page.goto('/atividades');
    await expect(page.getByRole('table', { name: /Log de atividades/i })).toBeVisible();
    await expect(page.getByText(/120\s+registros/).first()).toBeVisible();
    const [req] = await Promise.all([
      page.waitForRequest((r) => r.url().includes('/api/logs/export')),
      page.getByRole('button', { name: /Exportar log completo/ }).click(),
    ]);
    expect(req.method()).toBe('GET');
  });

  test('aba de erros usa o mesmo componente', async ({ page }) => {
    await page.goto('/atividades');
    await page.getByRole('button', { name: /Erros/ }).first().click();
    await expect(page.getByRole('table', { name: /Log de erros/i })).toBeVisible();
    await expect(page.getByRole('table', { name: /Log de erros/i }).getByText('CNPJ inválido')).toBeVisible();
  });
});

test.describe('Lançador de apps', () => {
  test('o cabeçalho mostra "Seus apps" e abre a lista da pessoa', async ({ page }) => {
    await simularApi(page);
    await page.goto('/pedidos');
    const lancador = page.locator('bit-lancador').first();
    await expect(lancador).toBeAttached();
    await lancador.getByRole('button').first().click();
    await expect(page.getByText('Bit CRM').first()).toBeVisible();
    await page.screenshot({ path: 'test-results/lancador-aberto.png' });
  });
});
