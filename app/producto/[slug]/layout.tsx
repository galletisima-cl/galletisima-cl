import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_NAME, SITE_URL, publicSupabase, readSlug, shortDescription } from "../../../lib/seo";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const slug = readSlug((await params).slug);
  const supabase = publicSupabase();
  if (!supabase || !slug) return {};
  const { data } = await supabase.from("products").select("name,description,image_url").eq("slug", slug).eq("active", true).maybeSingle();
  if (!data) return {};
  const url = `${SITE_URL}/producto/${encodeURIComponent(slug)}`;
  const title = `${data.name} | ${SITE_NAME}`;
  const description = shortDescription(data.description || `Cortador de galletas ${data.name}, impreso en 3D en Chile. Envíos a todo Chile.`);
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: SITE_NAME, locale: "es_CL", type: "website", images: data.image_url ? [{ url: data.image_url }] : undefined },
  };
}

export default function ProductLayout({ children }: { children: ReactNode }) {
  return children;
}
