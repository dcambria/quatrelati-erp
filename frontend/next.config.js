/** @type {import('next').NextConfig} */
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
});

// Cabeçalhos de segurança das páginas (a API já recebe os do helmet).
// A CSP aqui cobre só o que não depende de origens externas: quem pode embutir a tela,
// para onde formulários enviam e o que a tag <base> e <object> podem fazer. Uma política
// completa de script-src/img-src exige mapear Leaflet, OpenStreetMap, Google Fonts, ViaCEP,
// IBGE e Gravatar e usar nonce no Next; sem isso quebraria telas, então não entra às cegas.
const cabecalhosDeSeguranca = [
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

const nextConfig = {
  reactStrictMode: true,
  // Versão do software exibida no rodapé: a mesma do package.json (e do /health do backend)
  env: { NEXT_PUBLIC_APP_VERSION: require('./package.json').version },
  output: 'standalone',
  // O preflight.sh compila em outra pasta para não pisar no .next de um `next dev` aberto
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async headers() {
    return [{ source: '/:path*', headers: cabecalhosDeSeguranca }]
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: process.env.NEXT_PUBLIC_API_URL
          ? `${process.env.NEXT_PUBLIC_API_URL}/:path*`
          : 'http://localhost:3001/api/:path*',
      },
    ]
  },
}

module.exports = withPWA(nextConfig)
