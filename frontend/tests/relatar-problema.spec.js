// =====================================================
// Botão "Relatar problema" no menu do usuário
// API simulada; rode com o app no ar na porta 3000.
// =====================================================
const path = require('path');
const { pathToFileURL } = require('url');
const { test, expect } = require('@playwright/test');

async function simular(page, { ligado = true, envio = 201, lista = [] } = {}) {
  const usuario = { id: 7, nome: 'Wilson Teste', email: 'wilson@example.com', nivel: 'vendedor', is_vendedor: true, pode_visualizar_todos: true };
  await page.addInitScript((chave) => localStorage.setItem(chave, 'true'), `quatrelati_tour_completed_${usuario.id}`);
  const estado = { enviados: [], listagens: 0 };
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const caminho = new URL(req.url()).pathname.replace(/^\/api/, '');
    const json = (corpo, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(corpo) });
    if (caminho.startsWith('/auth/cabecalho/') && /\.(js|css)$/.test(caminho)) {
      const { respostaDoComponente } = await import(pathToFileURL(path.join(__dirname, '../../backend/node_modules/@bureau/auth-rp/dist/index.js')).href);
      const r = respostaDoComponente(caminho.endsWith('.js') ? 'js' : 'css');
      return route.fulfill({ status: 200, contentType: caminho.endsWith('.js') ? 'application/javascript' : 'text/css', body: r.corpo });
    }
    if (caminho === '/auth/cabecalho/apps') return json({ disponivel: true, apps: [] });
    if (caminho === '/auth/me') return json({ user: usuario });
    if (caminho.startsWith('/relatos')) {
      // Desligado no backend: todas as rotas de relatos dão 404
      if (!ligado) return json({ error: 'Rota não encontrada' }, 404);
      if (caminho === '/relatos/estado') return json({ ativo: true });
      if (req.method() === 'POST') {
        estado.enviados.push(req.postDataJSON());
        if (envio === 201) return json({ id: 'rel-1' }, 201);
        return json({ error: 'Não foi possível enviar agora. Tente de novo.', motivo: 'indisponivel' }, envio);
      }
      estado.listagens++;
      return json(lista);
    }
    if (caminho === '/intercom/mini') return json({ ativo: false, url: null, origem: null });
    if (caminho === '/pedidos') return json({ pedidos: [], totais: {}, pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } });
    if (caminho === '/clientes') return json({ clientes: [] });
    if (caminho === '/produtos') return json({ produtos: [] });
    return json({});
  });
  return estado;
}

// O anunciador de rota do Next e o toast também têm role alert/status: procura dentro do formulário
const formulario = (page) => page.getByRole('form', { name: 'Relatar problema' });
const abrirMenu = (page) => page.locator('aside').getByRole('button', { name: /Menu do usuário/ }).click();

test.describe('Relatar problema', () => {
  test('desligado (backend sem RELATOS_TOKEN): o item não aparece no menu', async ({ page }) => {
    await simular(page, { ligado: false });
    await page.goto('/pedidos');
    await abrirMenu(page);
    await expect(page.getByRole('menuitem', { name: /Modo Escuro/ })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Relatar problema/ })).toHaveCount(0);
  });

  test('ligado: abre o modal, envia título e descrição com o contexto e limpa o formulário', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Relatar problema/ }).click();

    await expect(page.getByRole('heading', { name: 'Relatar problema' })).toBeVisible();
    await expect(page.getByText('Você ainda não relatou nenhum problema.')).toBeVisible();
    await page.getByLabel('Título').fill('PDF do pedido sai em branco');
    await page.getByLabel('Descrição').fill('Cliquei em baixar e o arquivo veio vazio.');
    if (process.env.CAPTURA) await page.screenshot({ path: process.env.CAPTURA });
    await page.getByRole('button', { name: 'Enviar relato' }).click();

    await expect(formulario(page).getByRole('status')).toContainText('Recebemos seu relato');
    expect(estado.enviados).toHaveLength(1);
    const enviado = estado.enviados[0];
    expect(enviado.titulo).toBe('PDF do pedido sai em branco');
    expect(enviado.descricao).toBe('Cliquei em baixar e o arquivo veio vazio.');
    expect(enviado.contexto.url).toContain('/pedidos');
    expect(enviado.contexto.navegador).toBeTruthy();
    // A identidade é do servidor: o navegador não manda relator nem sub
    expect(enviado.relator).toBeUndefined();
    expect(enviado.sub).toBeUndefined();
    await expect(page.getByLabel('Título')).toHaveValue('');
    // Depois do envio, a lista é recarregada
    expect(estado.listagens).toBeGreaterThanOrEqual(2);
  });

  test('campos vazios não chegam ao backend', async ({ page }) => {
    const estado = await simular(page);
    await page.goto('/pedidos');
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Relatar problema/ }).click();
    await page.getByLabel('Título').fill('Só o título');
    await page.getByRole('button', { name: 'Enviar relato' }).click();
    await expect(formulario(page).getByRole('alert')).toContainText('Preencha o título e a descrição');
    expect(estado.enviados).toHaveLength(0);
  });

  test('falha no envio mostra o erro e mantém o texto para tentar de novo', async ({ page }) => {
    await simular(page, { envio: 502 });
    await page.goto('/pedidos');
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Relatar problema/ }).click();
    await page.getByLabel('Título').fill('Tela travou');
    await page.getByLabel('Descrição').fill('Ao salvar o cliente.');
    await page.getByRole('button', { name: 'Enviar relato' }).click();
    await expect(formulario(page).getByRole('alert')).toContainText('Não foi possível enviar agora');
    await expect(page.getByLabel('Título')).toHaveValue('Tela travou');
    await expect(page.getByLabel('Descrição')).toHaveValue('Ao salvar o cliente.');
  });

  test('mostra os relatos anteriores com estado, resposta e link da tarefa', async ({ page }) => {
    await simular(page, {
      lista: [
        { id: 'r1', criado_em: '2026-12-19T10:00:00-03:00', resumo: 'PDF em branco', estado: 'tarefa', tarefa: { id: 't1', url: 'https://app.clickup.com/t/t1' } },
        { id: 'r2', criado_em: '2026-12-18T09:00:00-03:00', resumo: 'Filtro de data', estado: 'respondido', resposta: 'Corrigido na 1.9.3.' },
      ],
    });
    await page.goto('/pedidos');
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Relatar problema/ }).click();
    const lista = page.getByRole('region', { name: 'Seus relatos' });
    await expect(lista.getByText('PDF em branco')).toBeVisible();
    await expect(lista.getByText('Virou tarefa')).toBeVisible();
    await expect(lista.getByRole('link', { name: /Ver tarefa/ })).toHaveAttribute('href', 'https://app.clickup.com/t/t1');
    await expect(lista.getByText('Respondido')).toBeVisible();
    await expect(lista.getByText('Corrigido na 1.9.3.')).toBeVisible();
  });

  test('modo escuro: o modal abre com o tema escuro', async ({ page }) => {
    await simular(page);
    await page.goto('/pedidos');
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Modo Escuro/ }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await abrirMenu(page);
    await page.getByRole('menuitem', { name: /Relatar problema/ }).click();
    await expect(page.getByRole('heading', { name: 'Relatar problema' })).toBeVisible();
    if (process.env.CAPTURA_ESCURO) await page.screenshot({ path: process.env.CAPTURA_ESCURO });
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Relatar problema' })).toHaveCount(0);
  });
});
