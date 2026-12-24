// =====================================================
// MiniAppEquipe - Chat da equipe (bit-intercom) flutuante, à direita da tela
// v2.0.0 - Sai da lateral: botão de chat no canto e painel à direita. A lateral de 288 px não
//          comportava o painel do bit-intercom (largura mínima de 320 px) e dava rolagem lateral;
//          o painel flutuante tem largura própria e o menu volta a ocupar a lateral inteira
// v1.5.0 - Modo lateral: tema por postMessage, ações no cabeçalho e moldura grande para Nova conversa
// v1.4.0 - Cartão com rótulo, ponto na lateral recolhida, alça de altura (removida na 2.0.0)
// v1.0.0 - Painel compacto do bit-intercom embutido; liga por INTERCOM_MINI_TOKEN no backend
// =====================================================
//
// Nasce desligado: só aparece quando GET /api/intercom/mini devolve ativo. O iframe fica
// montado uma vez só, mesmo com o painel fechado (visibility:hidden, e não display:none, para
// o quadro carregar e o contador de não lidas continuar andando; o painel avisa por postMessage).
//
// Contrato com a /mini do bit-intercom (docs/api/contrato-servico.md, seções 7 e 7.8, no bit-intercom):
//   - sem cookie: o servidor do ERP troca um token de serviço por um bilhete de uso único
//     (vale 60 s) e devolve a URL do iframe com o bilhete no fragmento (#bilhete=...);
//   - painel -> ERP, por postMessage, sempre com origem 'bit-intercom':
//       { estado: 'pronto' }, { estado: 'sem-sessao', motivo }, { estado: 'nao-lidas', total },
//       { estado: 'abrir-moldura', acao: 'nova-conversa' }, { estado: 'fechar-moldura', canal? }
//   - ERP -> painel (modo lateral, origem 'erp'): { acao: 'buscar' | 'nova-conversa' },
//       { estado: 'tema', tema, acento }, { acao: 'abrir-canal', canal }
// O bilhete só serve uma vez: por isso a URL do iframe não muda depois de montada. Se o painel
// avisa 'sem-sessao', o ERP pede um bilhete novo uma vez. A origem é checada contra a que o
// backend informou.
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircle, Search, SquarePen, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

const PREFIXO_ALTURA_ANTIGA = 'quatrelati_mini_equipe_altura'; // da alça da 1.11 (por usuário); limpa na montagem
const CHAVE_ABERTO_ANTIGA = 'quatrelati_mini_equipe_aberto';
const ACENTO = '#D4A017'; // dourado Quatrelati, enviado ao painel no modo lateral
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SANDBOX = 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox';

// Acrescenta parâmetros à URL do painel antes do fragmento (o bilhete fica no #)
function comParametros(url, extras) {
  const u = new URL(url);
  Object.entries(extras).forEach(([k, v]) => u.searchParams.set(k, v));
  return u.toString();
}

export default function MiniAppEquipe() {
  const [config, setConfig] = useState(null);
  const [aberto, setAberto] = useState(false);
  const [naoLidas, setNaoLidas] = useState(0);
  const [aviso, setAviso] = useState(null); // 'primeiro_acesso' | 'recarregue'
  const [pronto, setPronto] = useState(false);
  const [moldura, setMoldura] = useState(null); // URL da moldura grande (Nova conversa) ou null
  const renovou = useRef(false);
  const { user } = useAuth();
  const { theme } = useTheme();
  const temaInicial = useRef(theme); // vai na URL só na montagem: mudar a URL recarregaria o quadro e gastaria o bilhete
  const iframeRef = useRef(null);
  const molduraRef = useRef(null);
  const botaoRef = useRef(null);
  const fecharRef = useRef(null);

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
  }, [carregar]);

  useEffect(() => {
    // A altura da alça (1.11) e o "aberto" da lateral não existem mais: limpa o que ficou guardado
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(PREFIXO_ALTURA_ANTIGA) || k === CHAVE_ABERTO_ANTIGA)
        .forEach((k) => localStorage.removeItem(k));
    } catch { /* sem localStorage */ }
  }, [user?.id]);

  // ERP -> painel (modo lateral). Sempre com origem 'erp' e só para a origem que o backend informou
  const enviar = useCallback((msg) => {
    if (!config?.lateral) return;
    iframeRef.current?.contentWindow?.postMessage({ origem: 'erp', ...msg }, config.origem);
  }, [config]);

  const abrirMoldura = useCallback(() => {
    // A moldura é outro quadro, com bilhete próprio (o do quadro pequeno já foi gasto)
    fetch('/api/intercom/mini', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => {
        if (!c?.ativo) return;
        const tema = document.documentElement.classList.contains('dark') ? 'dark' : 'light';
        setMoldura(comParametros(c.url, { embutido: '1', lateral: '1', tema, abrir: 'nova-conversa' }));
      })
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

  const fechar = useCallback(() => {
    setAberto(false);
    botaoRef.current?.focus(); // devolve o foco ao botão que abriu
  }, []);

  // Esc fecha primeiro a moldura e, depois, o painel
  useEffect(() => {
    if (!moldura && !aberto) return undefined;
    const tecla = (e) => {
      if (e.key !== 'Escape') return;
      if (moldura) setMoldura(null);
      else fechar();
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [moldura, aberto, fechar]);

  useEffect(() => {
    if (aberto) fecharRef.current?.focus();
  }, [aberto]);

  if (!config && aviso !== 'primeiro_acesso') return null;

  const selo = naoLidas > 0 && (
    <span
      data-testid="mini-equipe-contador"
      className="min-w-[20px] h-5 px-1.5 rounded-full bg-quatrelati-blue-500 text-white dark:bg-quatrelati-gold-500 dark:text-gray-900 text-[11px] font-bold grid place-items-center shadow ring-2 ring-white dark:ring-gray-900"
    >
      {naoLidas > 99 ? '99+' : naoLidas}
    </span>
  );

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => (aberto ? fechar() : setAberto(true))}
        aria-expanded={aberto}
        aria-controls="mini-equipe-painel"
        aria-label={naoLidas > 0 ? `Chat da equipe, ${naoLidas} não lidas` : 'Chat da equipe'}
        title="Chat da equipe"
        className={`fixed bottom-4 right-4 z-40 print:hidden w-14 h-14 rounded-full grid place-items-center shadow-lg transition-colors
          bg-quatrelati-blue-500 text-white hover:bg-quatrelati-blue-600 dark:bg-quatrelati-gold-500 dark:text-gray-900 dark:hover:bg-quatrelati-gold-400
          focus:outline-none focus-visible:ring-4 focus-visible:ring-quatrelati-blue-300 dark:focus-visible:ring-quatrelati-gold-300
          ${aberto ? 'max-sm:hidden' : ''}`}
      >
        <MessageCircle className="w-6 h-6" />
        {naoLidas > 0 && <span className="absolute -top-1.5 -right-1.5">{selo}</span>}
      </button>

      {/* Painel: fica montado mesmo fechado (visibility), para o contador seguir andando.
          Celular: tela cheia. Desktop: 400 px à direita, acima do botão. */}
      <section
        id="mini-equipe-painel"
        aria-label="Chat da equipe"
        aria-hidden={!aberto}
        className={`fixed z-50 print:hidden flex flex-col overflow-hidden bg-white dark:bg-gray-900 border-blue-200 dark:border-gray-700
          inset-0 sm:inset-auto sm:right-4 sm:bottom-[88px] sm:w-[400px] sm:h-[min(640px,calc(100dvh-112px))] sm:rounded-xl sm:border sm:shadow-2xl
          ${aberto ? '' : 'invisible pointer-events-none'}`}
      >
        <div className="flex-shrink-0 flex items-center gap-2 h-12 pl-4 pr-2 border-b border-blue-200 dark:border-gray-700 text-gray-700 dark:text-gray-200">
          <MessageCircle className="w-5 h-5 flex-shrink-0 text-quatrelati-blue-600 dark:text-quatrelati-gold-500" />
          <span className="font-semibold flex-1 truncate">Equipe</span>
          {config?.lateral && pronto && (
            <>
              <button type="button" onClick={() => enviar({ acao: 'buscar' })} aria-label="Buscar nas conversas" title="Buscar"
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
                <Search className="w-4 h-4" />
              </button>
              <button type="button" onClick={() => enviar({ acao: 'nova-conversa' })} aria-label="Nova conversa" title="Nova conversa"
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-quatrelati-blue-600 dark:text-quatrelati-gold-500">
                <SquarePen className="w-4 h-4" />
              </button>
            </>
          )}
          <button ref={fecharRef} type="button" onClick={fechar} aria-label="Fechar o chat" title="Fechar"
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        {aviso === 'recarregue' && (
          <p role="status" className="px-4 py-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20">
            A conversa foi encerrada. Recarregue a página para voltar.
          </p>
        )}

        {config ? (
          <iframe
            ref={iframeRef}
            title="Chat da equipe"
            src={config.lateral ? comParametros(config.url, { embutido: '1', lateral: '1', tema: temaInicial.current === 'dark' ? 'dark' : 'light' }) : config.url}
            sandbox={SANDBOX}
            allow="clipboard-write"
            referrerPolicy="strict-origin"
            className="flex-1 min-h-0 w-full border-0 bg-white dark:bg-gray-900"
          />
        ) : (
          // A pessoa ainda não entrou uma vez no espaço da equipe no bit-intercom
          <p className="p-4 text-sm text-gray-600 dark:text-gray-400">
            Para conversar com a equipe, entre uma vez no bit-intercom.
          </p>
        )}
      </section>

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
    </>
  );
}
