// =====================================================
// Componente de Tabela de Pedidos
// v2.1.0 - Marcação "liberado pela fábrica": colunas Entrega (LIBERADO centralizado,
// vencida em vermelho, a vencer em âmbar), Liberar e Entregue, linha entregue em
// ouro e cartão compacto no celular
// v2.0.0 - Migrada para o DataTable único (cabeçalho, ordenação,
// seleção, CSV e cartões no celular saem do componente base)
// =====================================================

'use client';

import React from 'react';
import {
  Check,
  Edit2,
  Trash2,
  FileText,
  Package,
  Ban,
  RotateCcw,
  FileCheck,
} from 'lucide-react';
import DataTable, { StatusBadge } from '../../../components/ui/DataTable';
import Gravatar from '../../../components/ui/Gravatar';
import IconeProduto from './IconeProduto';
import { formatCurrency, formatNumber, formatDate, isAtrasado, estadoEntrega, diaISO } from '../utils';

// Status do pedido: rótulo e tom do selo
function statusDoPedido(pedido, isOrcamento) {
  if (pedido.cancelado === true) return { rotulo: 'Cancelado', tom: 'neutral', ordem: 3 };
  if (isOrcamento) return { rotulo: 'Orçamento', tom: 'purple', ordem: 4 };
  if (pedido.entregue) return { rotulo: 'Entregue', tom: 'success', ordem: 2 };
  if (pedido.liberado_em) return { rotulo: 'Liberado', tom: 'success', ordem: 0 };
  if (isAtrasado(pedido)) return { rotulo: 'Atrasado', tom: 'danger', ordem: 0 };
  return { rotulo: 'Pendente', tom: 'warning', ordem: 1 };
}

const TEXTO_POR_ABA = {
  pedidos: { singular: 'pedido', plural: 'pedidos', arquivo: 'pedidos' },
  orcamentos: { singular: 'orçamento', plural: 'orçamentos', arquivo: 'orcamentos' },
  cancelados: { singular: 'item cancelado', plural: 'itens cancelados', arquivo: 'cancelados' },
};

export default function TabelaPedidos({
  pedidos,
  busca,
  loading = false,
  canEdit,
  canLiberar = false,
  filtroRapido = 'todos',
  isSuperAdmin = false,
  isOrcamento = false,
  isCancelados = false,
  onView,
  onEdit,
  onDelete,
  onCancelar,
  onReativar,
  onConverterOrcamento,
  onMarcarEntregue,
  onReverterEntrega,
  onLiberar,
  onDesfazerLiberacao,
  onBaixarPDF,
}) {
  const aba = isCancelados ? 'cancelados' : isOrcamento ? 'orcamentos' : 'pedidos';
  const textos = TEXTO_POR_ABA[aba];

  // Filtra pela busca (a ordenação é do DataTable)
  const pedidosFiltrados = pedidos.filter((pedido) => {
    if (!passaFiltroRapido(pedido, filtroRapido)) return false;
    if (!busca || !busca.trim()) return true;
    const termo = busca.toLowerCase();
    return (
      pedido.numero_pedido?.toLowerCase().includes(termo) ||
      pedido.cliente_nome?.toLowerCase().includes(termo) ||
      pedido.produto_nome?.toLowerCase().includes(termo) ||
      pedido.vendedor_nome?.toLowerCase().includes(termo) ||
      pedido.nf?.toLowerCase().includes(termo)
    );
  });

  const numero = (v) => parseFloat(v) || 0;
  const data = (v) => (v ? new Date(v) : new Date(0));

  // Ações por linha (variam conforme a aba e o nível do usuário)
  const renderAcoes = (pedido) => {
    const cancelado = pedido.cancelado === true;
    return (
      <div className="flex items-center justify-end gap-1">
        {cancelado ? (
          <>
            {canEdit && onReativar && (
              <ActionButton icon={RotateCcw} tooltip="Reativar pedido" color="green" onClick={() => onReativar(pedido.id)} />
            )}
            {isSuperAdmin && onDelete && (
              <ActionButton icon={Trash2} tooltip="Excluir definitivamente" color="red" onClick={() => onDelete(pedido)} />
            )}
          </>
        ) : isOrcamento ? (
          <>
            {canEdit && onConverterOrcamento && (
              <ActionButton icon={FileCheck} tooltip="Converter em Pedido" color="green" onClick={() => onConverterOrcamento(pedido.id)} />
            )}
            {canEdit && <ActionButton icon={Edit2} tooltip="Editar" color="blue" onClick={() => onEdit(pedido)} />}
            {isSuperAdmin && onDelete && (
              <ActionButton icon={Trash2} tooltip="Excluir" color="red" onClick={() => onDelete(pedido)} />
            )}
          </>
        ) : (
          <>
            <ActionButton icon={FileText} tooltip="Baixar PDF" color="purple" onClick={() => onBaixarPDF(pedido)} />
            {canEdit && (
              <>
                <ActionButton icon={Edit2} tooltip="Editar" color="blue" onClick={() => onEdit(pedido)} />
                {onCancelar && <ActionButton icon={Ban} tooltip="Cancelar pedido" color="amber" onClick={() => onCancelar(pedido)} />}
                {isSuperAdmin && onDelete && (
                  <ActionButton icon={Trash2} tooltip="Excluir definitivamente" color="red" onClick={() => onDelete(pedido)} />
                )}
              </>
            )}
          </>
        )}
      </div>
    );
  };

  // Aba de pedidos: entrega, liberação e entregue. Orçamentos e cancelados seguem com o status.
  const fluxo = !isOrcamento && !isCancelados;

  const colunas = [
    {
      key: 'numero_pedido',
      label: isCancelados ? 'Item' : isOrcamento ? 'Orçamento' : 'Pedido',
      sortable: true,
      sortValue: (p) => p.numero_pedido || '',
      exportValue: (p) => p.numero_pedido || '',
      render: (p) => {
        const cancelado = p.cancelado === true;
        return (
          <div className={`font-mono font-semibold ${cancelado ? 'text-gray-400 line-through' : isOrcamento ? 'text-purple-600 dark:text-purple-400' : 'text-gray-900 dark:text-white'}`}>
            {isOrcamento && !p.numero_pedido ? (
              <span className="flex items-center gap-1">
                <FileCheck className="w-3.5 h-3.5" />
                Orçamento
              </span>
            ) : (
              <>#{p.numero_pedido}</>
            )}
          </div>
        );
      },
    },
    {
      key: 'data_pedido',
      label: 'Data',
      ...(fluxo ? { className: 'hidden 2xl:table-cell', headerClassName: 'hidden 2xl:table-cell' } : {}),
      sortable: true,
      sortValue: (p) => data(p.data_pedido),
      exportValue: (p) => formatDate(p.data_pedido),
      render: (p) => <span className="text-gray-500 dark:text-gray-400">{formatDate(p.data_pedido)}</span>,
    },
    {
      key: 'cliente_nome',
      label: 'Cliente',
      sortable: true,
      sortValue: (p) => p.cliente_nome || '',
      cardFullWidth: true,
      render: (p) => (
        <div className="min-w-0 max-w-[260px]">
          <div className="font-medium text-gray-900 dark:text-white truncate" title={p.cliente_nome}>
            {p.cliente_nome}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-gray-400 mt-0.5">
            <Gravatar email={p.vendedor_email || ''} name={p.vendedor_nome || 'Vendedor'} size={16} className="rounded-full" />
            <span className="truncate">{p.vendedor_nome || '-'}</span>
          </div>
          {p.observacoes && (
            <div className="text-xs text-amber-600 dark:text-amber-400 italic truncate mt-0.5" title={p.observacoes}>
              Obs: {p.observacoes}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'vendedor_nome',
      label: 'Vendedor',
      exportOnly: true,
    },
    {
      key: 'nf',
      label: 'N.F.',
      exportOnly: fluxo,
      render: (p) => <span className="text-gray-500 dark:text-gray-400">{p.nf || '-'}</span>,
    },
    {
      key: 'peso_kg',
      label: 'Peso',
      numeric: true,
      sortable: true,
      sortValue: (p) => numero(p.peso_kg),
      exportValue: (p) => numero(p.peso_kg),
      render: (p) => `${formatNumber(p.peso_kg)} kg`,
    },
    {
      key: 'quantidade_caixas',
      label: 'Caixas',
      ...(fluxo ? { className: 'hidden 2xl:table-cell', headerClassName: 'hidden 2xl:table-cell' } : {}),
      numeric: true,
      sortable: true,
      sortValue: (p) => numero(p.quantidade_caixas),
      exportValue: (p) => numero(p.quantidade_caixas),
      render: (p) => formatNumber(p.quantidade_caixas),
    },
    {
      key: 'preco_unitario',
      label: 'R$ Unit. Méd.',
      exportOnly: fluxo,
      numeric: true,
      sortable: true,
      sortValue: (p) => numero(p.preco_unitario),
      exportValue: (p) => (p.preco_unitario ? numero(p.preco_unitario).toFixed(2) : ''),
      render: (p) => (p.preco_unitario ? numero(p.preco_unitario).toFixed(2) : '-'),
    },
    {
      key: 'total',
      label: 'Total',
      numeric: true,
      sortable: true,
      sortValue: (p) => numero(p.total),
      exportValue: (p) => numero(p.total).toFixed(2),
      render: (p) => <span className="font-semibold text-gray-900 dark:text-white">{formatCurrency(p.total)}</span>,
    },
    ...(fluxo
      ? [
          {
            key: 'data_entrega',
            label: 'Entrega',
            align: 'center',
            sortable: true,
            sortValue: (p) => ordemEntrega(p),
            exportValue: (p) => (p.liberado_em && !p.entregue ? `LIBERADO (previsto ${formatDate(p.data_entrega)})` : formatDate(p.data_entrega)),
            render: (p) => <CelulaEntrega pedido={p} />,
          },
          {
            key: 'liberado_em',
            label: 'Liberar',
            align: 'center',
            interactive: true,
            sortable: true,
            sortValue: (p) => (p.entregue ? 2 : p.liberado_em ? 0 : 1),
            exportValue: (p) => (p.liberado_em ? formatDate(p.liberado_em) : ''),
            render: (p) => (
              <BotaoLiberar pedido={p} permitido={canLiberar} onLiberar={onLiberar} onDesfazer={onDesfazerLiberacao} />
            ),
          },
          {
            key: 'entregue',
            label: 'Entregue',
            align: 'center',
            interactive: true,
            sortable: true,
            sortValue: (p) => (p.entregue ? 1 : 0),
            exportValue: (p) => (p.entregue ? 'Sim' : 'Não'),
            render: (p) => (
              <QuadroEntregue
                pedido={p}
                permitido={canEdit}
                onMarcar={onMarcarEntregue}
                onReverter={onReverterEntrega}
              />
            ),
          },
        ]
      : [
          {
            key: 'data_entrega',
            label: 'Entrega',
            align: 'center',
            sortable: true,
            sortValue: (p) => data(p.data_entrega),
            exportValue: (p) => formatDate(p.data_entrega),
            render: (p) => <span className="text-gray-500 dark:text-gray-400">{formatDate(p.data_entrega)}</span>,
          },
          {
            key: 'entregue',
            label: 'Status',
            align: 'center',
            sortable: true,
            sortValue: (p) => statusDoPedido(p, isOrcamento).ordem,
            exportValue: (p) => statusDoPedido(p, isOrcamento).rotulo,
            render: (p) => {
              const st = statusDoPedido(p, isOrcamento);
              return <StatusBadge tone={st.tom}>{st.rotulo}</StatusBadge>;
            },
          },
        ]),
    {
      key: 'acoes',
      label: 'Ações',
      align: 'right',
      actions: true,
      exportable: false,
      interactive: true,
      render: renderAcoes,
    },
  ];

  return (
    <DataTable
      ariaLabel={`Lista de ${textos.plural}`}
      columns={colunas}
      rows={pedidosFiltrados}
      rowKey={(p) => p.id}
      loading={loading}
      initialSort={fluxo ? { key: 'data_entrega', direction: 'asc' } : { key: 'numero_pedido', direction: 'asc' }}
      rowClassName={fluxo ? classeDaLinha : undefined}
      renderCard={fluxo ? (p) => (
        <CartaoPedido
          pedido={p}
          canEdit={canEdit}
          canLiberar={canLiberar}
          onLiberar={onLiberar}
          onDesfazerLiberacao={onDesfazerLiberacao}
          onMarcarEntregue={onMarcarEntregue}
          onReverterEntrega={onReverterEntrega}
        />
      ) : undefined}
      selectable
      onRowClick={onView}
      noun={{ singular: textos.singular, plural: textos.plural }}
      exportName={textos.arquivo}
      emptyMessage={
        busca
          ? `Nenhum ${textos.singular} encontrado para esta busca`
          : `Nenhum ${textos.singular} neste período`
      }
      isExpandable={(p) => p.cancelado !== true && p.itens && p.itens.length > 0}
      renderExpanded={(pedido) => (
      <div className="mx-3 my-3 rounded-lg bg-gradient-to-br from-gray-50 to-gray-100/50 dark:from-gray-800/50 dark:to-gray-800/30 border border-gray-200/80 dark:border-gray-700/50 overflow-hidden">
        {/* Header da lista de produtos */}
        <div className="px-4 py-2 bg-gray-100/80 dark:bg-gray-800/80 border-b border-gray-200/50 dark:border-gray-700/50">
          <div className="flex items-center gap-2">
            <Package className="w-3.5 h-3.5 text-gray-400" />
            <span className="text-[10px] font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">
              Produtos do Pedido ({pedido.itens.length} {pedido.itens.length === 1 ? 'item' : 'itens'})
            </span>
          </div>
        </div>
        {/* Lista de produtos */}
        <div className="divide-y divide-gray-200/50 dark:divide-gray-700/50">
          {pedido.itens.map((item, idx) => (
            <div
              key={`${pedido.id}-item-${idx}`}
              className="flex items-center justify-between px-4 py-2.5 hover:bg-white/50 dark:hover:bg-gray-700/30 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex items-center justify-center">
                  <IconeProduto nome={item.produto_nome} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{item.produto_nome}</p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {formatNumber(item.quantidade_caixas)} cx · {formatNumber(item.peso_kg)} kg · R$ {parseFloat(item.preco_unitario).toFixed(2)}/kg
                  </p>
                </div>
              </div>
              <div className="flex-shrink-0 text-right ml-4">
                <p className="text-sm font-semibold text-gray-900 dark:text-white tabular-nums">
                  {formatCurrency(item.subtotal)}
                </p>
              </div>
            </div>
          ))}
        </div>
        {/* Rodapé com total */}
        <div className="px-4 py-2.5 bg-gray-100/80 dark:bg-gray-800/80 border-t border-gray-200/50 dark:border-gray-700/50 flex items-center justify-between">
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Total: {formatNumber(pedido.peso_kg)} kg em {formatNumber(pedido.quantidade_caixas)} caixas
          </span>
          <span className="text-sm font-bold text-gray-900 dark:text-white tabular-nums">
            {formatCurrency(pedido.total)}
          </span>
        </div>
      </div>
      )}
    />
  );
}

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

// Ordem da coluna Entrega: liberados primeiro, depois pela data combinada, entregues no fim
function ordemEntrega(p) {
  const dia = diaISO(p.data_entrega);
  const t = dia ? Date.parse(dia) : 9e12;
  if (p.entregue) return 1e15 + t;
  if (p.liberado_em) return -1e15 + t;
  return t;
}

// Fundo da linha: entregue em ouro com barra à esquerda; as demais, listras azul-gelo
function classeDaLinha(p, indice) {
  if (p.cancelado === true) return '';
  if (p.entregue) {
    return 'bg-quatrelati-gold-100/80 dark:bg-quatrelati-gold-900/30 border-l-4 border-l-quatrelati-gold-500';
  }
  return indice % 2 === 1 ? 'bg-quatrelati-blue-50/70 dark:bg-gray-800/40' : '';
}

// Coluna Entrega: LIBERADO em selo verde centralizado; vencida em vermelho; a vencer em âmbar
function CelulaEntrega({ pedido }) {
  const estado = estadoEntrega(pedido);
  const texto = formatDate(pedido.data_entrega);
  if (estado === 'liberado') {
    return (
      <span title={pedido.data_entrega ? `Entrega combinada: ${texto}` : undefined}>
        <StatusBadge tone="success">LIBERADO</StatusBadge>
      </span>
    );
  }
  if (estado === 'atrasado') return <StatusBadge tone="danger">{texto}</StatusBadge>;
  if (estado === 'logo') return <StatusBadge tone="warning">{texto}</StatusBadge>;
  return (
    <span className={estado === 'entregue' ? 'text-gray-400 dark:text-gray-500' : 'text-gray-600 dark:text-gray-300'}>
      {texto}
    </span>
  );
}

// Botão Liberar / Desfazer: só admin e vendedor; o visualizador vê o botão apagado
function BotaoLiberar({ pedido, permitido, onLiberar, onDesfazer }) {
  if (pedido.entregue) return <span className="text-gray-300 dark:text-gray-600">—</span>;
  const liberado = !!pedido.liberado_em;
  return (
    <button
      type="button"
      disabled={!permitido}
      title={permitido ? undefined : 'Sem permissão para marcar'}
      aria-label={liberado ? `Desfazer liberação do pedido ${pedido.numero_pedido}` : `Marcar pedido ${pedido.numero_pedido} como liberado pela fábrica`}
      onClick={() => (liberado ? onDesfazer(pedido) : onLiberar(pedido))}
      className={`px-2.5 py-0.5 rounded-md border text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
        liberado
          ? 'border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
          : 'border-green-600 text-green-700 dark:border-green-500 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-900/20'
      }`}
    >
      {liberado ? 'Desfazer' : 'Liberar'}
    </button>
  );
}

// Quadrinho de entregue: marca (entregar) ou desmarca (reverter, com confirmação na página)
function QuadroEntregue({ pedido, permitido, onMarcar, onReverter }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={!!pedido.entregue}
      aria-label={`Pedido ${pedido.numero_pedido} entregue`}
      disabled={!permitido}
      title={permitido ? (pedido.entregue ? 'Reverter para pendente' : 'Marcar como entregue') : 'Sem permissão para marcar'}
      onClick={() => (pedido.entregue ? onReverter(pedido) : onMarcar(pedido))}
      className={`inline-flex items-center justify-center w-6 h-6 rounded border-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
        pedido.entregue
          ? 'bg-red-600 border-red-600 text-white'
          : 'bg-white dark:bg-gray-900 border-gray-400 dark:border-gray-500 hover:border-quatrelati-gold-500'
      }`}
    >
      {pedido.entregue && <Check className="w-4 h-4" strokeWidth={3} />}
    </button>
  );
}

// Cartão compacto do celular (abaixo de 768 px)
function CartaoPedido({ pedido, canEdit, canLiberar, onLiberar, onDesfazerLiberacao, onMarcarEntregue, onReverterEntrega }) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <span className="font-semibold text-gray-900 dark:text-white truncate">{pedido.cliente_nome}</span>
        <span className="font-mono text-gray-500 dark:text-gray-400 flex-shrink-0">#{pedido.numero_pedido}</span>
      </div>
      <div className="flex items-center justify-between mt-1 text-xs text-gray-500 dark:text-gray-400">
        <span className="truncate">{pedido.vendedor_nome || '-'}</span>
        <span>{formatDate(pedido.data_pedido)}</span>
      </div>
      <div className="flex items-center justify-between mt-1 text-sm">
        <span className="text-gray-500 dark:text-gray-400 tabular-nums">{formatNumber(pedido.peso_kg)} kg</span>
        <span className="font-semibold text-gray-900 dark:text-white tabular-nums">{formatCurrency(pedido.total)}</span>
      </div>
      <div className="flex items-center justify-between mt-3" onClick={(e) => e.stopPropagation()}>
        <CelulaEntrega pedido={pedido} />
        <div className="flex items-center gap-3">
          <BotaoLiberar pedido={pedido} permitido={canLiberar} onLiberar={onLiberar} onDesfazer={onDesfazerLiberacao} />
          <QuadroEntregue pedido={pedido} permitido={canEdit} onMarcar={onMarcarEntregue} onReverter={onReverterEntrega} />
        </div>
      </div>
    </div>
  );
}

// Componente auxiliar para botões de ação com tooltip
function ActionButton({ icon: Icon, tooltip, color, onClick }) {
  const colorClasses = {
    purple: 'hover:bg-purple-100 dark:hover:bg-purple-900/30 text-purple-500',
    green: 'hover:bg-green-100 dark:hover:bg-green-900/30 text-green-500',
    amber: 'hover:bg-amber-100 dark:hover:bg-amber-900/30 text-amber-500',
    blue: 'hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-500',
    red: 'hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500',
  };

  return (
    <div className="relative group/tip">
      <button
        onClick={onClick}
        aria-label={tooltip}
        className={`p-1.5 rounded transition-all active:scale-90 ${colorClasses[color]}`}
      >
        <Icon className="w-4 h-4" />
      </button>
      <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 text-[10px] font-medium text-white bg-gray-800 dark:bg-gray-700 rounded whitespace-nowrap opacity-0 group-hover/tip:opacity-100 pointer-events-none z-50">
        {tooltip}
      </span>
    </div>
  );
}
