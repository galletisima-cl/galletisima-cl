import { NextResponse } from "next/server";
import { getWebpayEnvironment, getWebpayTransaction } from "../../../../lib/webpay";

/*
 * Puente de pagos para ConSignificado.cl (regalos digitales).
 * ConSignificado no tiene sus propias claves de Webpay: usa las de Galletísima a través de esta ruta,
 * sin que las claves salgan de este proyecto. No toca pedidos, stock, cupones ni correos de la tienda.
 *
 *   POST {op:"crear", buyOrder:"CS-…", sessionId, amount, returnUrl} → {url, token}
 *   POST {op:"confirmar", token}                                     → resultado del pago (commit)
 *
 * Candados: la orden debe partir con "CS-" y Webpay solo puede devolver a quien pagó a consignificado.cl.
 * El monto es libre (marcha blanca: los precios van cambiando); solo se exige un entero positivo en pesos.
 */
export const runtime = "nodejs";

const RETORNOS = new Set(["https://consignificado.cl/api/pago", "https://www.consignificado.cl/api/pago"]);
const ORDEN = /^CS-[A-Z0-9]{4,23}$/; // Webpay acepta hasta 26 caracteres
const SESION = /^[a-z0-9-]{4,61}$/;

const error = (mensaje: string, status = 400) => NextResponse.json({ error: mensaje }, { status });

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return error("Datos no válidos");
  }
  const tx = getWebpayTransaction();

  if (body.op === "crear") {
    const buyOrder = String(body.buyOrder || "");
    const sessionId = String(body.sessionId || "");
    const amount = Number(body.amount);
    const returnUrl = String(body.returnUrl || "");
    if (!ORDEN.test(buyOrder)) return error("Orden no válida");
    if (!SESION.test(sessionId)) return error("Sesión no válida");
    if (!Number.isSafeInteger(amount) || amount <= 0) return error("Monto no válido");
    if (!RETORNOS.has(returnUrl)) return error("Dirección de retorno no permitida");
    try {
      const r = await tx.create(buyOrder, sessionId, amount, returnUrl);
      return NextResponse.json({ url: r.url, token: r.token, ambiente: getWebpayEnvironment() });
    } catch (e) {
      console.error("Puente ConSignificado: no se pudo crear la transacción", e);
      return error("No se pudo crear el pago en Webpay", 502);
    }
  }

  if (body.op === "confirmar") {
    const token = String(body.token || "");
    if (!/^[A-Za-z0-9]{20,100}$/.test(token)) return error("Token no válido");
    try {
      // Antes de confirmar, revisa que la transacción sea de ConSignificado (no confirma pedidos de la tienda)
      const s = await tx.status(token);
      if (!ORDEN.test(String(s.buy_order || ""))) return error("La transacción no es de ConSignificado", 403);
      const r = await tx.commit(token);
      return NextResponse.json({
        buy_order: r.buy_order, session_id: r.session_id, amount: r.amount, status: r.status, response_code: r.response_code,
        authorization_code: r.authorization_code, payment_type_code: r.payment_type_code, installments_number: r.installments_number,
        card_number: r.card_detail?.card_number || "", transaction_date: r.transaction_date, ambiente: getWebpayEnvironment(),
      });
    } catch (e) {
      console.error("Puente ConSignificado: no se pudo confirmar", e);
      return error("No se pudo confirmar el pago", 502);
    }
  }

  return error("Operación no válida");
}
