import { createClient } from "@supabase/supabase-js";

export const SITE_URL = "https://www.galletisima.cl";
export const SITE_NAME = "Galletísima";

// Cliente de solo lectura para armar títulos y descripciones en el servidor.
export function publicSupabase() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function readSlug(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value || "";
  try { return decodeURIComponent(raw); } catch { return raw; }
}

export function shortDescription(text: string, max = 155) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export type SeoProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string;
  description: string;
  price: number;
  stock: number;
  size: string;
  image_url: string;
  product_images: { image_url: string; sort_order: number }[];
};

export type SeoCategory = { id: string; name: string; slug: string };

export type SeoCategoryProduct = {
  id: string;
  slug: string;
  name: string;
  size: string;
  price: number;
  image_url: string;
  featured: boolean;
};

export function parseSizeList(value: string) {
  return (value || "").split(/[,;\n]+/).map((size) => size.trim()).filter(Boolean);
}

async function loadSizePrices(supabase: NonNullable<ReturnType<typeof publicSupabase>>) {
  const { data } = await supabase.from("site_settings").select("value").eq("key", "product_size_prices").maybeSingle();
  try { return JSON.parse(data?.value || "{}") as Record<string, Record<string, number>>; } catch { return {}; }
}

// Datos del producto leídos en el servidor, para que la ficha llegue completa en el HTML.
export async function loadProductForPage(slug: string): Promise<{ product: SeoProduct; sizePrices: Record<string, number> } | null> {
  const supabase = publicSupabase();
  if (!supabase || !slug) return null;
  try {
    let result = await supabase.from("products").select("id,name,slug,sku,description,price,stock,size,image_url,product_images(image_url,sort_order)").eq("slug", slug).eq("active", true).maybeSingle();
    if (result.error) {
      const fallback = await supabase.from("products").select("id,name,slug,sku,description,price,stock,size,image_url").eq("slug", slug).eq("active", true).maybeSingle();
      result = { data: fallback.data ? { ...fallback.data, product_images: [] } : null, error: fallback.error } as typeof result;
    }
    if (result.error || !result.data) return null;
    const allPrices = await loadSizePrices(supabase);
    return { product: result.data as SeoProduct, sizePrices: allPrices[result.data.id] || {} };
  } catch {
    return null;
  }
}

// Categoría y sus productos leídos en el servidor, con el mismo precio que muestran las tarjetas.
export async function loadCategoryForPage(slug: string, displayPrice: (product: { id: string; size: string; price: number }, prices: Record<string, Record<string, number>>) => number): Promise<{ category: SeoCategory; products: SeoCategoryProduct[] } | null> {
  const supabase = publicSupabase();
  if (!supabase || !slug) return null;
  try {
    const { data: found } = await supabase.from("categories").select("id,name,slug").eq("active", true).eq("slug", slug).maybeSingle();
    if (!found) return null;
    const [productsResult, prices] = await Promise.all([
      supabase
        .from("products")
        .select("id,slug,name,size,price,image_url,featured,product_categories!inner(category_id)")
        .eq("active", true)
        .eq("product_categories.category_id", found.id)
        .order("name"),
      loadSizePrices(supabase),
    ]);
    if (productsResult.error) return null;
    return {
      category: found,
      products: (productsResult.data || []).map((product) => ({
        id: product.id, slug: product.slug, name: product.name, size: product.size,
        image_url: product.image_url, featured: product.featured,
        price: displayPrice(product, prices),
      })),
    };
  } catch {
    return null;
  }
}

// JSON-LD seguro para incrustar en una etiqueta <script>.
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function productStructuredData(product: SeoProduct, sizePrices: Record<string, number>) {
  const url = `${SITE_URL}/producto/${encodeURIComponent(product.slug)}`;
  const images = (product.product_images || []).length
    ? [...product.product_images].sort((a, b) => a.sort_order - b.sort_order).map((image) => image.image_url)
    : product.image_url ? [product.image_url] : [];
  const prices = parseSizeList(product.size).map((size) => Number(sizePrices[size]) || product.price).filter((price) => price > 0);
  if (!prices.length && product.price > 0) prices.push(product.price);
  const offerBase = { priceCurrency: "CLP", availability: "https://schema.org/InStock", url, seller: { "@type": "Organization", name: SITE_NAME } };
  const low = Math.min(...prices);
  const high = Math.max(...prices);
  const offers = !prices.length
    ? undefined
    : low === high
      ? { "@type": "Offer", price: low, ...offerBase }
      : { "@type": "AggregateOffer", lowPrice: low, highPrice: high, offerCount: prices.length, ...offerBase };
  return [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      sku: product.sku || undefined,
      description: product.description ? shortDescription(product.description, 5000) : `Cortador de galletas ${product.name}, impreso en 3D en Chile.`,
      image: images.length ? images : undefined,
      brand: { "@type": "Brand", name: SITE_NAME },
      url,
      offers,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: product.name, item: url },
      ],
    },
  ];
}

export function categoryStructuredData(category: SeoCategory, products: SeoCategoryProduct[]) {
  const name = category.name.replace(/^todo\s+/i, "");
  const url = `${SITE_URL}/categoria/${encodeURIComponent(category.slug)}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `Cortadores de galletas ${name}`,
      url,
      mainEntity: {
        "@type": "ItemList",
        numberOfItems: products.length,
        itemListElement: products.slice(0, 50).map((product, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: `${SITE_URL}/producto/${encodeURIComponent(product.slug)}`,
          name: product.name,
        })),
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Inicio", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name, item: url },
      ],
    },
  ];
}

export function organizationStructuredData() {
  return {
    "@context": "https://schema.org",
    "@type": "OnlineStore",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    logo: `${SITE_URL}/galletisima-logo.png`,
    description: "Cortadores y moldes de galletas impresos en 3D en Chile, con envíos a todo Chile.",
    areaServed: "CL",
    sameAs: ["https://www.instagram.com/galletisimacl"],
  };
}
