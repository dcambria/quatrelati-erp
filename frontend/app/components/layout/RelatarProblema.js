// =====================================================
// RelatarProblema - Modal do botão "Relatar problema" (menu do usuário)
// v1.0.0 - Título e descrição vão ao bit-pendencias-agente pelo backend do ERP
// =====================================================
//
// O navegador só fala com o backend do ERP (/api/relatos); o token do app e a identidade de
// quem relata ficam no servidor. O botão que abre este modal só aparece quando
// GET /api/relatos/estado responde 200 (o backend responde 404 sem RELATOS_TOKEN).
// Se o envio falha, título e descrição continuam no modal para a pessoa tentar de novo.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import Button from '../ui/Button';

const LIMITE_TITULO = 150;
const LIMITE_DESCRICAO = 5000;

const ESTADOS = {
  recebido: { rotulo: 'Recebido', classe: 'bg-quatrelati-blue-500/10 text-quatrelati-blue-700 dark:text-quatrelati-blue-300 border-quatrelati-blue-500/20' },
  aviso_pendente: { rotulo: 'Em análise', classe: 'bg-quatrelati-gold-500/10 text-quatrelati-gold-700 dark:text-quatrelati-gold-300 border-quatrelati-gold-500/20' },
  tarefa: { rotulo: 'Virou tarefa', classe: 'bg-quatrelati-gold-500/10 text-quatrelati-gold-700 dark:text-quatrelati-gold-300 border-quatrelati-gold-500/20' },
  respondido: { rotulo: 'Respondido', classe: 'bg-quatrelati-green-500/10 text-quatrelati-green-700 dark:text-quatrelati-green-400 border-quatrelati-green-500/20' },
  descartado: { rotulo: 'Descartado', classe: 'bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/20' },
};

function formatarData(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// Só links http(s) do ClickUp viram link; o resto do texto do agente é exibido como texto
function linkSeguro(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

export default function RelatarProblema({ aberto, aoFechar }) {
  const [titulo, setTitulo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviado, setEnviado] = useState(false);
  const [relatos, setRelatos] = useState(null); // null carregando · [] · 'erro'

  const carregarRelatos = useCallback(() => {
    setRelatos(null);
    fetch('/api/relatos', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((lista) => setRelatos(Array.isArray(lista) ? lista : 'erro'))
      .catch(() => setRelatos('erro'));
  }, []);

  useEffect(() => {
    if (!aberto) return;
    setErro(null);
    setEnviado(false);
    carregarRelatos();
  }, [aberto, carregarRelatos]);

  const enviar = async (e) => {
    e.preventDefault();
    if (!titulo.trim() || !descricao.trim()) {
      setErro('Preencha o título e a descrição.');
      return;
    }
    setEnviando(true);
    setErro(null);
    try {
      const r = await fetch('/api/relatos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titulo: titulo.trim(),
          descricao: descricao.trim(),
          contexto: { url: window.location.href, navegador: navigator.userAgent },
        }),
      });
      if (r.status === 201) {
        setTitulo('');
        setDescricao('');
        setEnviado(true);
        toast.success('Relato enviado. Obrigado!');
        carregarRelatos();
        return;
      }
      const corpo = await r.json().catch(() => ({}));
      setErro(corpo.error || 'Não foi possível enviar agora. Tente de novo.');
    } catch {
      setErro('Não foi possível enviar agora. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Modal isOpen={aberto} onClose={aoFechar} title="Relatar problema" size="md">
      <form onSubmit={enviar} className="space-y-4" aria-label="Relatar problema">
        {enviado && (
          <p role="status" className="flex items-start gap-2 rounded-xl border border-quatrelati-green-500/20 bg-quatrelati-green-500/10 px-3 py-2 text-sm text-quatrelati-green-700 dark:text-quatrelati-green-400">
            <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" />
            Recebemos seu relato. A resposta aparece aqui, em Seus relatos.
          </p>
        )}

        <div className="space-y-2">
          <label htmlFor="relato-titulo" className="block text-sm font-semibold text-gray-600 dark:text-gray-300">
            Título<span className="text-red-500 ml-1">*</span>
          </label>
          <input
            id="relato-titulo"
            className="input-glass"
            value={titulo}
            maxLength={LIMITE_TITULO}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Ex.: o PDF do pedido sai em branco"
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <label htmlFor="relato-descricao" className="block text-sm font-semibold text-gray-600 dark:text-gray-300">
            Descrição<span className="text-red-500 ml-1">*</span>
          </label>
          <textarea
            id="relato-descricao"
            className="input-glass w-full resize-none"
            rows={5}
            value={descricao}
            maxLength={LIMITE_DESCRICAO}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="O que você fazia, o que esperava e o que aconteceu."
          />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Seu nome e a página em que você está vão junto com o relato.
          </p>
        </div>

        {erro && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">{erro}</p>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={aoFechar}>Fechar</Button>
          <Button type="submit" size="sm" loading={enviando}>Enviar relato</Button>
        </div>
      </form>

      <section aria-label="Seus relatos" className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-700">
        <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-200 mb-2">Seus relatos</h3>
        {relatos === null && <p className="text-sm text-gray-500 dark:text-gray-400">Carregando…</p>}
        {relatos === 'erro' && (
          <p className="text-sm text-gray-500 dark:text-gray-400">Não foi possível buscar seus relatos agora.</p>
        )}
        {Array.isArray(relatos) && relatos.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">Você ainda não relatou nenhum problema.</p>
        )}
        {Array.isArray(relatos) && relatos.length > 0 && (
          <ul className="space-y-2">
            {relatos.map((r) => {
              const estado = ESTADOS[r.estado] || { rotulo: r.estado, classe: ESTADOS.recebido.classe };
              const link = r.tarefa?.url ? linkSeguro(r.tarefa.url) : null;
              return (
                <li key={r.id} className="rounded-xl border border-blue-100 dark:border-gray-700 bg-blue-50/40 dark:bg-gray-800/60 px-3 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm text-gray-800 dark:text-gray-200 break-words min-w-0">{r.resumo}</p>
                    <span className={`flex-shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${estado.classe}`}>{estado.rotulo}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                    <span>{formatarData(r.criado_em)}</span>
                    {link && (
                      <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-quatrelati-blue-600 dark:text-quatrelati-gold-400 hover:underline">
                        Ver tarefa <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  {r.resposta && <p className="mt-1 text-sm text-gray-700 dark:text-gray-300 whitespace-pre-wrap">{r.resposta}</p>}
                  {!r.resposta && r.motivo && <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{r.motivo}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Modal>
  );
}
