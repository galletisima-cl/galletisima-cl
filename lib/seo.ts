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
