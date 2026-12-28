"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AVISO_VACACIONES, avisoYaVisto, debeMostrarAviso, marcarAvisoVisto } from "../lib/aviso-vacaciones";

export function AvisoVacacionesDialog({ onClose, onContinue }: { onClose: () => void; onContinue?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // El Escape cierra solo el aviso, sin cerrar también el carrito que está detrás.
  return <dialog ref={dialog} className="aviso-vacaciones" aria-labelledby="aviso-vacaciones-titulo" aria-describedby="aviso-vacaciones-texto" onClose={onClose} onKeyDown={(event) => { if (event.key === "Escape") event.stopPropagation(); }}>
    <span className="aviso-vacaciones-icono" aria-hidden="true">☀️</span>
    <h2 id="aviso-vacaciones-titulo">{onContinue ? "Antes de pagar" : AVISO_VACACIONES.titulo}</h2>
    <div id="aviso-vacaciones-texto"><p>{AVISO_VACACIONES.mensaje}</p><p>{AVISO_VACACIONES.plazo}</p></div>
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
