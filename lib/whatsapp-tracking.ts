"use client";

import { trackGaWhatsappClick } from "./analytics";
import { readAttribution } from "./attribution";
import { trackMetaContact } from "./meta-pixel";
import { createClient } from "./supabase/client";

// Dónde estaba el botón de WhatsApp que se apretó.
export type WhatsappLinkLocation = "flotante" | "pie" | "portada" | "carrito" | "contacto" | "como-pedir";

// Registra el clic en GA4, en el píxel de Meta (evento Contact) y en Supabase
// (tabla whatsapp_click_events), junto con el origen de la visita.
export function trackWhatsappClick(location: WhatsappLinkLocation) {
  const path = window.location.pathname.slice(0, 200);
  const origin = readAttribution();
  trackGaWhatsappClick(location, path);
  trackMetaContact();
  void createClient().rpc("track_whatsapp_click", {
    p_location: location,
    p_path: path,
    p_source: origin ? `${origin.source} / ${origin.medium}` : "(directo)",
    p_campaign: origin?.campaign || "",
  }).then(() => undefined, () => undefined);
}
