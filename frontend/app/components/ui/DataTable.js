// =====================================================
// DataTable - tabela única do ERP
// v1.0.0 - Cabeçalho, padding, hover, ordenação, seleção,
// exportação CSV, estados (carregando/vazio) e cartões no celular
// =====================================================

'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Download,
  Inbox,
  Loader2,
  X,
} from 'lucide-react';
import { baixarCsv } from '../../lib/csv';
import { Skeleton } from './Loading';

// Selo de status colorido (verde / âmbar / vermelho / cinza / roxo / azul)
const TONS_SELO = {
  success: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  warning: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  danger: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  neutral: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300',
  purple: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  info: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
};

export function StatusBadge({ tone = 'neutral', children }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${TONS_SELO[tone] || TONS_SELO.neutral}`}
    >
      {children}
    </span>
  );
}

const ALINHAMENTO = {
  left: 'text-left',
  right: 'text-right',
  center: 'text-center',
};

// Valor usado para ordenar: sortValue > row[key]
function valorOrdenacao(coluna, linha) {
  const bruto = coluna.sortValue ? coluna.sortValue(linha) : linha[coluna.key];
  if (bruto === null || bruto === undefined) return '';
  if (typeof bruto === 'number' || bruto instanceof Date) return bruto;
  return String(bruto).toLowerCase();
}

/**
 * Props principais
 * - columns: [{ key, label, align, numeric, sortable, sortValue, render, exportValue,
 *               exportable, exportOnly (só no CSV), interactive, actions (coluna de botões: vai ao rodapé do cartão),
 *               hideOnCard, cardFullWidth, className, width }]
 * - rows, rowKey(row)
 * - loading, emptyMessage
 * - sort/onSortChange: ordenação controlada ({ key, direction }). Sem `sort`, a tabela ordena sozinha.
 * - initialSort: ordenação inicial no modo não controlado
 * - selectable, selectedKeys (Set), onSelectionChange(Set), maxSelection, onSelectionLimit(max)
 * - bulkActions(selectedRows): botões extras da barra "N selecionados"
 * - onRowClick(row)
 * - rowClassName(row, indice): classes que substituem o fundo da linha quando devolve texto; no cartão
 *   do celular o índice vem vazio (só o destaque por estado vale)
 * - renderExpanded(row), isExpandable(row): linha expansível
 * - renderCard(row): cartão do celular (padrão: gerado das colunas)
 * - noun: { singular, plural }, totalCount: total no servidor (paginação)
 * - exportName: nome base do CSV; exportLabel: texto do botão; onExport(): exportação própria
 *   (ex.: endpoint do servidor, que devolve o log inteiro e não só a página)
 * - toolbarExtra: nó à direita da barra, antes do botão de exportar
 */
export default function DataTable({
  columns: todasColunas,
  rows,
  rowKey = (row) => row.id,
  loading = false,
  emptyMessage = 'Nenhum registro encontrado',
  sort: sortControlado,
  onSortChange,
  initialSort = null,
  selectable = false,
  selectedKeys: selecaoControlada,
  onSelectionChange,
  maxSelection,
  onSelectionLimit,
  bulkActions,
  onRowClick,
  rowClassName,
  renderExpanded,
  isExpandable = () => true,
  renderCard,
  noun = { singular: 'registro', plural: 'registros' },
  totalCount,
  exportName,
  exportLabel = 'Exportar CSV',
  onExport,
  toolbarExtra,
  maxHeight = 'calc(100vh - 22rem)',
  skeletonRows = 8,
  ariaLabel,
}) {
  const [sortInterno, setSortInterno] = useState(initialSort);
  const [selecaoInterna, setSelecaoInterna] = useState(() => new Set());
  const [expandidos, setExpandidos] = useState(() => new Set());
  const [todosExpandidos, setTodosExpandidos] = useState(false);
  const [exportando, setExportando] = useState(false);

  // Colunas só de exportação (exportOnly) entram no CSV e ficam fora da tela
  const columns = useMemo(() => todasColunas.filter((c) => !c.exportOnly), [todasColunas]);

  const sortEhControlado = sortControlado !== undefined;
  const sort = sortEhControlado ? sortControlado : sortInterno;
  const selecionados = selecaoControlada || selecaoInterna;
  const expansivel = typeof renderExpanded === 'function';

  const alternarOrdenacao = (key) => {
    const proximo = {
      key,
      direction: sort && sort.key === key && sort.direction === 'asc' ? 'desc' : 'asc',
    };
    if (sortEhControlado) onSortChange?.(proximo);
    else {
      setSortInterno(proximo);
      onSortChange?.(proximo);
    }
  };

  // Ordenação no cliente (só quando não controlada)
  const linhas = useMemo(() => {
    if (sortEhControlado || !sort) return rows;
    const coluna = columns.find((c) => c.key === sort.key);
    if (!coluna) return rows;
    const fator = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = valorOrdenacao(coluna, a);
      const vb = valorOrdenacao(coluna, b);
      if (va < vb) return -1 * fator;
      if (va > vb) return 1 * fator;
      return 0;
    });
  }, [rows, columns, sort, sortEhControlado]);

  // Seleção
  const mudarSelecao = (proximo) => {
    if (!selecaoControlada) setSelecaoInterna(proximo);
    onSelectionChange?.(proximo);
  };

  const alternarLinha = (chave) => {
    const proximo = new Set(selecionados);
    if (proximo.has(chave)) {
      proximo.delete(chave);
    } else {
      if (maxSelection && proximo.size >= maxSelection) {
        onSelectionLimit?.(maxSelection);
        return;
      }
      proximo.add(chave);
    }
    mudarSelecao(proximo);
  };

  const alternarTodas = () => {
    if (selecionados.size > 0) {
      mudarSelecao(new Set());
      return;
    }
    const alvo = maxSelection ? linhas.slice(0, maxSelection) : linhas;
    mudarSelecao(new Set(alvo.map(rowKey)));
  };

  const linhasSelecionadas = useMemo(
    () => linhas.filter((l) => selecionados.has(rowKey(l))),
    [linhas, selecionados] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Expansão
  const linhaExpandida = (chave) => todosExpandidos || expandidos.has(chave);
  const alternarExpansao = (chave) => {
    if (todosExpandidos) {
      setTodosExpandidos(false);
      setExpandidos(new Set(linhas.map(rowKey).filter((k) => k !== chave)));
      return;
    }
    setExpandidos((prev) => {
      const proximo = new Set(prev);
      proximo.has(chave) ? proximo.delete(chave) : proximo.add(chave);
      return proximo;
    });
  };

  // Exportação
  const exportar = async () => {
    if (onExport) {
      setExportando(true);
      try {
        await onExport();
      } finally {
        setExportando(false);
      }
      return;
    }
    const alvo = linhasSelecionadas.length > 0 ? linhasSelecionadas : linhas;
    const colunasCsv = todasColunas
      .filter((c) => c.exportable !== false && c.label)
      .map((c) => ({
        titulo: c.label,
        valor: (l) => (c.exportValue ? c.exportValue(l) : l[c.key]),
      }));
    baixarCsv(exportName || 'exportacao', colunasCsv, alvo);
  };

  const mostrarExportar = Boolean(onExport || exportName);
  const total = totalCount ?? linhas.length;
  const rotuloTotal = `${total.toLocaleString('pt-BR')} ${total === 1 ? noun.singular : noun.plural}`;
  const colSpan = columns.length + (selectable ? 1 : 0) + (expansivel ? 1 : 0);
  const algumaExpansivel = expansivel && linhas.some(isExpandable);

  return (
    <div className="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
      {/* Barra: contagem, seleção e exportação */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-gray-200 dark:border-gray-700 text-sm">
        <div className="flex flex-wrap items-center gap-3 min-h-[2rem]" aria-live="polite">
          {loading ? (
            <span className="text-gray-500 dark:text-gray-400 inline-flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Carregando...
            </span>
          ) : (
            <span className="text-gray-600 dark:text-gray-300">
              <strong className="font-semibold tabular-nums">{total.toLocaleString('pt-BR')}</strong>{' '}
              {total === 1 ? noun.singular : noun.plural}
              {totalCount !== undefined && totalCount > linhas.length && (
                <span className="text-gray-400"> · {linhas.length.toLocaleString('pt-BR')} nesta página</span>
              )}
            </span>
          )}
          {selectable && selecionados.size > 0 && (
            <span className="inline-flex flex-wrap items-center gap-2 pl-3 border-l border-gray-200 dark:border-gray-700">
              <span className="font-medium text-quatrelati-blue-700 dark:text-quatrelati-blue-300">
                {selecionados.size} selecionado{selecionados.size > 1 ? 's' : ''}
                {maxSelection ? <span className="text-xs font-normal text-gray-400"> (máx. {maxSelection})</span> : null}
              </span>
              <button
                type="button"
                onClick={() => mudarSelecao(new Set())}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
              >
                <X className="w-3.5 h-3.5" /> Limpar
              </button>
              {bulkActions?.(linhasSelecionadas, () => mudarSelecao(new Set()))}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {toolbarExtra}
          {mostrarExportar && (
            <button
              type="button"
              onClick={exportar}
              disabled={loading || exportando || (!onExport && linhas.length === 0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {exportando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              {selecionados.size > 0 && !onExport ? 'Exportar selecionados' : exportLabel}
            </button>
          )}
        </div>
      </div>

      {/* Tabela (a partir de 768 px) */}
      <div className="hidden md:block overflow-auto" style={{ maxHeight, minHeight: 240 }}>
        <table className="w-full text-sm" aria-label={ariaLabel} aria-busy={loading}>
          <thead className="sticky top-0 z-10">
            <tr className="text-xs text-white uppercase tracking-wider bg-quatrelati-blue-800 dark:bg-quatrelati-blue-900">
              {selectable && (
                <th scope="col" className="w-10 py-3 px-3">
                  <input
                    type="checkbox"
                    aria-label={selecionados.size > 0 ? 'Limpar seleção' : 'Selecionar todos'}
                    checked={linhas.length > 0 && selecionados.size > 0}
                    ref={(el) => {
                      if (el) el.indeterminate = selecionados.size > 0 && selecionados.size < linhas.length;
                    }}
                    onChange={alternarTodas}
                    disabled={loading || linhas.length === 0}
                    className="w-4 h-4 rounded cursor-pointer accent-quatrelati-gold-500"
                  />
                </th>
              )}
              {expansivel && (
                <th scope="col" className="w-10 py-3 px-2">
                  {algumaExpansivel && (
                    <button
                      type="button"
                      onClick={() => {
                        setTodosExpandidos((v) => !v);
                        setExpandidos(new Set());
                      }}
                      className="p-1 rounded hover:bg-white/10 transition-colors"
                      aria-label={todosExpandidos ? 'Recolher todos' : 'Expandir todos'}
                      title={todosExpandidos ? 'Recolher todos' : 'Expandir todos'}
                    >
                      {todosExpandidos ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  )}
                </th>
              )}
              {columns.map((coluna) => {
                const ordenada = sort && sort.key === coluna.key;
                const alinhamento = coluna.align || (coluna.numeric ? 'right' : 'left');
                const justificar = alinhamento === 'right' ? 'justify-end' : alinhamento === 'center' ? 'justify-center' : 'justify-start';
                return (
                  <th
                    key={coluna.key}
                    scope="col"
                    aria-sort={ordenada ? (sort.direction === 'asc' ? 'ascending' : 'descending') : coluna.sortable ? 'none' : undefined}
                    className={`py-3 px-4 font-semibold ${ALINHAMENTO[alinhamento]} ${coluna.headerClassName || ''}`}
                    style={coluna.width ? { width: coluna.width } : undefined}
                  >
                    {coluna.sortable ? (
                      <button
                        type="button"
                        onClick={() => alternarOrdenacao(coluna.key)}
                        className={`inline-flex w-full items-center gap-1 whitespace-nowrap uppercase tracking-wider rounded hover:bg-white/10 -mx-1 px-1 py-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${justificar}`}
                      >
                        {coluna.label}
                        {ordenada ? (
                          sort.direction === 'asc' ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ArrowUpDown className="w-3.5 h-3.5 opacity-40" />
                        )}
                      </button>
                    ) : (
                      coluna.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: skeletonRows }).map((_, i) => (
                <tr key={`sk-${i}`} className="border-b border-gray-100 dark:border-gray-800">
                  {Array.from({ length: colSpan }).map((__, j) => (
                    <td key={j} className="py-[15px] px-4">
                      <Skeleton className="h-4 w-full" />
                    </td>
                  ))}
                </tr>
              ))
            ) : linhas.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="py-16 text-center text-gray-400 dark:text-gray-500">
                  <Inbox className="w-10 h-10 mx-auto mb-3 opacity-60" />
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              linhas.map((linha, indice) => {
                const chave = rowKey(linha);
                const selecionada = selecionados.has(chave);
                const expandivel = expansivel && isExpandable(linha);
                const expandida = expandivel && linhaExpandida(chave);
                const destaque = rowClassName ? rowClassName(linha, indice) : '';
                const fundo = selecionada
                  ? 'bg-quatrelati-blue-50 dark:bg-quatrelati-blue-900/30'
                  : destaque
                    ? destaque
                    : indice % 2 === 1
                    ? 'bg-gray-50/80 dark:bg-gray-800/40'
                    : 'bg-white dark:bg-gray-900';
                return (
                  <React.Fragment key={chave}>
                    <tr
                      className={`border-b border-gray-100 dark:border-gray-800 transition-colors hover:bg-quatrelati-blue-50/60 dark:hover:bg-gray-800 ${fundo} ${onRowClick ? 'cursor-pointer' : ''}`}
                      onClick={onRowClick ? () => onRowClick(linha) : undefined}
                      onKeyDown={
                        onRowClick
                          ? (e) => {
                              if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
                                e.preventDefault();
                                onRowClick(linha);
                              }
                            }
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      aria-selected={selectable ? selecionada : undefined}
                    >
                      {selectable && (
                        <td className="py-[15px] px-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            aria-label="Selecionar linha"
                            checked={selecionada}
                            onChange={() => alternarLinha(chave)}
                            className="w-4 h-4 rounded cursor-pointer accent-quatrelati-gold-500"
                          />
                        </td>
                      )}
                      {expansivel && (
                        <td className="py-[15px] px-2 text-center" onClick={(e) => e.stopPropagation()}>
                          {expandivel && (
                            <button
                              type="button"
                              onClick={() => alternarExpansao(chave)}
                              aria-expanded={expandida}
                              aria-label={expandida ? 'Recolher itens' : 'Expandir itens'}
                              className="p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors"
                            >
                              {expandida ? (
                                <ChevronUp className="w-4 h-4 text-quatrelati-blue-500" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-gray-400" />
                              )}
                            </button>
                          )}
                        </td>
                      )}
                      {columns.map((coluna) => {
                        const alinhamento = coluna.align || (coluna.numeric ? 'right' : 'left');
                        return (
                          <td
                            key={coluna.key}
                            className={`py-[15px] px-4 text-gray-700 dark:text-gray-300 ${ALINHAMENTO[alinhamento]} ${coluna.numeric ? 'tabular-nums whitespace-nowrap' : ''} ${coluna.className || ''}`}
                            onClick={coluna.interactive ? (e) => e.stopPropagation() : undefined}
                          >
                            {coluna.render ? coluna.render(linha) : linha[coluna.key] ?? '-'}
                          </td>
                        );
                      })}
                    </tr>
                    {expandida && (
                      <tr className="border-b border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-800/20">
                        <td colSpan={colSpan} className="p-0">
                          {renderExpanded(linha)}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Cartões (abaixo de 768 px) */}
      <div className="md:hidden p-3 space-y-3" aria-busy={loading}>
        {loading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ))
        ) : linhas.length === 0 ? (
          <div className="py-12 text-center text-gray-400 dark:text-gray-500">
            <Inbox className="w-10 h-10 mx-auto mb-3 opacity-60" />
            {emptyMessage}
          </div>
        ) : (
          linhas.map((linha) => {
            const chave = rowKey(linha);
            const selecionada = selecionados.has(chave);
            const [primeira, ...demais] = columns.filter((c) => !c.actions && c.hideOnCard !== true);
            const colunasAcao = columns.filter((c) => c.actions);
            return (
              <div
                key={chave}
                className={`rounded-lg border p-4 ${selecionada ? 'border-quatrelati-blue-400 bg-quatrelati-blue-50 dark:bg-quatrelati-blue-900/20' : (rowClassName && rowClassName(linha)) || 'border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900'}`}
                onClick={onRowClick ? () => onRowClick(linha) : undefined}
              >
                {renderCard ? (
                  renderCard(linha)
                ) : (
                  <>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <div className="font-semibold text-gray-900 dark:text-white min-w-0">
                        {primeira?.render ? primeira.render(linha) : linha[primeira?.key]}
                      </div>
                      {selectable && (
                        <input
                          type="checkbox"
                          aria-label="Selecionar linha"
                          checked={selecionada}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => alternarLinha(chave)}
                          className="w-5 h-5 mt-0.5 rounded accent-quatrelati-gold-500 flex-shrink-0"
                        />
                      )}
                    </div>
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-sm">
                      {demais.map((c) => (
                        <div
                          key={c.key}
                          className={c.cardFullWidth ? 'col-span-2' : ''}
                          onClick={c.interactive ? (e) => e.stopPropagation() : undefined}
                        >
                          <dt className="text-xs text-gray-400">{c.label}</dt>
                          <dd className={`text-gray-700 dark:text-gray-300 ${c.numeric ? 'tabular-nums' : ''}`}>
                            {c.render ? c.render(linha) : linha[c.key] ?? '-'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {colunasAcao.length > 0 && (
                      <div className="flex justify-end gap-1 mt-3 pt-3 border-t border-gray-100 dark:border-gray-800" onClick={(e) => e.stopPropagation()}>
                        {colunasAcao.map((c) => (
                          <React.Fragment key={c.key}>{c.render(linha)}</React.Fragment>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
