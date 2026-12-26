// Märkte für die Angebote-Seite. Reihenfolge = Reihenfolge der Kacheln.
// "offers": offizielle Angebotsseite des Händlers/Marktes
// "guide":  Marktguru-Seite des Händlers für den Ort (Prospekte & Angebote)
export const PLACE = { plz: "47647", city: "Kerken", slug: "kerken" };

export const STORES = [
  {
    name: "Aldi Süd",
    color: "#00005f",
    offers: "https://www.aldi-sued.de/angebote",
    guide: "https://www.marktguru.de/rl/aldi-sued/kerken",
  },
  {
    name: "Lidl",
    color: "#0050aa",
    offers: "https://www.lidl.de/c/online-prospekte/s10005610",
    guide: "https://www.marktguru.de/rl/lidl/kerken",
  },
  {
    name: "Netto",
    color: "#e2001a",
    offers: "https://www.netto-online.de/filialangebote",
    guide: "https://www.marktguru.de/rl/netto-marken-discount/kerken",
  },
  {
    name: "Edeka Kox",
    note: "Umgehungsstraße 2, Aldekerk",
    color: "#1a4c97",
    offers: "https://www.edeka.de/eh/rhein-ruhr/edeka-kox-umgehungsstraße-2/index.jsp",
    guide: "https://www.marktguru.de/rl/edeka/kerken",
  },
  {
    name: "Edeka Brüggemeier",
    note: "Otto-Hahn-Straße 9, Kerken",
    color: "#1a4c97",
    offers: "https://www.edeka.de/eh/rhein-ruhr/edeka-brüggemeier-otto-hahn-straße-9/index.jsp",
    guide: "https://www.marktguru.de/rl/edeka/kerken",
  },
  {
    name: "trinkgut",
    note: "Kenger Weg 4, Kerken",
    color: "#c8102e",
    offers: "https://www.trinkgut.de/",
    guide: "https://www.marktguru.de/rl/trinkgut/kerken",
  },
];

export const searchUrl = (term) => `https://www.marktguru.de/search/${encodeURIComponent(term.toLowerCase())}`;
