// Aviso de pausa de verano: aparece y desaparece solo según estas fechas (hora de Chile, UTC-3).
// Para cambiar el período o los textos basta con editar este archivo.
export const AVISO_VACACIONES = {
  desde: "2026-12-30T00:00:00-03:00",
  hasta: "2027-01-18T00:00:00-03:00",
  titulo: "¡¡¡ATENCIÓN!!!",
  mensaje: "¡Hola! 💕 Nos tomamos una pequeña pausa de verano para volver con todo. Tú compra con calma: guardamos tu pedido y lo preparamos con mucho cariño.",
  resumen: "¡¡Compra hoy y se envía el lunes 18!!",
  detalle: "18 de enero, a todo Chile. Desde ahí, BlueExpress tarda 1 a 2 días más.",
};

export function avisoVigente(ahora = Date.now()) {
  return ahora >= Date.parse(AVISO_VACACIONES.desde) && ahora < Date.parse(AVISO_VACACIONES.hasta);
}

const CLAVE_VISTO = "galletisima-aviso-vacaciones-visto";
const CLAVE_PRUEBA = "galletisima-aviso-vacaciones-prueba";

function leer(clave: string) {
  try { return window.sessionStorage.getItem(clave) === "1"; } catch { return false; }
}

function guardar(clave: string) {
  try { window.sessionStorage.setItem(clave, "1"); } catch { /* sin almacenamiento el aviso igual funciona */ }
}

// Con ?aviso=ver en la dirección se muestra fuera de fecha, solo en esa pestaña, para probarlo.
export function debeMostrarAviso() {
  if (new URLSearchParams(window.location.search).get("aviso") === "ver") guardar(CLAVE_PRUEBA);
  return avisoVigente() || leer(CLAVE_PRUEBA);
}

export const avisoYaVisto = () => leer(CLAVE_VISTO);
export const marcarAvisoVisto = () => guardar(CLAVE_VISTO);
