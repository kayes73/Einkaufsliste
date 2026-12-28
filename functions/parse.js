// Zerlegt gesprochenen oder getippten Text in einzelne Einkaufsartikel.
// Wird von der Web-App und vom Alexa-Endpoint (functions/) gemeinsam genutzt.

export const CATEGORIES = [
  "Obst & Gemüse",
  "Brot & Backwaren",
  "Milch & Kühlregal",
  "Fleisch & Fisch",
  "Vorrat",
  "Süßes & Snacks",
  "Getränke",
  "Tiefkühl",
  "Drogerie",
  "Haushalt",
  "Sonstiges",
];

const KEYWORDS = [
  [0, /apfel|äpfel|banane|tomate|gurke|salat|zwiebel|kartoffel|karotte|möhre|paprika|zitrone|obst|gemüse|beere|traube|birne|knoblauch|avocado|pilz|champignon|orange|mandarine|kräuter|petersilie|schnittlauch|basilikum|lauch|zucchini|brokkoli|blumenkohl|kohl|radieschen|ingwer|kiwi|mango|ananas|melone|pfirsich|nektarine|aubergine|kürbis|spargel/],
  [1, /brot|brötchen|toast|semmel|croissant|brezel|kuchen|baguette|knäcke/],
  [2, /milch|käse|joghurt|quark|butter|sahne|\beier?\b|frischkäse|schmand|margarine|mozzarella|feta|parmesan|kefir|pudding/],
  [3, /fleisch|wurst|schinken|hack|hähnchen|huhn|lachs|fisch|salami|speck|steak|schnitzel|thunfisch|garnele|bratwurst|würstchen/],
  [4, /nudel|spaghetti|reis|mehl|zucker|\böl\b|olivenöl|essig|salz|pfeffer|gewürz|dose|tomatenmark|passierte|müsli|haferflocken|honig|marmelade|kaffee|\btee\b|senf|ketchup|mayo|brühe|linsen|bohnen|kichererbsen|hefe|backpulver|cornflakes|nutella/],
  [5, /schoko|chips|keks|gummibär|süßigkeit|snack|nüsse|erdnüsse|bonbon|kaugummi|riegel/],
  [6, /wasser|saft|bier|wein|cola|limo|sprudel|getränk|schorle|sekt|eistee/],
  [7, /tiefkühl|pizza|\beis\b|eiscreme|pommes|fischstäbchen|tk[- ]/],
  [8, /zahnpasta|shampoo|duschgel|seife|deo|windel|klopapier|toilettenpapier|taschentü|creme|zahnbürste|rasier|tampon|binden|pflaster|sonnencreme|feuchttücher/],
  [9, /spülmittel|müllbeutel|mülltüte|waschmittel|weichspüler|alufolie|frischhaltefolie|backpapier|küchenrolle|schwamm|batterie|reiniger|spültabs|tabs|glühbirne|kerze/],
];

const NUMBER_WORDS = {
  ein: "1", eine: "1", einen: "1", einmal: "1",
  zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6",
  sieben: "7", acht: "8", neun: "9", zehn: "10", zwölf: "12",
  zwanzig: "20", dreißig: "30",
};

const UNIT = "(?:kg|kilo|g|gramm|l|liter|ml|stück|stk|packung(?:en)?|packungen|pck|pkg|flaschen?|dosen?|becher|gläser|glas|bund|netz|tüten?|kisten?|rollen?|tafeln?|beutel)";

// Füllwörter, die beim Diktieren oder in Alexa-Sätzen vorkommen.
const FILLERS = [
  /\balexa\b/gi,
  /\b(?:wir|ich) (?:brauchen|brauche|haben kein(?:e|en)?|hab kein(?:e|en)?)\b/gi,
  /\b(?:setz(?:e|t)?|schreib(?:e|t)?|pack(?:e)?|tu|füg(?:e)?)\b(?: bitte)?(?: noch)?/gi,
  /\bauf (?:die|unsere) (?:einkaufs)?liste\b/gi,
  /\bzur (?:einkaufs)?liste\b/gi,
  /\b(?:hinzu(?:fügen)?|drauf|dazu|kaufen|besorgen|mitbringen)\b/gi,
  /\b(?:bitte|noch|auch|außerdem|dann|mal)\b/gi,
];

export function normalize(name) {
  return String(name ?? "").toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
}

export function guessCategory(name) {
  const s = String(name ?? "").toLowerCase();
  for (const [i, re] of KEYWORDS) if (re.test(s)) return CATEGORIES[i];
  return "Sonstiges";
}

function capitalize(s) {
  return s.charAt(0).toLocaleUpperCase("de-DE") + s.slice(1);
}

function splitQuantity(part) {
  let m = part.match(new RegExp(`^(\\d+(?:[.,]\\d+)?\\s*${UNIT}?)\\s+(.+)$`, "i"));
  if (m) return { qty: m[1].replace(/\s+/g, " ").trim(), name: m[2] };
  m = part.match(new RegExp(`^(\\S+)(\\s+${UNIT})?\\s+(.+)$`, "i"));
  if (m && NUMBER_WORDS[m[1].toLowerCase()]) {
    const n = NUMBER_WORDS[m[1].toLowerCase()];
    const unit = m[2] ? m[2].trim() : "";
    // "ein Brot" / "eine Gurke" ohne Einheit ist keine sinnvolle Mengenangabe
    if (n === "1" && !unit) return { qty: "", name: m[3] };
    return { qty: unit ? `${n} ${unit}` : n, name: m[3] };
  }
  return { qty: "", name: part };
}

/**
 * "Alexa, wir brauchen Milch, 6 Eier und zwei Packungen Nudeln"
 *   -> [{name:"Milch",qty:"",cat:"Milch & Kühlregal"}, {name:"Eier",qty:"6",...}, {name:"Nudeln",qty:"2 Packungen",...}]
 */
const isKnown = (w) => guessCategory(w) !== "Sonstiges";
const isAmount = (w) => /^\d+(?:[.,]\d+)?$/.test(w) || NUMBER_WORDS[w.toLowerCase()] !== undefined || new RegExp(`^${UNIT}$`, "i").test(w);

/**
 * Spracherkennung liefert Aufzählungen oft ohne Komma: "Milch Brot Eier".
 * Wenn ein Teil nur aus Hauptwörtern besteht und mindestens zwei davon bekannte
 * Artikel sind (darunter das erste), wird er in einzelne Artikel getrennt.
 * "Griechischer Joghurt", "Coca Cola" oder "rote Paprika" bleiben zusammen.
 */
function splitRun(part) {
  const words = part.split(" ");
  const nouns = words.filter((w) => !isAmount(w));
  if (nouns.length < 2) return [part];
  const allNouns = nouns.every((w) => /^[A-ZÄÖÜ]/.test(w) || isKnown(w));
  if (!allNouns || !isKnown(nouns[0]) || nouns.filter(isKnown).length < 2) return [part];
  const parts = [];
  let prefix = [];
  for (const w of words) {
    if (isAmount(w)) { prefix.push(w); continue; }
    parts.push([...prefix, w].join(" "));
    prefix = [];
  }
  return parts;
}

export function parseItems(text) {
  let t = ` ${String(text ?? "")} `;
  for (const re of FILLERS) t = t.replace(re, " ");
  const seen = new Set();
  const out = [];
  const rawParts = t.split(/,|;|\n|\.\s|\bund\b|\bsowie\b|\boder\b|&|\+|•|\s-\s|^\s*-\s/gim);
  for (const raw0 of rawParts) {
   // Aufzählungszeichen aus eingefügten Listen entfernen ("- Milch", "1. Brot", "☐ Eier")
   const cleaned = raw0.replace(/^\s*(?:[-–*•☐□✓✔]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim();
   for (const part of splitRun(cleaned)) {
    if (part.length < 2) continue;
    const { qty, name } = splitQuantity(part);
    const clean = name.replace(/^(?:der|die|das|den|dem|etwas|paar|ein paar)\s+/i, "").trim();
    if (clean.length < 2) continue;
    const key = normalize(clean);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const finalName = capitalize(clean).slice(0, 60);
    out.push({ name: finalName, qty: qty.slice(0, 20), cat: guessCategory(finalName) });
   }
  }
  return out;
}

/**
 * Text, der aus einem Prospekt oder einer Angebotsseite an die App geteilt wurde
 * (Android "Teilen" bzw. iPhone-Kurzbefehl), auf den Artikelnamen reduzieren.
 * "Hähnchen-Schenkel bei Netto Marken-Discount | marktguru" -> "Hähnchen-Schenkel"
 */
// Aus einer Angebots-Adresse wie ".../angebote/haehnchen-schenkel-123456" einen Namen gewinnen
function nameFromUrl(url) {
  try {
    const segs = new URL(url).pathname.split("/").map(decodeURIComponent);
    const best = segs
      .map((x) => x.replace(/\.[a-z]{2,5}$/i, "").replace(/[-_+]+/g, " ").replace(/\b[a-z]?\d[\w]*\b/gi, "").trim())
      .filter((x) => /[a-zäöüß]{3}/i.test(x) && !/^(angebote?|offers?|prospekte?|produkte?|product|p|de|r|rl|o|search|suche)$/i.test(x))
      .sort((a, b) => b.length - a.length)[0];
    return best ? best.replace(/\s+/g, " ") : "";
  } catch { return ""; }
}

export function cleanShared(...parts) {
  // Werbetexte der Portale ("Mit marktguru findest du Prospekte …") sind kein Artikel
  const promo = /marktguru|kaufda|meinprospekt|cashback|lieblingsgesch|bares geld|prospekte und angebote|jetzt (?:die )?app/i;
  const shop = /^(?:aldi(?: s(?:ü|ue)d| nord)?|lidl|netto(?: marken-discount)?|edeka(?: \S+)?|rewe|penny|kaufland|trinkgut|norma|marktguru)$/i;
  const all = parts.filter(Boolean).map(String).map((p) => {
    const words = p.replace(/https?:\/\/\S+/g, "").replace(/\s[|–—-]\s.*$/s, "").trim();
    const url = p.match(/https?:\/\/\S+/)?.[0] || "";
    return promo.test(words) || shop.test(words) ? url : p;
  }).filter(Boolean);
  let t = all.find((p) => p.replace(/https?:\/\/\S+/g, "").trim()) || "";
  if (!t) {
    const url = all.join(" ").match(/https?:\/\/\S+/)?.[0];
    t = url ? nameFromUrl(url) : "";
  }
  t = t
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^[^:]{0,60}:\s+(?=\S)/, "") // "Schau dir dieses Angebot an: …"
    .replace(/\s[|–—-]\s.*$/s, "") // "… | marktguru", "… – Lidl"
    .replace(/\b(?:jetzt|aktuell)?\s*(?:im\s+)?angebot(?:e)?\b.*$/i, "")
    .replace(/\bbei\s+(?:aldi|lidl|netto|edeka|rewe|penny|kaufland|trinkgut|norma|marktguru)\b.*$/i, "")
    .replace(/\b(?:nur|für|ab|statt|uvp)\b\s*\d+[.,]\d{2}\s*€?.*$/i, "")
    .replace(/\d+[.,]\d{2}\s*€.*$/, "")
    .replace(/[„“"«»]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t.slice(0, 120);
}
