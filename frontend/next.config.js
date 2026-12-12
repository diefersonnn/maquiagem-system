/** @type {import('next').NextConfig} */
const nextConfig = {
  // Site estático (pasta out/): a hospedagem (hoje a Vercel) só serve arquivos, sem servidor,
  // e o Firebase fica no plano gratuito (Spark). Todas as telas já rodam no navegador.
  output: 'export',
  images: { unoptimized: true },
  reactStrictMode: true,
}

module.exports = nextConfig
