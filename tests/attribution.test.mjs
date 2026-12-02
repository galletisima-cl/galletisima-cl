import assert from "node:assert/strict";
import test from "node:test";
import { attributionFromVisit, sanitizeAttribution } from "../lib/attribution.ts";

const now = new Date("2026-11-30T12:00:00Z");

test("los UTM del anuncio definen el origen", () => {
  const a = attributionFromVisit("?utm_source=meta&utm_medium=paid&utm_campaign=newage&utm_content=snoopy&fbclid=x", "https://l.facebook.com/", "/producto/snoopy", now);
  assert.equal(a.source, "meta");
  assert.equal(a.medium, "paid");
  assert.equal(a.campaign, "newage");
  assert.equal(a.content, "snoopy");
  assert.equal(a.landing, "/producto/snoopy");
});

test("fbclid sin UTM queda como referencia de Facebook", () => {
  const a = attributionFromVisit("?fbclid=x", "https://m.facebook.com/", "/", now);
  assert.equal(a.source, "m.facebook.com");
  assert.equal(a.medium, "referral");
});

test("página externa sin UTM queda como referencia", () => {
  const a = attributionFromVisit("", "https://l.instagram.com/?u=x", "/", now);
  assert.equal(a.source, "l.instagram.com");
});

test("directo, el propio sitio o la vuelta de Webpay no cuentan como origen", () => {
  assert.equal(attributionFromVisit("", "", "/", now), null);
  assert.equal(attributionFromVisit("", "https://www.galletisima.cl/", "/", now), null);
  assert.equal(attributionFromVisit("", "https://webpay3g.transbank.cl/", "/pago/resultado", now), null);
});

test("limpia lo que llega del navegador", () => {
  assert.equal(sanitizeAttribution(null), null);
  assert.equal(sanitizeAttribution({ medium: "paid" }), null);
  const s = sanitizeAttribution({ source: "meta", campaign: "x".repeat(500), extra: "no" });
  assert.equal(s.campaign.length, 150);
  assert.equal("extra" in s, false);
});
