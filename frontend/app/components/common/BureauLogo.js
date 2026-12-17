'use client';

/**
 * Rodapé das telas do sistema: assinatura do Bureau com a versão do software.
 * v2.0.0 - usa AssinaturaBureau (skill bureau-logo)
 */

import AssinaturaBureau from './AssinaturaBureau';

export default function BureauLogo({ className = '' }) {
  return (
    <footer className={`flex items-center justify-center py-4 ${className}`}>
      <AssinaturaBureau />
    </footer>
  );
}
