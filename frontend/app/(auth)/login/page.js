'use client';

/**
 * ===========================================
 * Quatrelati - Tela de Login
 * Design Apple HIG com Glassmorphism
 * v3.0.0 - Login pelo bit-auth (sem senha local)
 * ===========================================
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Loader2, ShieldCheck, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import BureauFooter from '../../components/common/BureauFooter';

export default function LoginPage() {
  const { isAuthenticated, loading: authLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.push('/');
    }
  }, [isAuthenticated, authLoading, router]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-quatrelati-blue-950 via-quatrelati-blue-900 to-quatrelati-blue-950">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-quatrelati-gold-500/20 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-quatrelati-gold-400 animate-spin" />
          </div>
          <p className="text-white/60 text-sm">Carregando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-quatrelati-blue-950 via-quatrelati-blue-900 to-quatrelati-blue-950 p-4 overflow-hidden">
      {/* Background com efeitos */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        {/* Gradientes base */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-quatrelati-blue-800/40 via-transparent to-transparent" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,_var(--tw-gradient-stops))] from-quatrelati-blue-900/50 via-transparent to-transparent" />

        {/* Orbs dourados animados */}
        <div className="absolute top-[10%] right-[15%] w-[500px] h-[500px] bg-quatrelati-gold-500/15 rounded-full blur-[120px] animate-pulse-slow" />
        <div className="absolute bottom-[15%] left-[10%] w-[400px] h-[400px] bg-quatrelati-gold-400/10 rounded-full blur-[100px] animate-pulse-slow [animation-delay:1s]" />
        <div className="absolute top-[40%] right-[5%] w-[300px] h-[300px] bg-quatrelati-gold-600/10 rounded-full blur-[80px] animate-pulse-slow [animation-delay:2s]" />

        {/* Orbs azuis */}
        <div className="absolute top-[5%] left-[25%] w-[600px] h-[600px] bg-quatrelati-blue-600/5 rounded-full blur-[150px]" />
        <div className="absolute bottom-[10%] right-[20%] w-[400px] h-[400px] bg-quatrelati-blue-500/5 rounded-full blur-[100px]" />

        {/* Grid sutil */}
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:60px_60px]" />
      </div>

      <div className="w-full max-w-md relative flex-1 flex flex-col justify-center">
        {/* Logo com animacao */}
        <div className="text-center mb-8 animate-fade-in-up">
          <div className="inline-block mb-6 transform hover:scale-105 transition-transform duration-300">
            <Image
              src="/logo-quatrelati-login.png"
              alt="Quatrelati"
              width={280}
              height={130}
              className="object-contain drop-shadow-[0_0_40px_rgba(212,160,23,0.4)]"
              priority
            />
          </div>
          <p className="text-quatrelati-gold-300/80 font-medium text-base tracking-wide">
            Sistema de Gestao de Pedidos
          </p>
        </div>

        {/* Card glassmorphism */}
        <div className="relative animate-fade-in-up [animation-delay:0.1s]">
          {/* Glow effect */}
          <div className="absolute -inset-1 bg-gradient-to-r from-quatrelati-gold-500/20 via-quatrelati-blue-600/10 to-quatrelati-gold-500/20 rounded-3xl blur-xl opacity-60" />

          {/* Card */}
          <div className="relative bg-white/[0.07] backdrop-blur-2xl rounded-3xl p-8 border border-white/10 shadow-2xl shadow-black/20">
            <div className="text-center mb-8">
              <h2 className="text-2xl font-semibold text-white mb-2">
                Bem-vindo de volta
              </h2>
              <p className="text-white/50 text-sm">
                O acesso é pelo bit-auth, o login único do Bureau
              </p>
            </div>

            {/* Navegação de topo: o servidor responde com redirecionamento ao bit-auth */}
            <a
              href="/api/auth/entrar"
              className="
                w-full py-3.5 px-6 rounded-xl
                bg-gradient-to-r from-quatrelati-gold-500 to-quatrelati-gold-600
                text-white font-semibold
                hover:from-quatrelati-gold-400 hover:to-quatrelati-gold-500
                transition-all duration-200
                flex items-center justify-center gap-2
              "
            >
              <ShieldCheck className="w-5 h-5" />
              Entrar com bit-auth
              <ArrowRight className="w-5 h-5" />
            </a>

            {/* Footer do card */}
            <div className="mt-8 pt-6 border-t border-white/10">
              <p className="text-xs text-center text-white/30">
                Laticinio Quatrelati - Fabricando Manteiga para Industria e Food Service
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bureau footer */}
      <BureauFooter className="relative z-10 mt-8" variant="dark" />
    </div>
  );
}
