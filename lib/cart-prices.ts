// El carrito se guarda en el navegador con el precio del momento en que se agregó cada producto.
// Si los precios cambian después, hay que recalcularlos con la misma regla que usa el checkout
// (lib/checkout.ts): precio configurado para la medida o, si no hay, el precio base del producto.

export type PricedCartLine = { productId: string; size: string; price: number };
export type CurrentProductPrice = { id: string; price: number };

export function currentUnitPrice(
  product: CurrentProductPrice,
  size: string,
  sizePrices: Record<string, Record<string, number>>,
) {
  const configuredPrice = Number(sizePrices[product.id]?.[size]);
  return configuredPrice > 0 ? configuredPrice : Number(product.price);
}

// Devuelve las líneas con el precio vigente y si alguna cambió. Las líneas de productos que no
// vienen en `products` (inactivos o borrados) se dejan tal cual: el checkout ya las rechaza.
export function applyCurrentPrices<T extends PricedCartLine>(
  items: T[],
  products: CurrentProductPrice[],
  sizePrices: Record<string, Record<string, number>>,
) {
  const byId = new Map(products.map((product) => [String(product.id), product]));
  let changed = false;
  const updated = items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) return item;
    const price = currentUnitPrice(product, item.size, sizePrices);
    if (!Number.isSafeInteger(price) || price <= 0 || price === item.price) return item;
    changed = true;
    return { ...item, price };
  });
  return { items: updated, changed };
}
