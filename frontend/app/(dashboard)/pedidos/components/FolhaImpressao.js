// =====================================================
// Folha de impressão dos pedidos - A4 paisagem, padrão da planilha "Vendas e Entregas"
// v1.0.0 - Estilo "zebra suave": faixa azul-marinho, quadro de totais, próximas entregas,
//          LIBERADO em verde, atrasadas em vermelho, entregues em ouro com barra à esquerda,
//          cabeçalho repetido em cada folha e "Folha n de N" no rodapé.
// A paginação é a do navegador (a pré-visualização da impressão é a mesma folha).
// =====================================================

'use client';

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { MESES, formatDate, estadoEntrega, diasParaEntrega, diaISO, chaveEntrega } from '../utils';

const num = (v, d = 0) =>
  (parseFloat(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });

const SUFIXO_TITULO = {
  todos: 'POR ORDEM DE ENTREGA',
  aliberar: 'A LIBERAR',
  liberados: 'LIBERADOS PELA FÁBRICA',
  atrasados: 'ATRASADOS',
  entregues: 'ENTREGUES',
};

// Produtos do pedido em uma linha: "A + B" (o pedido tem de 1 a vários itens)
function textoProdutos(p) {
  const nomes = (p.itens || []).map((i) => i.produto_nome).filter(Boolean);
  if (nomes.length === 0) return p.produto_nome || '';
  return [...new Set(nomes)].join(' + ');
}

function resumoProximas(pedidos) {
  const pend = pedidos.filter((p) => !p.entregue);
  const soma = (L) => ({ n: L.length, peso: L.reduce((a, p) => a + (parseFloat(p.peso_kg) || 0), 0) });
  const atrasados = soma(pend.filter((p) => estadoEntrega(p) === 'atrasado'));
  const liberados = soma(pend.filter((p) => p.liberado_em));
  const porDia = {};
  pend
    .filter((p) => !p.liberado_em && (diasParaEntrega(p) ?? -1) >= 0)
    .forEach((p) => {
      const k = diaISO(p.data_entrega);
      (porDia[k] = porDia[k] || []).push(p);
    });
  const dias = Object.keys(porDia).sort().slice(0, 3).map((k) => ({ dia: k, ...soma(porDia[k]) }));
  return { atrasados, liberados, dias };
}

export default function FolhaImpressao({ pedidos, totais, mes, ano, filtro = 'todos', onTerminar }) {
  // Abre o diálogo de impressão depois de a folha estar no documento
  useEffect(() => {
    const aoTerminar = () => onTerminar?.();
    window.addEventListener('afterprint', aoTerminar);
    const t = setTimeout(() => window.print(), 250);
    return () => {
      clearTimeout(t);
      window.removeEventListener('afterprint', aoTerminar);
    };
  }, [onTerminar]);

  if (typeof document === 'undefined') return null;

  const lista = [...pedidos].sort((a, b) => chaveEntrega(a) - chaveEntrega(b) || String(a.numero_pedido).localeCompare(String(b.numero_pedido)));
  const prox = resumoProximas(pedidos);
  const t = totais || {};
  const hoje = new Date().toLocaleDateString('pt-BR');
  const titulo = `PEDIDOS - ${MESES[mes - 1].toUpperCase()} ${ano} - ${SUFIXO_TITULO[filtro] || SUFIXO_TITULO.todos}`;
  const linhaTotal = (rot, v, cls = '') => (
    <tr className={cls}>
      <th scope="row">{rot}</th>
      <td>{num(v.peso)}</td>
      <td>{num(v.cx)}</td>
      <td className="folha-moeda"><span>R$</span><span>{num(v.total, 2)}</span></td>
      <td className="folha-c">{v.n}</td>
    </tr>
  );

  return createPortal(
    <div className="folha-impressao" aria-hidden="true">
      <div className="folha-faixa">{titulo}</div>

      <div className="folha-topo">
        <div className="folha-prox">
          <div className="folha-prox-t">PRÓXIMAS ENTREGAS</div>
          <div className="folha-prox-l folha-verm"><span>Atrasados</span><span>{prox.atrasados.n} ped · {num(prox.atrasados.peso)} kg</span></div>
          <div className="folha-prox-l folha-verde"><span>Liberados</span><span>{prox.liberados.n} ped · {num(prox.liberados.peso)} kg</span></div>
          {prox.dias.map((d) => (
            <div className="folha-prox-l" key={d.dia}><span>{formatDate(d.dia)}</span><span>{d.n} ped · {num(d.peso)} kg</span></div>
          ))}
        </div>
        <table className="folha-totais">
          <thead>
            <tr><th></th><th>PESO (kg)</th><th>CAIXAS</th><th>TOTAL</th><th>PEDIDOS</th></tr>
          </thead>
          <tbody>
            {linhaTotal('A entregar:', { peso: t.peso_pendente, cx: t.unidades_pendente, total: t.valor_pendente, n: t.pendentes })}
            {linhaTotal('Entregue:', { peso: t.peso_entregue, cx: t.unidades_entregue, total: t.valor_entregue, n: t.entregues }, 'folha-ouro')}
            {linhaTotal('TOTAL GERAL:', { peso: t.peso_total, cx: t.unidades_total, total: t.valor_total, n: t.quantidade_pedidos }, 'folha-geral')}
          </tbody>
        </table>
      </div>

      <table className="folha-tabela">
        <colgroup>
          {[8.2, 19, 5.6, 4, 8.2, 5, 5.6, 5, 10, 21, 6].map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}
        </colgroup>
        <thead>
          <tr>
            <th>DATA</th><th className="folha-l">CLIENTE</th><th>PEDIDO</th><th>N.F.</th><th>ENTREGA</th>
            <th className="folha-r">CAIXAS</th><th className="folha-r">PESO (kg)</th><th className="folha-r">R$/KG</th>
            <th>TOTAL</th><th className="folha-l">PRODUTOS</th><th>ENTREGUE</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((p, i) => {
            const estado = estadoEntrega(p);
            return (
              <tr key={p.id} className={`${p.entregue ? 'folha-entregue' : i % 2 ? 'folha-zebra' : ''}`}>
                <td className="folha-c">{formatDate(p.data_pedido)}</td>
                <td className="folha-cli">{p.cliente_nome}</td>
                <td className="folha-c">{p.numero_pedido}</td>
                <td className="folha-c">{p.nf || ''}</td>
                <td className={`folha-c folha-ent-${estado}`}>{estado === 'liberado' ? 'LIBERADO' : formatDate(p.data_entrega)}</td>
                <td className="folha-r">{num(p.quantidade_caixas)}</td>
                <td className="folha-r">{num(p.peso_kg)}</td>
                <td className="folha-r">{num(p.preco_unitario, 2)}</td>
                <td className="folha-moeda"><span>R$</span><span>{num(p.total, 2)}</span></td>
                <td className="folha-prod">{textoProdutos(p)}</td>
                <td className="folha-c"><i className={`folha-chk${p.entregue ? ' on' : ''}`} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="folha-legenda">
        <span><b className="folha-sel folha-sel-lib">LIBERADO</b> a fábrica liberou, falta entregar</span>
        <span><b className="folha-sel folha-sel-atr">00/00/0000</b> entrega vencida</span>
        <span><b className="folha-sel folha-sel-logo">00/00/0000</b> vence em até 2 dias</span>
        <span><b className="folha-sel folha-sel-ent">linha ouro</b> já entregue</span>
        <span className="folha-data">Laticínio Quatrelati · impresso em {hoje}</span>
      </div>
    </div>,
    document.body
  );
}
