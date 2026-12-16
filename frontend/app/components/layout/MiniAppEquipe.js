// =====================================================
// MiniAppEquipe - Chat da equipe (bit-intercom) no menu lateral
// v1.0.0 - Painel compacto do bit-intercom embutido; liga por INTERCOM_MINI_URL no backend
// =====================================================
//
// Fica entre o menu e o usuário, no espaço livre da lateral. Nasce desligado: só aparece
// quando GET /api/intercom/mini devolve ativo. O iframe fica montado mesmo recolhido, para o
// contador de não lidas continuar andando (o painel avisa por postMessage).
//
// Contrato com o painel compacto (pedido à sessão do bit-intercom):
//   painel -> ERP: { tipo: 'bit-intercom:nao-lidas', total: number }
//   ERP -> painel: o tema vai na URL (?tema=claro|escuro)
// A origem da mensagem é checada contra a origem devolvida pelo backend.
'use client';

import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, ChevronDown } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';

const CHAVE_ABERTO = 'quatrelati_mini_equipe_aberto';

export default function MiniAppEquipe({ recolhidaLateral = false, aoExpandirLateral }) {
  const { theme } = useTheme();
  const [config, setConfig] = useState(null);
  const [aberto, setAberto] = useState(true);
  const [naoLidas, setNaoLidas] = useState(0);

  useEffect(() => {
    let vivo = true;
    fetch('/api/intercom/mini')
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (vivo && c?.ativo) setConfig(c); })
      .catch(() => {});
    try {
      if (localStorage.getItem(CHAVE_ABERTO) === 'false') setAberto(false);
    } catch { /* sem localStorage */ }
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    if (!config) return undefined;
    const ouvir = (e) => {
      if (e.origin !== config.origem) return;
      if (e.data?.tipo === 'bit-intercom:nao-lidas' && Number.isFinite(e.data.total)) {
        setNaoLidas(Math.max(0, Math.floor(e.data.total)));
      }
    };
    window.addEventListener('message', ouvir);
    return () => window.removeEventListener('message', ouvir);
  }, [config]);

  const src = useMemo(() => {
    if (!config) return null;
    const u = new URL(config.url);
    u.searchParams.set('tema', theme === 'dark' ? 'escuro' : 'claro');
    return u.toString();
  }, [config, theme]);

  if (!config) return null;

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
      className="flex-shrink-0 border-t border-blue-200 dark:border-gray-800"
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
      <div className={aberto && !recolhidaLateral ? 'block' : 'hidden'}>
        <iframe
          title="Chat da equipe"
          src={src}
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="clipboard-write"
          loading="lazy"
          referrerPolicy="strict-origin"
          className="w-full border-0 bg-white dark:bg-gray-900"
          style={{ height: 'min(360px, 30vh)' }}
        />
      </div>
    </section>
  );
}
