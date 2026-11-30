// Origen de cada visita (anuncio, Instagram, Google, etc.), para guardarlo en el
// pedido y en los clics de WhatsApp. Se queda con el último origen conocido durante
// 30 días: si la persona vuelve después "directo", sigue contando el anuncio que la trajo.

export type Attribution = {
  source: string;
  medium: string;
  campaign: string;
  content: string;
  term: string;
  fbclid: string;
  gclid: string;
  referrer: string;
  landing: string;
  at: string;
};

const STORAGE_KEY = "galletisima:origen";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const FIELDS: (keyof Attribution)[] = ["source", "medium", "campaign", "content", "term", "fbclid", "gclid", "referrer", "landing", "at"];
// Vuelta desde el pago o desde el propio sitio: no es un origen nuevo.
const IGNORED_REFERRERS = ["galletisima.cl", "transbank.cl", "mercadopago.cl", "mercadopago.com"];

function clip(value: unknown, max = 150) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function hostOf(url: string) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

// Origen de esta visita según la URL y la página anterior; null si llegó directo.
export function attributionFromVisit(search: string, referrer: string, pathname: string, now: Date): Attribution | null {
  const params = new URLSearchParams(search);
  const get = (key: string) => clip(params.get(key) || "");
  const fbclid = get("fbclid");
  const gclid = get("gclid");
  const utmSource = get("utm_source");
  const refHost = hostOf(referrer);
  const externalRef = refHost && !IGNORED_REFERRERS.some((host) => refHost === host || refHost.endsWith(`.${host}`)) ? refHost : "";

  const base = { content: get("utm_content"), term: get("utm_term"), fbclid, gclid, referrer: externalRef, landing: clip(pathname, 200), at: now.toISOString() };
  if (utmSource || fbclid || gclid) {
    return {
      ...base,
      source: utmSource || (gclid ? "google" : externalRef || "meta"),
      medium: get("utm_medium") || (gclid ? "cpc" : "referral"),
      campaign: get("utm_campaign"),
    };
  }
  if (externalRef) return { ...base, source: externalRef, medium: "referral", campaign: "" };
  return null;
}

// Limpia lo que llega del navegador antes de guardarlo en la base.
export function sanitizeAttribution(input: unknown): Attribution | null {
  if (!input || typeof input !== "object") return null;
  const value = input as Record<string, unknown>;
  const result = Object.fromEntries(FIELDS.map((key) => [key, clip(value[key], key === "landing" ? 200 : 150)])) as Attribution;
  return result.source ? result : null;
}

// Solo en la primera página de cada carga: al navegar dentro del sitio,
// document.referrer sigue siendo el de la llegada y pisaría el origen del anuncio.
let captured = false;

export function captureAttribution() {
  if (captured) return;
  captured = true;
  try {
    const visit = attributionFromVisit(window.location.search, document.referrer, window.location.pathname, new Date());
    if (visit) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(visit));
  } catch {
    // Sin localStorage: no se guarda el origen.
  }
}

export function readAttribution(): Attribution | null {
  try {
    const stored = sanitizeAttribution(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null"));
    if (!stored) return null;
    if (Date.now() - Date.parse(stored.at) > TTL_MS) {
      window.localStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return stored;
  } catch {
    return null;
  }
}
