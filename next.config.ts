import type { NextConfig } from "next";

// Cabeceras de seguridad para todas las respuestas:
// HTTPS obligatorio, nada de incrustar la web en otros sitios (clickjacking), sin "adivinar"
// tipos de archivo, sin plugins y sin formularios que envíen datos a otros dominios.
const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Fotos de las posadas en versión ligera (components/FotoPosada.tsx). Pocos anchos y un mes de
  // caché, para no gastar el cupo gratuito de Vercel (5.000 transformaciones al mes).
  images: {
    remotePatterns: [{ protocol: "https", hostname: "gbx1hz8nzzgvkuoy.public.blob.vercel-storage.com", pathname: "/posadas/**", search: "" }],
    localPatterns: [],
    deviceSizes: [640, 828, 1200, 1800],
    imageSizes: [384],
    qualities: [75],
    formats: ["image/webp"],
    minimumCacheTTL: 2678400,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
