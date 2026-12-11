import assert from "node:assert/strict";
import test from "node:test";
import { applyCurrentPrices } from "../lib/cart-prices.ts";

const reno = "bf519c6c-e81a-4281-96aa-fc48282d9313";
const sizes = { [reno]: { "6 cm": 1800, "8 cm": 2200 } };

test("a cart saved with an old price gets the current price for its size", () => {
  const { items, changed } = applyCurrentPrices([{ productId: reno, size: "6 cm", price: 1600, quantity: 2 }], [{ id: reno, price: 1800 }], sizes);
  assert.equal(changed, true);
  assert.deepEqual(items, [{ productId: reno, size: "6 cm", price: 1800, quantity: 2 }]);
});

test("a size without a configured price falls back to the base price, like the checkout", () => {
  const { items } = applyCurrentPrices([{ productId: reno, size: "20 cm", price: 1000 }], [{ id: reno, price: 1800 }], sizes);
  assert.equal(items[0].price, 1800);
});

test("up-to-date carts and products missing from the store are left untouched", () => {
  const cart = [{ productId: reno, size: "8 cm", price: 2200 }, { productId: "gone", size: "6 cm", price: 1600 }];
  const { items, changed } = applyCurrentPrices(cart, [{ id: reno, price: 1800 }], sizes);
  assert.equal(changed, false);
  assert.deepEqual(items, cart);
});
