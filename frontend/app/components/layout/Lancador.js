// =====================================================
// Lançador "Seus apps" (Web Component do @bureau/auth-rp)
// v1.0.0 - O componente e a lista vêm do backend, na mesma origem
// (/api/auth/cabecalho); o token da pessoa nunca chega ao navegador.
// =====================================================

'use client';

import Script from 'next/script';

const ROTA = '/api/auth/cabecalho';

export default function Lancador() {
  return (
    <>
      <Script src={`${ROTA}/cabecalho.js`} strategy="afterInteractive" />
      <bit-lancador rota={ROTA}></bit-lancador>
    </>
  );
}
