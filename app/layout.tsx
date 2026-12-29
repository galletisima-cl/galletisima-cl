import type { Metadata } from "next";
import { Suspense } from "react";
import { Fredoka, Nunito } from "next/font/google";
import { createClient } from "@supabase/supabase-js";
import "./globals.css";
import "./animaciones.css";
import "./admin/admin.css";
import "./admin/orders.css";
import "./admin/discounts.css";
import "./admin/emails.css";
import PublicFooter from "../components/PublicFooter";
import AvisoVacaciones from "../components/AvisoVacaciones";
import MetaPixel from "../components/MetaPixel";
import GoogleAnalytics from "../components/GoogleAnalytics";
import { ScrollReveal } from "../components/Reveal";
import { SITE_NAME, SITE_URL, jsonLd, organizationStructuredData } from "../lib/seo";

const fredoka = Fredoka({ subsets: ["latin", "latin-ext"], weight: "variable", variable: "--font-title", display: "swap" });
const nunito = Nunito({ subsets: ["latin", "latin-ext"], weight: "variable", variable: "--font-body", display: "swap" });

async function getInitialHeroImages() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return { desktop: "", mobile: "" };
  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
    const { data, error } = await supabase
      .from("site_settings")
      .select("key,value")
      .in("key", ["hero_banner_url", "hero_mobile_banner_url"]);
    if (error) return { desktop: "", mobile: "" };
    const settings = Object.fromEntries(
      (data || []).map(({ key: settingKey, value }) => [settingKey, value]),
    );
    return {
      desktop: settings.hero_banner_url || "",
      mobile: settings.hero_mobile_banner_url || settings.hero_banner_url || "",
    };
  } catch {
    return { desktop: "", mobile: "" };
  }
}

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Galletísima | Cortadores de galletas impresos en 3D en Chile",
  description: "Cortadores y moldes de galletas impresos en 3D en Chile: Navidad, personajes, baby shower y diseños personalizados sin costo extra. Envíos a todo Chile.",
  openGraph: { siteName: SITE_NAME, locale: "es_CL", type: "website", images: [{ url: "/galletisima-logo.png" }] },
  icons: { icon: "/icon.png", apple: "/apple-icon.png" },
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const heroImages = await getInitialHeroImages();
  const initialHeroStyles = {
    "--initial-hero-desktop": heroImages.desktop ? `url(${heroImages.desktop})` : "none",
    "--initial-hero-mobile": heroImages.mobile ? `url(${heroImages.mobile})` : "none",
  } as React.CSSProperties;
  return <html lang="es"><body className={`${nunito.variable} ${fredoka.variable}`} style={initialHeroStyles}><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(organizationStructuredData()) }} /><ScrollReveal />{children}<PublicFooter /><AvisoVacaciones /><Suspense fallback={null}><MetaPixel /></Suspense><Suspense fallback={null}><GoogleAnalytics /></Suspense></body></html>;
}
