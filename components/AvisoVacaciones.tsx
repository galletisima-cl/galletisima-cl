"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AVISO_VACACIONES, avisoYaVisto, debeMostrarAviso, marcarAvisoVisto } from "../lib/aviso-vacaciones";

export function AvisoVacacionesDialog({ onClose, onContinue }: { onClose: () => void; onContinue?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    // Con "reducir movimiento" activado el logo queda quieto.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) element?.querySelector("video")?.pause();
  }, []);

  // El Escape cierra solo el aviso, sin cerrar también el carrito que está detrás.
  return <dialog ref={dialog} className="aviso-vacaciones" aria-labelledby="aviso-vacaciones-titulo" aria-describedby="aviso-vacaciones-texto" onClose={onClose} onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
    <video className="aviso-vacaciones-logo" src="/aviso-logo.mp4" poster="/aviso-logo.webp" width={720} height={232} autoPlay muted loop playsInline disablePictureInPicture aria-label="Galletísima" />
    <h2 id="aviso-vacaciones-titulo">{AVISO_VACACIONES.titulo}</h2>
    <div id="aviso-vacaciones-texto">
      <p>{AVISO_VACACIONES.mensaje}</p>
      <div className="aviso-vacaciones-resumen"><strong>{AVISO_VACACIONES.resumen}</strong><small>{AVISO_VACACIONES.detalle}</small></div>
    </div>
    <div className="aviso-vacaciones-acciones">
      <button type="button" className="aviso-vacaciones-principal" onClick={onContinue || onClose}>{onContinue ? "Entiendo, ir a pagar" : "Entendido"}</button>
      {onContinue && <button type="button" className="aviso-vacaciones-secundario" onClick={onClose}>Volver al carrito</button>}
    </div>
  </dialog>;
}

export default function AvisoVacaciones() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const excluida = pathname.startsWith("/admin") || pathname.startsWith("/pago");

  useEffect(() => {
    if (excluida) return;
    const timer = window.setTimeout(() => { if (debeMostrarAviso() && !avisoYaVisto()) setVisible(true); }, 0);
    return () => window.clearTimeout(timer);
  }, [excluida]);

  if (!visible || excluida) return null;
  return <AvisoVacacionesDialog onClose={() => { marcarAvisoVisto(); setVisible(false); }} />;
}
