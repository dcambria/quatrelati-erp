'use client';

/**
 * ===========================================
 * Assinatura do Bureau de Tecnologia (skill bureau-logo)
 * Texto "Desenvolvido por" + logo SVG inline + versão do software.
 * Sequência CLI-CK no hover: "_" pisca 600ms, seta clica 300ms,
 * tons de 587Hz (120ms) e 880Hz (210ms), 50ms cada. O som só sai depois
 * de um gesto real na página; prefers-reduced-motion desliga tudo.
 * As cores vêm de .bit-assinatura em globals.css (paleta Quatrelati).
 * ===========================================
 */

import { useRef, useEffect } from 'react';

const VERSAO = process.env.NEXT_PUBLIC_APP_VERSION;

function useCliCk(linkRef) {
  useEffect(() => {
    const link = linkRef.current;
    if (!link) return undefined;
    const reduzido = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const seta = link.querySelector('.bit-logo__seta');
    const underscore = link.querySelector('.bit-logo__underscore');
    let audio = null;
    let animando = false;
    const timers = [];

    const contexto = () => {
      if (!Ctx) return null;
      if (!audio) audio = new Ctx();
      if (audio.state === 'suspended') audio.resume();
      return audio;
    };
    const gestos = ['click', 'pointerdown', 'keydown', 'touchstart'];
    const destravar = () => {
      contexto();
      gestos.forEach((g) => document.removeEventListener(g, destravar));
    };
    gestos.forEach((g) => document.addEventListener(g, destravar, { passive: true }));

    const tom = (freq, dur, vol) => {
      const ctx = contexto();
      if (!ctx || ctx.state !== 'running') return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    };

    const sequencia = () => {
      if (animando || reduzido) return;
      animando = true;
      underscore.classList.add('is-blink');
      timers.push(setTimeout(() => {
        underscore.classList.remove('is-blink');
        seta.classList.add('is-click');
        timers.push(setTimeout(() => tom(587, 0.05, 0.03), 120));
        timers.push(setTimeout(() => tom(880, 0.05, 0.024), 210));
        timers.push(setTimeout(() => { seta.classList.remove('is-click'); animando = false; }, 300));
      }, 600));
    };

    link.addEventListener('mouseenter', sequencia);
    link.addEventListener('focus', sequencia);
    link.addEventListener('touchstart', sequencia, { passive: true });
    return () => {
      link.removeEventListener('mouseenter', sequencia);
      link.removeEventListener('focus', sequencia);
      link.removeEventListener('touchstart', sequencia);
      gestos.forEach((g) => document.removeEventListener(g, destravar));
      timers.forEach(clearTimeout);
      if (audio) audio.close();
    };
  }, [linkRef]);
}

export default function AssinaturaBureau({ escura = false, className = '' }) {
  const linkRef = useRef(null);
  useCliCk(linkRef);

  return (
    <a
      ref={linkRef}
      className={`bit-assinatura ${escura ? 'bit-assinatura--escura' : ''} ${className}`}
      href="https://bureau-it.com/"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Bureau de Tecnologia — desenvolvimento (abre em nova aba)"
    >
      <span className="bit-assinatura__texto">Desenvolvido por</span>
      <svg className="bit-logo" viewBox="0 0 123.81 123.81" role="img" aria-label="it_" focusable="false">
        <polygon className="bit-logo__seta" points="16.59 44.68 16.59 87.58 28.69 71.86 45.68 71.86 16.59 44.68" />
        <path className="bit-logo__it" d="M67.86,72.32q-5,0-7.55-2.33c-1.72-1.55-2.58-3.95-2.58-7.22v-9.2H54.59V45h3.14V38.29H68.89V45h6.17v8.57H68.89v6.72a2.73,2.73,0,0,0,.69,2.12,2.93,2.93,0,0,0,2,.61A8.43,8.43,0,0,0,75,62.23V70.8a12.7,12.7,0,0,1-3.18,1.1A17.78,17.78,0,0,1,67.86,72.32Z" />
        <rect className="bit-logo__it" x="41.13" y="36.23" width="11.16" height="6.86" />
        <polygon className="bit-logo__it" points="41.13 45 41.13 64.03 49.44 71.73 52.29 71.73 52.29 45 41.13 45" />
        <path className="bit-logo__underscore" d="M78.18,73.48h29v5.58h-29Z" />
      </svg>
      {VERSAO && <span className="bit-assinatura__versao">v{VERSAO}</span>}
    </a>
  );
}
