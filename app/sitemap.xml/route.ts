import { createClient } from "@supabase/supabase-js";

const SITE_URL = "https://www.galletisima.cl";
const PAGE_SIZE = 1000;

const STATIC_PAGES = ["/", "/como-pedir", "/contacto"];

type Row = { slug: string; updated_at: string | null };

function escapeXml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

async function loadAll(table: "products" | "categories"): Promise<Row[]> {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const rows: Row[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("slug,updated_at")
      .eq("active", true)
      .order("slug")
      .range(from, from + PAGE_SIZE - 1);
    if (error) { console.error(`Sitemap: no se pudo leer ${table}`, error); break; }
    rows.push(...(data || []).filter((row) => row.slug));
    if (!data || data.length < PAGE_SIZE) break;
  }
  return rows;
}

function entry(path: string, lastmod?: string | null) {
  const loc = `<loc>${escapeXml(SITE_URL + path)}</loc>`;
  const date = lastmod ? `<lastmod>${new Date(lastmod).toISOString()}</lastmod>` : "";
  return `<url>${loc}${date}</url>`;
}

export async function GET() {
  const [categories, products] = await Promise.all([loadAll("categories"), loadAll("products")]);
  const urls = [
    ...STATIC_PAGES.map((path) => entry(path)),
    ...categories.map((row) => entry(`/categoria/${encodeURIComponent(row.slug)}`, row.updated_at)),
    ...products.map((row) => entry(`/producto/${encodeURIComponent(row.slug)}`, row.updated_at)),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
