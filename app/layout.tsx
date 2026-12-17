import type { Metadata } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import SessionProviderWrapper from "@/components/SessionProviderWrapper";
import MobileTabBar from '@/components/MobileTabBar'
import SupportChat from "@/components/SupportChat";
import AdminRail from "@/components/AdminRail";
import MobileBack from "@/components/MobileBack";
import EmailGate from "@/components/EmailGate";
import { Suspense } from "react";
import { PrivatePhaseBar } from "@/components/PrivatePhase";
import { LangProvider } from "@/components/LangProvider";
import { getLang } from "@/lib/i18n-server";
import { makeT } from "@/lib/i18n";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Texto de la interfaz: Plus Jakarta Sans (variable 200–800, OFL; archivos en app/fonts).
const jakarta = localFont({
  variable: "--font-jakarta",
  display: "swap",
  src: [
    { path: "./fonts/plus-jakarta-sans-latin-wght-normal.woff2", weight: "200 800", style: "normal" },
    { path: "./fonts/plus-jakarta-sans-latin-wght-italic.woff2", weight: "200 800", style: "italic" },
  ],
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["600", "700", "800"],
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang()
  const t = makeT(lang)
  return {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://reser-ve.com"),
  title: {
    default: t("RESER-VE | Posadas en Venezuela"),
    template: "%s | RESER-VE",
  },
  description: t("Encuentra y reserva posadas en Los Roques, Mérida, Mochima, Canaima, la Gran Sabana y más. Sin comisiones para el viajero."),
  keywords: ["posadas Venezuela", "Los Roques", "Canaima", "Mérida", "Mochima", "Morrocoy", "reservar posada", "turismo Venezuela"],
  openGraph: {
    title: t("RESER-VE | Posadas en Venezuela"),
    description: t("Encuentra y reserva posadas en Los Roques, Mérida, Mochima, Canaima y más."),
    url: "/",
    siteName: "RESER-VE",
    locale: lang === 'en' ? 'en_US' : 'es_VE',
    type: "website",
    images: [{ url: "/images/los-roques-hero.webp", width: 1200, height: 630, alt: t("Posadas de Venezuela") }],
  },
  twitter: {
    card: "summary_large_image",
    title: t("RESER-VE | Posadas en Venezuela"),
    description: t("Encuentra y reserva posadas en Venezuela."),
    images: ["/images/los-roques-hero.webp"],
  },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const lang = await getLang();
  return (
    <html
      lang={lang}
      className={`${geistSans.variable} ${geistMono.variable} ${jakarta.variable} ${playfair.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
          {/* Datos estructurados para Google: nombre del sitio, logo y buscador interno. */}
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify([
              {
                '@context': 'https://schema.org', '@type': 'Organization',
                name: 'RESER-VE', url: 'https://reser-ve.com', logo: 'https://reser-ve.com/logo-512.png',
                email: 'hola@reser-ve.com', sameAs: ['https://www.instagram.com/reserve.venezuela/'],
              },
              {
                '@context': 'https://schema.org', '@type': 'WebSite',
                name: 'RESER-VE', alternateName: 'RESER-VE Posadas de Venezuela', url: 'https://reser-ve.com',
                potentialAction: { '@type': 'SearchAction', target: 'https://reser-ve.com/buscar?q={search_term_string}', 'query-input': 'required name=search_term_string' },
              },
            ]) }}
          />
          <SessionProviderWrapper>
          <LangProvider lang={lang}>
            <PrivatePhaseBar />
            {children}
            <SupportChat />
            <Suspense><AdminRail /></Suspense>
            <MobileBack />
            <EmailGate />
            <MobileTabBar />
            </LangProvider>
          </SessionProviderWrapper>
        </body>
    </html>
  );
}
