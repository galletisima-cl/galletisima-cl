import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_NAME, SITE_URL, publicSupabase, readSlug } from "../../../lib/seo";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const slug = readSlug((await params).slug);
  const supabase = publicSupabase();
  if (!supabase || !slug) return {};
  const { data } = await supabase.from("categories").select("name").eq("slug", slug).eq("active", true).maybeSingle();
  if (!data) return {};
  const name = data.name.replace(/^todo\s+/i, "");
  const url = `${SITE_URL}/categoria/${encodeURIComponent(slug)}`;
  const title = `Cortadores de galletas ${name} | ${SITE_NAME}`;
  const description = `Moldes y cortadores de galletas de ${name}, impresos en 3D en Chile. Elige tu tamaño y recíbelos en todo Chile.`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: SITE_NAME, locale: "es_CL", type: "website" },
  };
}

export default function CategoryLayout({ children }: { children: ReactNode }) {
  return children;
}
