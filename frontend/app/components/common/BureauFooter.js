'use client';

/**
 * Rodapé da tela de login (fundo sempre escuro): assinatura do Bureau com a versão.
 * v2.0.0 - usa AssinaturaBureau (skill bureau-logo); a versão deixou de ser texto fixo
 */

import AssinaturaBureau from './AssinaturaBureau';

export default function BureauFooter({ className = '' }) {
  return (
    <div className={`flex items-center justify-center ${className}`}>
      <AssinaturaBureau escura />
    </div>
  );
}
