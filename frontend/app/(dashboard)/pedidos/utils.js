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

// Filtro rápido da lista: Todos · A liberar · Liberados · Atrasados · Entregues
export function passaFiltroRapido(pedido, filtro) {
  switch (filtro) {
    case 'aliberar':
      return !pedido.entregue && !pedido.liberado_em;
    case 'liberados':
      return !pedido.entregue && !!pedido.liberado_em;
    case 'atrasados':
      return estadoEntrega(pedido) === 'atrasado';
    case 'entregues':
      return !!pedido.entregue;
    default:
      return true;
  }
}

// Busca de texto e filtro rápido: a mesma regra serve à tabela e à impressão
export function filtrarPedidos(pedidos, busca, filtro = 'todos') {
  const termo = busca && busca.trim() ? busca.toLowerCase() : '';
  return pedidos.filter((p) => {
    if (!passaFiltroRapido(p, filtro)) return false;
    if (!termo) return true;
    return (
      p.numero_pedido?.toLowerCase().includes(termo) ||
      p.cliente_nome?.toLowerCase().includes(termo) ||
      p.produto_nome?.toLowerCase().includes(termo) ||
      p.vendedor_nome?.toLowerCase().includes(termo) ||
      p.nf?.toLowerCase().includes(termo)
    );
  });
}

// Ordem da entrega: liberados primeiro, depois pela data combinada, entregues no fim
export function chaveEntrega(p) {
  const dia = diaISO(p.data_entrega);
  const t = dia ? Date.parse(dia) : 9e12;
  if (p.entregue) return 1e15 + t;
  if (p.liberado_em) return -1e15 + t;
  return t;
}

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
