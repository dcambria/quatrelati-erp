// =====================================================
// MiniAppEquipe - Chat da equipe (bit-intercom) no menu lateral
// v1.5.0 - Modo lateral: tema por postMessage, ações no cabeçalho e moldura grande para Nova conversa
// v1.4.0 - Cartão com rótulo "Conversas", cabeçalho como item do menu, ponto na lateral recolhida, alça de altura por usuário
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
import { createPortal } from 'react-dom';
import { MessageCircle, ChevronDown, Search, SquarePen, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

const CHAVE_ABERTO = 'quatrelati_mini_equipe_aberto';
const CHAVE_ALTURA = 'quatrelati_mini_equipe_altura'; // por usuário: sufixo _<id>
const ALTURA_MIN = 240;
const PASSO_TECLADO = 24;
const ACENTO = '#D4A017'; // dourado Quatrelati, enviado ao painel no modo lateral
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

// Acrescenta parâmetros à URL do painel antes do fragmento (o bilhete fica no #)
function comParametros(url, extras) {
  const u = new URL(url);
  Object.entries(extras).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

export default function MiniAppEquipe({ recolhidaLateral = false, aoExpandirLateral }) {
  const [config, setConfig] = useState(null);
  const [aberto, setAberto] = useState(true);
  const [naoLidas, setNaoLidas] = useState(0);
  const [aviso, setAviso] = useState(null); // 'primeiro_acesso' | 'recarregue'
  const renovou = useRef(false);
  const { user } = useAuth();
  const { theme } = useTheme();
  const [pronto, setPronto] = useState(false);
  const temaInicial = useRef(theme); // vai na URL só na montagem: mudar a URL recarregaria o quadro e gastaria o bilhete
  const [moldura, setMoldura] = useState(null); // URL da moldura grande (Nova conversa) ou null
  const iframeRef = useRef(null);
  const molduraRef = useRef(null);
  const [alturaPx, setAlturaPx] = useState(null); // null = automática (ocupa o espaço livre)
  const cartaoRef = useRef(null);
  const [arrastando, setArrastando] = useState(false);
  const chaveAltura = user?.id ? `${CHAVE_ALTURA}_${user.id}` : null;

  const limitar = (px) => Math.round(Math.min(Math.max(px, ALTURA_MIN), Math.max(ALTURA_MIN, window.innerHeight - 260)));

  const gravarAltura = useCallback((px) => {
    setAlturaPx(px);
    if (!chaveAltura) return;
    try {
      if (px === null) localStorage.removeItem(chaveAltura);
      else localStorage.setItem(chaveAltura, String(px));
    } catch { /* sem localStorage */ }
  }, [chaveAltura]);

  useEffect(() => {
    if (!chaveAltura) return;
    try {
      const n = parseInt(localStorage.getItem(chaveAltura), 10);
      setAlturaPx(Number.isFinite(n) ? limitar(n) : null);
    } catch { /* sem localStorage */ }
  }, [chaveAltura]);

  // O arraste ouve a janela inteira: o ponteiro passa por cima do iframe, que engoliria os eventos
  const comecarArraste = (e) => {
    if (!cartaoRef.current || e.button > 0) return;
    e.preventDefault();
    const inicio = { y: e.clientY, h: cartaoRef.current.getBoundingClientRect().height };
    setArrastando(true);
    const mover = (ev) => setAlturaPx(limitar(inicio.h + (inicio.y - ev.clientY))); // chat embaixo: para cima aumenta
    const soltar = () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
      setArrastando(false);
      if (cartaoRef.current) gravarAltura(limitar(cartaoRef.current.getBoundingClientRect().height));
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
  };
  const teclaAlca = (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown' && e.key !== 'Escape') return;
    e.preventDefault();
    if (e.key === 'Escape') return gravarAltura(null);
    const atual = alturaPx ?? cartaoRef.current?.getBoundingClientRect().height ?? ALTURA_MIN;
    gravarAltura(limitar(atual + (e.key === 'ArrowUp' ? PASSO_TECLADO : -PASSO_TECLADO)));
  };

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

  // ERP -> painel (modo lateral). Sempre com origem 'erp' e só para a origem que o backend informou
  const enviar = useCallback((msg) => {
    if (!config?.lateral) return;
    iframeRef.current?.contentWindow?.postMessage({ origem: 'erp', ...msg }, config.origem);
  }, [config]);

  const abrirMoldura = useCallback(() => {
    // A moldura é outro quadro, com bilhete próprio (o do quadro pequeno já foi gasto)
    fetch('/api/intercom/mini', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (c?.ativo) setMoldura(comParametros(c.url, { embutido: '1', lateral: '1', tema: document.documentElement.classList.contains('dark') ? 'dark' : 'light', abrir: 'nova-conversa' })); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!config) return undefined;
    const ouvir = (e) => {
      if (e.origin !== config.origem) return;
      if (e.data?.origem !== 'bit-intercom') return;
      // Recados da moldura grande: só o fechamento interessa
      if (molduraRef.current && e.source === molduraRef.current.contentWindow) {
        if (e.data.estado === 'fechar-moldura' || e.data.estado === 'sem-sessao') {
          setMoldura(null);
          if (typeof e.data.canal === 'string' && UUID.test(e.data.canal)) enviar({ acao: 'abrir-canal', canal: e.data.canal });
        }
        return;
      }
      if (e.data.estado === 'nao-lidas' && Number.isFinite(e.data.total)) {
        setNaoLidas(Math.max(0, Math.floor(e.data.total)));
      } else if (e.data.estado === 'pronto') {
        setPronto(true);
      } else if (e.data.estado === 'abrir-moldura' && e.data.acao === 'nova-conversa' && config.lateral) {
        abrirMoldura();
      } else if (e.data.estado === 'sem-sessao') {
        setPronto(false);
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
  }, [config, carregar, enviar, abrirMoldura]);

  // O tema vai depois do 'pronto' e a cada troca, sem recarregar o quadro
  useEffect(() => {
    if (pronto) enviar({ estado: 'tema', tema: theme === 'dark' ? 'escuro' : 'claro', acento: ACENTO });
  }, [pronto, theme, enviar]);

  // Esc fecha a moldura
  useEffect(() => {
    if (!moldura) return undefined;
    const tecla = (e) => { if (e.key === 'Escape') setMoldura(null); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [moldura]);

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
      className="min-w-[20px] h-5 px-1.5 rounded-full bg-quatrelati-blue-500 text-white dark:bg-quatrelati-gold-500 dark:text-gray-900 text-[11px] font-bold grid place-items-center"
    >
      {naoLidas > 99 ? '99+' : naoLidas}
    </span>
  );

  const aberta = aberto && !recolhidaLateral;
  const fixa = aberta && alturaPx !== null;

  // Uma árvore só, nas duas formas da lateral: o iframe nunca é remontado (o bilhete vale uma vez)
  return (
    <section
      aria-label="Chat da equipe"
      className={`flex flex-col border-t border-blue-200 dark:border-gray-800 ${
        recolhidaLateral ? 'flex-shrink-0' : `px-4 pt-3 pb-4 ${aberta && !fixa ? 'flex-1' : 'flex-shrink-0'}`
      }`}
    >
      {recolhidaLateral && (
        <button
          type="button"
          onClick={aoExpandirLateral}
          title={naoLidas > 0 ? `Chat da equipe (${naoLidas} não lidas)` : 'Chat da equipe'}
          className="relative w-full flex justify-center py-3 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
        >
          <span className="relative">
            <MessageCircle className="w-5 h-5" />
            {naoLidas > 0 && (
              <span
                data-testid="mini-equipe-ponto"
                className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-quatrelati-blue-500 dark:bg-quatrelati-gold-500 ring-2 ring-white dark:ring-gray-900"
              />
            )}
          </span>
        </button>
      )}
      {!recolhidaLateral && (
        <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-quatrelati-blue-600 dark:text-quatrelati-gold-500">
          Conversas
        </p>
      )}
      {/* Cartão: separa o chat do menu de navegação (respiro externo 16 px, cantos 10 px) */}
      <div
        ref={cartaoRef}
        data-testid="mini-equipe-cartao"
        style={fixa ? { height: alturaPx } : undefined}
        className={`relative flex-col overflow-hidden rounded-[10px] border border-blue-200 dark:border-gray-700 bg-white dark:bg-gray-900 ${
          recolhidaLateral ? 'hidden' : 'flex'
        } ${aberta ? (fixa ? 'flex-none' : 'flex-1 min-h-[280px]') : 'flex-none'}`}
      >
        {aberta && (
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label="Ajustar a altura do chat"
            aria-valuemin={ALTURA_MIN}
            aria-valuenow={alturaPx ?? undefined}
            tabIndex={0}
            title="Arraste para ajustar a altura. Duplo clique volta ao automático."
            onPointerDown={comecarArraste}
            onKeyDown={teclaAlca}
            onDoubleClick={() => gravarAltura(null)}
            className="absolute inset-x-0 top-0 z-10 h-3 cursor-row-resize touch-none flex items-start justify-center group focus:outline-none"
          >
            <span className="mt-1 h-1 w-8 rounded-full bg-gray-300 dark:bg-gray-600 group-hover:bg-quatrelati-blue-500 dark:group-hover:bg-quatrelati-gold-500 group-focus-visible:bg-quatrelati-blue-500 dark:group-focus-visible:bg-quatrelati-gold-500 transition-colors" />
          </div>
        )}
        {/* Cabeçalho igual a um item do menu: ícone, rótulo, selo na ponta (e, no modo lateral, as ações do chat) */}
        <div className="flex-shrink-0 flex items-center text-gray-600 dark:text-gray-400 pt-0.5">
          <button
            type="button"
            onClick={alternar}
            aria-expanded={aberto}
            className="flex-1 min-w-0 flex items-center gap-3 pl-3 pr-2 pt-3.5 pb-2.5 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <MessageCircle className="w-5 h-5 flex-shrink-0" />
            <span className="font-medium flex-1 text-left">Equipe</span>
            {selo}
            {!(config.lateral && aberta) && <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${aberto ? '' : '-rotate-90'}`} />}
          </button>
          {config.lateral && aberta && pronto && (
            <div className="flex items-center gap-0.5 pr-2 pt-1.5">
              <button type="button" onClick={() => enviar({ acao: 'buscar' })} aria-label="Buscar nas conversas" title="Buscar"
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
                <Search className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => enviar({ acao: 'nova-conversa' })} aria-label="Nova conversa" title="Nova conversa"
                className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-quatrelati-blue-600 dark:text-quatrelati-gold-500">
                <SquarePen className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
        {aviso === 'recarregue' && aberta && (
          <p role="status" className="px-3 py-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20">
            A conversa foi encerrada. Recarregue a página para voltar.
          </p>
        )}
        {/* Montado sempre; só some da vista quando recolhido, para o contador seguir andando */}
        <div className={aberta ? 'flex-1 min-h-0' : 'hidden'}>
          <iframe
            title="Chat da equipe"
            ref={iframeRef}
            src={config.lateral ? comParametros(config.url, { embutido: '1', lateral: '1', tema: temaInicial.current === 'dark' ? 'dark' : 'light' }) : config.url}
            sandbox={SANDBOX}
            allow="clipboard-write"
            loading="lazy"
            referrerPolicy="strict-origin"
            className={`w-full h-full border-0 bg-white dark:bg-gray-900 ${arrastando ? 'pointer-events-none' : ''}`}
          />
        </div>
      </div>
      {moldura && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-gray-900/60 p-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) setMoldura(null); }}
        >
          <div role="dialog" aria-modal="true" aria-label="Nova conversa" className="relative flex flex-col w-full max-w-3xl h-[80vh] overflow-hidden rounded-2xl border border-blue-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-2xl">
            <button type="button" onClick={() => setMoldura(null)} aria-label="Fechar" title="Fechar"
              className="absolute top-3 right-3 z-10 p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800">
              <X className="w-5 h-5" />
            </button>
            <iframe
              ref={molduraRef}
              title="Nova conversa"
              src={moldura}
              sandbox={SANDBOX}
              allow="clipboard-write"
              referrerPolicy="strict-origin"
              className="w-full h-full border-0 bg-white dark:bg-gray-900"
            />
          </div>
        </div>,
        document.body,
      )}
    </section>
  );
}
