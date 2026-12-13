// =====================================================
// Utilitários da Página de Pedidos
// v1.0.1 - Usando formatters centralizados
// =====================================================

// Re-exporta funções centralizadas para manter compatibilidade
export { formatCurrency, formatNumber, formatDate } from '../../lib/formatters';

export const MESES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

// Verifica se é mês atual
export const isCurrentMonth = (mes, ano) => {
  const hoje = new Date();
  return mes === hoje.getMonth() + 1 && ano === hoje.getFullYear();
};

// Verifica se pedido está atrasado
export const isAtrasado = (pedido) => {
  if (pedido.entregue || !pedido.data_entrega) return false;
  const hoje = new Date(new Date().toDateString());
  return new Date(pedido.data_entrega) < hoje;
};

// Dia (AAAA-MM-DD) de um campo DATE da API, sem deslocar por fuso
export const diaISO = (valor) => {
  if (!valor) return null;
  if (typeof valor === 'string') return valor.slice(0, 10);
  const d = new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
};

const MS_DIA = 86400000;

// Dias entre hoje e a entrega combinada (negativo = vencida)
export const diasParaEntrega = (pedido, hoje = new Date()) => {
  const entrega = diaISO(pedido.data_entrega);
  if (!entrega) return null;
  const h = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  return Math.round((Date.parse(entrega) - Date.parse(h)) / MS_DIA);
};

// "Liberado" = a fábrica liberou o pedido para entrega e ele ainda não foi entregue
export const isLiberado = (pedido) => !pedido.entregue && !!pedido.liberado_em;

// Estado da coluna Entrega: entregue | liberado | atrasado | logo (vence em até 2 dias) | normal
export const estadoEntrega = (pedido, hoje = new Date()) => {
  if (pedido.entregue) return 'entregue';
  if (pedido.liberado_em) return 'liberado';
  const dias = diasParaEntrega(pedido, hoje);
  if (dias === null) return 'normal';
  if (dias < 0) return 'atrasado';
  if (dias <= 2) return 'logo';
  return 'normal';
};

// Calcula total do pedido baseado nos itens
export const calcularTotalPedido = (itens, produtos) => {
  return itens.reduce((total, item) => {
    if (!item.produto_id || !item.quantidade_caixas || !item.preco_unitario) return total;
    const produto = produtos.find(p => p.id === parseInt(item.produto_id));
    if (!produto) return total;
    const peso = parseFloat(produto.peso_caixa_kg) * parseInt(item.quantidade_caixas);
    return total + (peso * parseFloat(item.preco_unitario));
  }, 0);
};
