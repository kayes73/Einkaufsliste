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

// Märkte, die man beim Sprechen nennen kann: "Milch bei Aldi", "Kaffee von Edeka Kox"
export const SHOP_ALIASES = [
  [/\b(?:edeka\s+)?kox\b/i, "Edeka Kox"],
  [/\b(?:edeka\s+)?br(?:ü|ue|u)ggemeier\b/i, "Edeka Brüggemeier"],
  [/\baldi(?:\s+s(?:ü|ue)d)?\b/i, "Aldi Süd"],
  [/\blidl\b/i, "Lidl"],
  [/\bnetto\b/i, "Netto"],
  [/\btrinkgut\b/i, "trinkgut"],
  [/\bedeka\b/i, "Edeka"],
];
const SHOP_PHRASE = new RegExp(
  "\\s*\\b(?:bei|beim|von|vom|im|aus dem|für)\\s+(?:dem\\s+|der\\s+)?(" +
    "(?:edeka\\s+)?kox|(?:edeka\\s+)?br(?:ü|ue|u)ggemeier|aldi(?:\\s+s(?:ü|ue)d)?|lidl|netto|trinkgut|edeka" +
    ")\\b(?:\\s+im\\s+angebot)?",
  "i"
);

/** "Milch bei Aldi" -> { rest: "Milch", shop: "Aldi Süd" } */
export function extractShop(text) {
  const m = String(text ?? "").match(SHOP_PHRASE);
  if (!m) return { rest: String(text ?? ""), shop: "" };
  const shop = SHOP_ALIASES.find(([re]) => re.test(m[1]))?.[1] || "";
  return { rest: (text.slice(0, m.index) + " " + text.slice(m.index + m[0].length)).replace(/\s+/g, " ").trim(), shop };
}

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
  // Markt am Anfang gilt für die ganze Eingabe ("bei Aldi Milch, Eier und Brot")
  const lead = t.match(new RegExp("^\\s*" + SHOP_PHRASE.source.replace("\\s*\\b", "\\b"), "i"));
  const defaultShop = lead ? extractShop(lead[0]).shop : "";
  if (lead) t = t.slice(lead[0].length);
  for (const re of FILLERS) t = t.replace(re, " ");
  const seen = new Set();
  const out = [];
  const segments = t.split(/,|;|\n|\.\s|•|\s-\s|^\s*-\s/gm);
  const atEnd = new RegExp(SHOP_PHRASE.source + "[\\s.!]*$", "i");
  // Markt am Ende der ganzen Eingabe gilt für alles ohne eigenen Markt ("Milch, Eier und Brot bei Aldi")
  const lastSeg = segments.filter((x) => x.trim()).pop() || "";
  const tail = lastSeg.match(atEnd);
  const tailShop = tail && segments.filter((x) => x.trim()).length > 1 ? extractShop(tail[0]).shop : "";
  for (const seg0 of segments) {
    // Markt am Ende eines Abschnitts gilt für den ganzen Abschnitt ("Milch und Eier bei Aldi")
    let seg = seg0;
    const m = seg.match(atEnd);
    const segShop = m ? extractShop(m[0]).shop : "";
    if (m) seg = seg.slice(0, m.index);
    for (const raw0 of seg.split(/\bund\b|\bsowie\b|\boder\b|&|\+/gi)) {
      // Aufzählungszeichen aus eingefügten Listen entfernen ("- Milch", "1. Brot", "☐ Eier")
      const cleaned = raw0.replace(/^\s*(?:[-–*•☐□✓✔]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim();
      const own = extractShop(cleaned);
      const shop = own.shop || segShop || defaultShop || tailShop;
      for (const part of splitRun(own.rest)) {
        if (part.length < 2) continue;
        const { qty, name } = splitQuantity(part);
        const clean = name.replace(/^(?:der|die|das|den|dem|etwas|paar|ein paar)\s+/i, "").trim();
        if (clean.length < 2) continue;
        const key = normalize(clean);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        const finalName = capitalize(clean).slice(0, 60);
        out.push({ name: finalName, qty: qty.slice(0, 20), cat: guessCategory(finalName), shop });
      }
    }
  }
  return out;
}
