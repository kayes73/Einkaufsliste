import { test } from "node:test";
import assert from "node:assert/strict";
import { parseItems, guessCategory } from "../web/js/parse.js";

const names = (t) => parseItems(t).map((i) => i.name);

test("mehrere Artikel aus einem Satz", () => {
  assert.deepEqual(names("Milch, Butter und Brot"), ["Milch", "Butter", "Brot"]);
});

test("Füllwörter und Alexa-Sätze", () => {
  assert.deepEqual(names("Alexa, setz bitte Milch und Eier auf die Liste"), ["Milch", "Eier"]);
  assert.deepEqual(names("wir brauchen noch Klopapier"), ["Klopapier"]);
});

test("Mengen als Zahl und als Wort", () => {
  const r = parseItems("6 Eier, zwei Packungen Nudeln, 500 g Hack, eine Gurke");
  assert.deepEqual(r.map((i) => [i.name, i.qty]), [
    ["Eier", "6"],
    ["Nudeln", "2 Packungen"],
    ["Hack", "500 g"],
    ["Gurke", ""],
  ]);
});

test("eingefügte Alexa-Liste mit Zeilen und Aufzählungszeichen", () => {
  assert.deepEqual(names("- Bananen\n- Spülmittel\n• Kaffee\n1. Brötchen"), ["Bananen", "Spülmittel", "Kaffee", "Brötchen"]);
});

test("Doppelte innerhalb einer Eingabe werden zusammengefasst", () => {
  assert.deepEqual(names("Milch, milch und Käse"), ["Milch", "Käse"]);
});

test("Kategorien", () => {
  assert.equal(guessCategory("Bananen"), "Obst & Gemüse");
  assert.equal(guessCategory("Eier"), "Milch & Kühlregal");
  assert.equal(guessCategory("Spülmittel"), "Haushalt");
  assert.equal(guessCategory("Eis"), "Tiefkühl");
  assert.equal(guessCategory("Reis"), "Vorrat");
  assert.equal(guessCategory("Irgendwas"), "Sonstiges");
});

test("functions/parse.js ist identisch mit web/js/parse.js", async () => {
  const { readFile } = await import("node:fs/promises");
  const a = await readFile(new URL("../web/js/parse.js", import.meta.url), "utf8");
  const b = await readFile(new URL("../functions/parse.js", import.meta.url), "utf8");
  assert.equal(b, a, "Bitte `npm run sync-parser` ausführen");
});

test("Alexa-Slot-Werte", () => {
  assert.deepEqual(names("milch und zwei packungen eier"), ["Milch", "Eier"]);
  assert.deepEqual(names("die butter"), ["Butter"]);
});

test("Aufzählung ohne Trennwort aus der Spracherkennung", () => {
  assert.deepEqual(names("Milch Brot Eier"), ["Milch", "Brot", "Eier"]);
  assert.deepEqual(names("milch brot eier"), ["Milch", "Brot", "Eier"]);
  assert.deepEqual(parseItems("6 Eier Brot zwei Packungen Nudeln").map((i) => [i.name, i.qty]), [["Eier", "6"], ["Brot", ""], ["Nudeln", "2 Packungen"]]);
  assert.deepEqual(names("Milch & Brot + Butter"), ["Milch", "Brot", "Butter"]);
});

test("Mehrwortige Artikel bleiben zusammen", () => {
  assert.deepEqual(names("Griechischer Joghurt"), ["Griechischer Joghurt"]);
  assert.deepEqual(names("rote Paprika"), ["Rote Paprika"]);
  assert.deepEqual(names("Coca Cola"), ["Coca Cola"]);
  assert.deepEqual(names("Kinder Schokolade"), ["Kinder Schokolade"]);
});

test("Geteilter Text aus Prospekten", async () => {
  const { cleanShared } = await import("../web/js/parse.js");
  assert.equal(cleanShared("Hähnchen-Schenkel bei Netto Marken-Discount | marktguru", "", "https://www.marktguru.de/x"), "Hähnchen-Schenkel");
  assert.equal(cleanShared("", "Milka Schokolade 0,99 €"), "Milka Schokolade");
  assert.equal(cleanShared("", "https://www.lidl.de/p/123", ""), "");
  assert.equal(cleanShared("Coca-Cola im Angebot bei Lidl"), "Coca-Cola");
  assert.equal(cleanShared("", "Gouda jung"), "Gouda jung");
});

test("Geteilt: nur Adresse oder Werbesatz", async () => {
  const { cleanShared } = await import("../web/js/parse.js");
  assert.equal(cleanShared("", "https://www.marktguru.de/angebote/milka-alpenmilch-schokolade-1234567"), "milka alpenmilch schokolade");
  assert.equal(cleanShared("", "Schau dir dieses Angebot an: Bio Bananen bei ALDI SÜD https://mg.de/x"), "Bio Bananen");
  assert.equal(cleanShared("", "https://www.marktguru.de/offers/1234567"), "");
});

test("Werbetext von Marktguru wird ignoriert", async () => {
  const { cleanShared } = await import("../web/js/parse.js");
  const promo = "Mit marktguru findest du Prospekte, Angebote deiner Lieblingsgeschäfte, Sparst bares Geld mit tollen Cashback Aktionen";
  assert.equal(cleanShared("Aldi Süd", promo + " https://www.marktguru.de/offers/123"), "");
  assert.equal(cleanShared("", promo + " https://www.marktguru.de/angebote/bio-bananen-998877"), "bio bananen");
  assert.equal(cleanShared("", promo), "");
});
