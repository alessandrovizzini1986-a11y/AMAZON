import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // i file del Vademecum sono letti con fs a runtime: vanno inclusi nel bundle delle route
  outputFileTracingIncludes: {
    "/vademecum": ["./content/vademecum/**"],
    "/vademecum/[slug]": ["./content/vademecum/**"],
    "/api/vademecum/search-index": ["./content/vademecum/**"],
    "/vademecum/img/[name]": ["./content/vademecum/img/**"],
    "/api/assistente": ["./content/vademecum/*.md"],
  },
  // pdf.js (fatture Amazon) gira solo nel browser: il modulo "canvas" di Node non serve
  webpack: (config) => {
    config.resolve.alias = { ...(config.resolve.alias ?? {}), canvas: false };
    return config;
  },
  // sito privato: ogni risposta dice ai motori (di ricerca e di IA) di non indicizzare, non archiviare e non usare i contenuti
  async headers() {
    return [
      { source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex, noai, noimageai" }] },
      // il riquadro del giro dal telefono si può aprire solo dentro la pagina del portale Amazon, in nessun altro sito
      { source: "/giro-portale/telefono", headers: [{ key: "Content-Security-Policy", value: "frame-ancestors https://logistics.amazon.it" }] },
    ];
  },
  experimental: {
    // pagine preparate in anticipo (al passaggio del mouse) valide 1 minuto invece di 5: così non si vedono dati vecchi
    staleTimes: { static: 60 },
    serverActions: {
      // gli import Excel/CSV possono superare il limite di default (1MB)
      bodySizeLimit: "10mb",
    },
  },
};

export default nextConfig;
