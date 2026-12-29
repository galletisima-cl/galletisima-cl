import assert from "node:assert/strict";
import test from "node:test";
import { avisoVigente } from "../lib/aviso-vacaciones.ts";

test("el aviso parte y termina solo a medianoche de Chile", () => {
  assert.equal(avisoVigente(Date.parse("2026-12-29T23:59:59-03:00")), false);
  assert.equal(avisoVigente(Date.parse("2026-12-30T00:00:00-03:00")), true);
  assert.equal(avisoVigente(Date.parse("2027-01-17T23:59:59-03:00")), true);
  assert.equal(avisoVigente(Date.parse("2027-01-18T00:00:00-03:00")), false);
});
