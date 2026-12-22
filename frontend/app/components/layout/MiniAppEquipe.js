// =====================================================
// MiniAppEquipe - Chat da equipe (bit-intercom) no menu lateral
// v1.3.0 - Altura variável: o chat ocupa todo o espaço livre da lateral (mínimo 320 px)
// v1.2.0 - Primeiro acesso e segundo sem-sessao mostram aviso em vez de insistir
// v1.1.0 - Contrato real da /mini: bilhete de uso único e recados com origem bit-intercom
// v1.0.0 - Painel compacto do bit-intercom embutido; liga por INTERCOM_MINI_TOKEN no backend
// =====================================================
//
// Fica entre o menu e o usuário, no espaço livre da lateral. Nasce desligado: só aparece
// quando GET /api/intercom/mini devolve ativo. O iframe fica montado mesmo recolhido, para o
// contador de não lidas continuar andando (o painel avisa por postMessage).
//
// Contrato com a /mini do bit-intercom (docs/api/contrato-servico.md, seção 7, no bit-intercom):
//   - sem cookie: o servidor do ERP troca um token de serviço por um bilhete de uso único
//     (vale 60 s) e devolve a URL do iframe com o bilhete no fragmento (#bilhete=...);
//   - painel -> ERP, por postMessage, sempre com origem 'bit-intercom':
//       { estado: 'pronto', usuario }, { estado: 'sem-sessao', motivo },
//       { estado: 'nao-lidas', total }
// O bilhete só serve uma vez: por isso a URL do iframe não muda depois de montada (nada de
// parâmetro de tema na URL, que recarregaria o quadro e gastaria o bilhete). Se o painel
// avisa 'sem-sessao', o ERP pede um bilhete novo uma vez. A origem é checada contra a que
// o backend informou.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, ChevronDown } from 'lucide-react';

const CHAVE_ABERTO = 'quatrelati_mini_equipe_aberto';

export default function MiniAppEquipe({ recolhidaLateral = false, aoExpandirLateral }) {
  const [config, setConfig] = useState(null);
  const [aberto, setAberto] = useState(true);
  const [naoLidas, setNaoLidas] = useState(0);
  const [aviso, setAviso] = useState(null); // 'primeiro_acesso' | 'recarregue'
  const renovou = useRef(false);

  const carregar = useCallback(() => {
    fetch('/api/intercom/mini', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (c?.ativo) setConfig(c);
        else if (c?.motivo === 'primeiro_acesso') setAviso('primeiro_acesso');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    carregar();
    try {
      if (localStorage.getItem(CHAVE_ABERTO) === 'false') setAberto(false);
    } catch { /* sem localStorage */ }
  }, [carregar]);

  useEffect(() => {
    if (!config) return undefined;
    const ouvir = (e) => {
      if (e.origin !== config.origem) return;
      if (e.data?.origem !== 'bit-intercom') return;
      if (e.data.estado === 'nao-lidas' && Number.isFinite(e.data.total)) {
        setNaoLidas(Math.max(0, Math.floor(e.data.total)));
      } else if (e.data.estado === 'sem-sessao') {
        if (!renovou.current) {
          // O bilhete venceu ou já foi usado: pede outro, uma vez só, para não entrar em laço
          renovou.current = true;
          carregar();
        } else {
          // Segunda vez (sessão passou de 12 h ou o espaço foi desligado): não insiste
          setAviso('recarregue');
        }
      }
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, [config, carregar]);

  if (!config && aviso !== 'primeiro_acesso') return null;

  // A pessoa ainda não entrou uma vez no espaço da equipe no bit-intercom
  if (!config) {
    return (
      <section aria-label="Chat da equipe" className="flex-shrink-0 border-t border-blue-200 dark:border-gray-800 px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
        {!recolhidaLateral && 'Para conversar com a equipe, entre uma vez no bit-intercom.'}
      </section>
    );
  }

  const alternar = () => {
    setAberto((v) => {
      try { localStorage.setItem(CHAVE_ABERTO, String(!v)); } catch { /* sem localStorage */ }
      return !v;
    });
  };

  const selo = naoLidas > 0 && (
    <span
      data-testid="mini-equipe-contador"
      className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[11px] font-bold grid place-items-center"
    >
      {naoLidas > 99 ? '99+' : naoLidas}
    </span>
  );

  return (
    <section
      aria-label="Chat da equipe"
      className={`border-t border-blue-200 dark:border-gray-800 flex flex-col ${
        aberto && !recolhidaLateral ? 'flex-1 min-h-[320px]' : 'flex-shrink-0'
      }`}
    >
      {recolhidaLateral ? (
        <button
          type="button"
          onClick={aoExpandirLateral}
          title="Chat da equipe"
          className="relative w-full flex justify-center py-3 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <MessageCircle className="w-5 h-5" />
          {naoLidas > 0 && <span className="absolute top-1.5 right-4">{selo}</span>}
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={alternar}
            aria-expanded={aberto}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800/60"
          >
            <MessageCircle className="w-4 h-4 text-quatrelati-blue-500 dark:text-quatrelati-gold-500" />
            <span className="flex-1 text-left">Equipe</span>
            {selo}
            <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${aberto ? '' : '-rotate-90'}`} />
          </button>
        </>
      )}
      {/* Montado sempre; só some da vista quando recolhido, para o contador seguir andando */}
      {aviso === 'recarregue' && aberto && !recolhidaLateral && (
        <p role="status" className="px-4 py-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20">
          A conversa foi encerrada. Recarregue a página para voltar.
        </p>
      )}
      <div className={aberto && !recolhidaLateral ? 'flex-1 min-h-0' : 'hidden'}>
        <iframe
          title="Chat da equipe"
          src={config.url}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="clipboard-write"
          loading="lazy"
          referrerPolicy="strict-origin"
          className="w-full h-full border-0 bg-white dark:bg-gray-900"
        />
      </div>
    </section>
  );
}
