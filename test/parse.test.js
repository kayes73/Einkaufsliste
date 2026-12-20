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
