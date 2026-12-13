// =====================================================
// Componente de Resumo de Pedidos
// v2.0.0 - Quatro cartões: A entregar, Liberados pela fábrica, Entregue e Total geral
//          (no celular ficam em 2 por 2, com valores menores)
// v1.0.0 - Cards de resumo (A Entregar / Entregue)
// =====================================================

import { formatCurrency, formatNumber } from '../utils';

function Cartao({ rotulo, rotuloCurto, valor, sub, className = '', rotuloClassName = '', valorClassName = '', subClassName = '' }) {
  return (
    <div className={`rounded-xl border p-2.5 sm:p-4 ${className}`}>
      <p className={`text-[10px] sm:text-xs font-bold uppercase tracking-wider ${rotuloClassName}`}>
        {rotuloCurto ? (
          <>
            <span className="sm:hidden">{rotuloCurto}</span>
            <span className="hidden sm:inline">{rotulo}</span>
          </>
        ) : (
          rotulo
        )}
      </p>
      <p className={`text-base sm:text-2xl font-bold tabular-nums leading-tight mt-0.5 ${valorClassName}`}>{valor}</p>
      <p className={`text-[10px] sm:text-xs mt-0.5 ${subClassName}`}>{sub}</p>
    </div>
  );
}

export default function ResumoPedidos({ totais, aba = 'pedidos' }) {
  if (!totais) return null;

  // Orçamentos e cancelados não têm entrega nem liberação: só o total da aba
  if (aba !== 'pedidos') {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3" aria-label="Resumo">
        <Cartao
          rotulo="Total"
          valor={formatCurrency(totais.valor_total || 0)}
          sub={`${formatNumber(totais.peso_total || 0)} kg · ${totais.quantidade_pedidos || 0} itens`}
          className="bg-quatrelati-blue-600 dark:bg-quatrelati-blue-700 border-quatrelati-blue-600 dark:border-quatrelati-blue-700"
          rotuloClassName="text-white/80"
          valorClassName="text-white"
          subClassName="text-white/80"
        />
      </div>
    );
  }

  const pendentes = parseInt(totais.pendentes) || 0;
  const entregues = parseInt(totais.entregues) || 0;
  const liberados = parseInt(totais.liberados) || 0;
  const atrasados = parseInt(totais.atrasados) || 0;
  const mudo = 'text-gray-500 dark:text-gray-400';

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3" aria-label="Resumo dos pedidos">
      <Cartao
        rotulo="A entregar"
        valor={formatCurrency(totais.valor_pendente || 0)}
        sub={`${formatNumber(totais.peso_pendente || 0)} kg · ${pendentes} pedido${pendentes === 1 ? '' : 's'}${atrasados > 0 ? ` · ${atrasados} atrasado${atrasados === 1 ? '' : 's'}` : ''}`}
        className="bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700"
        rotuloClassName={mudo}
        valorClassName="text-gray-900 dark:text-white"
        subClassName={mudo}
      />
      <Cartao
        rotulo="Liberados pela fábrica"
        rotuloCurto="Liberados"
        valor={`${liberados} de ${pendentes}`}
        sub={`${formatNumber(totais.peso_liberado || 0)} kg prontos`}
        className="bg-white dark:bg-gray-900 border-green-600 dark:border-green-500"
        rotuloClassName="text-green-700 dark:text-green-400"
        valorClassName="text-gray-900 dark:text-white"
        subClassName={mudo}
      />
      <Cartao
        rotulo="Entregue"
        valor={formatCurrency(totais.valor_entregue || 0)}
        sub={`${formatNumber(totais.peso_entregue || 0)} kg · ${entregues} pedido${entregues === 1 ? '' : 's'}`}
        className="bg-quatrelati-gold-100 dark:bg-quatrelati-gold-900/30 border-quatrelati-gold-500"
        rotuloClassName="text-quatrelati-gold-800 dark:text-quatrelati-gold-300"
        valorClassName="text-quatrelati-gold-900 dark:text-quatrelati-gold-200"
        subClassName="text-quatrelati-gold-800 dark:text-quatrelati-gold-300"
      />
      <Cartao
        rotulo="Total geral"
        valor={formatCurrency(totais.valor_total || 0)}
        sub={`${formatNumber(totais.peso_total || 0)} kg · ${totais.quantidade_pedidos || 0} pedidos`}
        className="bg-quatrelati-blue-600 dark:bg-quatrelati-blue-700 border-quatrelati-blue-600 dark:border-quatrelati-blue-700"
        rotuloClassName="text-white/80"
        valorClassName="text-white"
        subClassName="text-white/80"
      />
    </div>
  );
}
