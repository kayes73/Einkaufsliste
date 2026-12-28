import { CATEGORIES, parseItems, normalize } from "./parse.js";
import { firebaseConfig } from "./firebase-config.js";
import { STORES, PLACE, searchUrl } from "./stores.js";

const FB = "https://www.gstatic.com/firebasejs/13.4.0";
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ---------- Liste (Haushalt) bestimmen ----------
function newListId() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(24));
  return Array.from(b, (x) => abc[x % abc.length]).join("");
}
const urlList = new URLSearchParams(location.search).get("liste");
if (urlList && /^[A-Za-z0-9]{20,64}$/.test(urlList)) {
  store.set("listId", urlList);
  history.replaceState(null, "", location.pathname);
}
let listId = store.get("listId");
if (!listId) { listId = newListId(); store.set("listId", listId); }

let myName = store.get("name") || "";
const configured = !/DEIN_/.test(firebaseConfig.apiKey);

// ---------- Zustand ----------
let items = new Map();
let backend = null; // { save(id, doc), patch(id, ch), remove(id) }
let lastDel = null;
let toastTimer;

function setSync(text, ok) { $("synctxt").textContent = text; $("sync").classList.toggle("ok", !!ok); }
function toast(msg, undo) {
  $("tmsg").textContent = msg;
  $("tundo").hidden = !undo;
  $("toast").hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("toast").hidden = true), undo ? 6000 : 3000);
}

// ---------- Darstellung ----------
const shopColor = (name) => STORES.find((st) => st.name === name)?.color || (/edeka/i.test(name || "") ? "#1a4c97" : "#6b6660");
let shopFilter = "";

function renderFilters(open) {
  const shops = [...new Set(open.map(([, i]) => i.shop || ""))];
  if (shopFilter && !shops.includes(shopFilter)) shopFilter = "";
  const box = $("filters");
  if (shops.length < 2 && !shops[0]) { box.hidden = true; return; }
  box.hidden = false;
  const btn = (val, label, color) =>
    `<button type="button" class="${shopFilter === val ? "on" : ""}" data-f="${esc(val)}"${color ? ` style="--c:${esc(color)}"` : ""}>${esc(label)}</button>`;
  const named = shops.filter(Boolean).sort((a, b) => STORES.findIndex((x) => x.name === a) - STORES.findIndex((x) => x.name === b));
  box.innerHTML = btn("", "Alle") + named.map((n) => btn(n, n, shopColor(n))).join("") + (shops.includes("") ? btn("-", "Ohne Markt") : "");
}

function row(id, it) {
  const by = it.by ? (it.by === myName ? "von dir" : `von ${esc(it.by)}`) : "";
  const via = it.via === "alexa" ? " · über Alexa" : "";
  return `<li class="${it.done ? "done" : ""}" data-id="${esc(id)}">
    <button class="chk" data-a="t" aria-label="${esc(it.name)} ${it.done ? "zurück auf die Liste" : "abhaken"}"></button>
    <div class="it"><div class="nm">${it.qty ? `<span class="q">${esc(it.qty)}</span>` : ""}${esc(it.name)}</div>
    <div class="by"><button class="shopchip${it.shop ? "" : " none"}" data-a="s" style="--c:${esc(shopColor(it.shop))}" aria-label="Markt für ${esc(it.name)} wählen">${it.shop ? esc(it.shop) : "+ Markt"}</button>${by}${via}</div></div>
    <button class="del" data-a="d" aria-label="${esc(it.name)} löschen">×</button></li>`;
}
function render() {
  const all = [...items.entries()];
  const allOpen = all.filter(([, i]) => !i.done);
  renderFilters(allOpen);
  const open = allOpen.filter(([, i]) => !shopFilter || (shopFilter === "-" ? !i.shop : i.shop === shopFilter));
  const done = all.filter(([, i]) => i.done).sort((a, b) => (b[1].doneAt || 0) - (a[1].doneAt || 0));
  $("list").innerHTML = CATEGORIES.map((c) => {
    const r = open.filter(([, i]) => (CATEGORIES.includes(i.cat) ? i.cat : "Sonstiges") === c).sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
    return r.length ? `<div class="cat">${esc(c)}</div><ul>${r.map(([id, i]) => row(id, i)).join("")}</ul>` : "";
  }).join("");
  $("donelist").innerHTML = done.map(([id, i]) => row(id, i)).join("");
  $("donebar").hidden = !done.length;
  $("dn").textContent = done.length ? `(${done.length})` : "";
  $("empty").hidden = allOpen.length > 0;
  document.title = allOpen.length ? `Einkaufsliste (${allOpen.length})` : "Einkaufsliste";
  if (location.hash === "#angebote") renderDeals();
}

// ---------- Hinzufügen ----------
async function addFromText(text) {
  text = String(text || "").trim();
  if (!text) return;
  const parsed = parseItems(text);
  const open = new Set([...items.values()].filter((i) => !i.done).map((i) => normalize(i.name)));
  const added = [];
  let skipped = 0;
  for (const it of parsed) {
    const k = normalize(it.name);
    if (open.has(k)) { skipped++; continue; }
    open.add(k);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const doc = { name: it.name, qty: it.qty, cat: it.cat, by: myName || "", via: "app", done: false, at: Date.now() };
    if (it.shop) doc.shop = it.shop;
    await backend.save(id, doc);
    added.push(it.shop ? `${it.name} (${it.shop})` : it.name);
  }
  if (added.length) $("live").innerHTML = `Hinzugefügt: <b>${esc(added.join(", "))}</b>${skipped ? ` · ${skipped} schon auf der Liste` : ""}`;
  else $("live").textContent = skipped ? "Steht schon alles drauf." : "Nichts erkannt – versuch's nochmal.";
  return added.length;
}

// ---------- Backends ----------
function localBackend() {
  const key = "items:" + listId;
  try { items = new Map(Object.entries(JSON.parse(store.get(key) || "{}"))); } catch { items = new Map(); }
  const persist = () => { store.set(key, JSON.stringify(Object.fromEntries(items))); render(); };
  setSync("Nur auf diesem Gerät – Sync einrichten: siehe README");
  render();
  return {
    async save(id, doc) { items.set(id, doc); persist(); },
    async patch(id, ch) { Object.assign(items.get(id), ch); persist(); },
    async remove(id) { items.delete(id); persist(); },
  };
}

async function firebaseBackend() {
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${FB}/firebase-app.js`),
    import(`${FB}/firebase-auth.js`),
    import(`${FB}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  let db;
  try {
    db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
  } catch {
    db = fs.getFirestore(app);
  }
  await auth.signInAnonymously(auth.getAuth(app));
  const col = fs.collection(db, "lists", listId, "items");
  const ref = (id) => fs.doc(col, id);
  const slow = setTimeout(() => setSync("Verbindung dauert …"), 10000);
  fs.onSnapshot(col, { includeMetadataChanges: true }, (snap) => {
    clearTimeout(slow);
    items = new Map(snap.docs.map((d) => [d.id, d.data()]));
    render();
    const pending = snap.metadata.hasPendingWrites || snap.metadata.fromCache;
    setSync(navigator.onLine ? (pending ? "Synchronisiere …" : "Synchronisiert mit der Familie") : "Offline – wird später synchronisiert", !pending);
  }, (err) => { clearTimeout(slow); console.error(err); setSync("Sync-Fehler – Regeln/Config prüfen"); });
  const safe = (p) => p.catch((e) => { console.error(e); toast("Konnte nicht speichern."); });
  return {
    save: (id, doc) => { safe(fs.setDoc(ref(id), doc)); return Promise.resolve(); },
    patch: (id, ch) => { safe(fs.updateDoc(ref(id), ch)); return Promise.resolve(); },
    remove: (id) => { safe(fs.deleteDoc(ref(id))); return Promise.resolve(); },
  };
}

// ---------- Spracheingabe ----------
function setupSpeech() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    $("live").textContent = "Tipp: Mit dem Mikrofon auf der Handy-Tastatur kannst du auch diktieren.";
    return;
  }
  const mic = $("mic");
  mic.hidden = false;
  const rec = new SR();
  rec.lang = "de-DE";
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let listening = false, finalText = "";
  rec.onstart = () => {
    listening = true; finalText = "";
    mic.classList.add("on"); mic.setAttribute("aria-label", "Aufnahme beenden");
    $("live").textContent = "Ich höre zu … z. B. „Milch, Butter und zwei Gurken“";
  };
  rec.onresult = (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finalText += (finalText ? ", " : "") + r[0].transcript;
      else interim += r[0].transcript;
    }
    $("live").innerHTML = `🎙 ${esc(finalText)} <b>${esc(interim)}</b>`;
  };
  rec.onerror = (e) => {
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      mic.hidden = true;
      $("live").textContent = "Mikrofon nicht erlaubt – tippen geht weiterhin.";
    } else if (e.error === "no-speech") {
      $("live").textContent = "Nichts gehört – nochmal tippen und sprechen.";
    }
  };
  rec.onend = () => {
    listening = false;
    mic.classList.remove("on"); mic.setAttribute("aria-label", "Artikel einsprechen");
    if (finalText) addFromText(finalText);
  };
  mic.onclick = () => {
    if (listening) rec.stop();
    else { try { rec.start(); } catch {} }
  };
}

// ---------- Name ----------
function showName() { $("whoami").textContent = myName || "(noch kein Name)"; $("name").value = myName; }
function setName(n) { myName = n.trim().slice(0, 30); store.set("name", myName); showName(); render(); }

// ---------- Markt zuordnen ----------
let pickFor = null;
function openShopPicker(id, it) {
  pickFor = id;
  $("pickTitle").textContent = `Wo gibt es „${it.name}“?`;
  $("pickList").innerHTML = STORES.map((st) =>
    `<button type="button" data-shop="${esc(st.name)}" class="${it.shop === st.name ? "on" : ""}" style="--c:${esc(st.color)}">${esc(st.name)}</button>`).join("") +
    `<button type="button" data-shop="" class="clear">Kein Markt</button>`;
  $("shopPick").showModal();
}
$("pickList").addEventListener("click", (e) => {
  const b = e.target.closest("[data-shop]");
  if (!b || !pickFor) return;
  backend.patch(pickFor, { shop: b.dataset.shop });
  $("shopPick").close();
  pickFor = null;
});
$("pickClose").onclick = () => $("shopPick").close();
$("filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-f]");
  if (!b) return;
  shopFilter = b.dataset.f;
  render();
});

// ---------- Ereignisse ----------
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const id = b.closest("li").dataset.id;
  const it = items.get(id);
  if (!it) return;
  if (b.dataset.a === "s") { openShopPicker(id, it); return; }
  if (b.dataset.a === "t") backend.patch(id, { done: !it.done, doneAt: Date.now() });
  else { lastDel = [id, { ...it }]; backend.remove(id); toast(`„${it.name}“ entfernt`, true); }
});
$("tundo").onclick = () => { if (lastDel) { backend.save(...lastDel); lastDel = null; $("toast").hidden = true; } };
$("clear").onclick = () => {
  const done = [...items.entries()].filter(([, i]) => i.done);
  done.forEach(([id]) => backend.remove(id));
  toast(`${done.length} erledigte entfernt`);
};
$("addform").onsubmit = (e) => { e.preventDefault(); const v = $("txt").value; $("txt").value = ""; addFromText(v); };
$("axgo").onclick = async () => {
  const v = $("ax").value; $("ax").value = "";
  const n = await addFromText(v);
  toast(n ? `${n} Artikel von Alexa übernommen` : "Nichts Neues gefunden");
};
$("namesave").onclick = () => { setName($("name").value); toast("Name gespeichert"); };
$("welcomeform").onsubmit = () => setName($("wname").value);
$("invite").onclick = async () => {
  const link = `${location.origin}${location.pathname}?liste=${listId}`;
  const text = "Unsere gemeinsame Einkaufsliste – Link öffnen, Namen eingeben und oben auf „Installieren“ tippen:";
  if (navigator.share) { try { await navigator.share({ title: "Einkaufsliste", text, url: link }); return; } catch (e) { if (e.name === "AbortError") return; } }
  try { await navigator.clipboard.writeText(link); toast("Einladungslink kopiert – schick ihn der Familie"); }
  catch { prompt("Diesen Link an die Familie schicken:", link); }
};

// ---------- Installieren ----------
function setupInstall() {
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (standalone || store.get("installDismissed")) return;
  const box = $("install");
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  let deferred = null;
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    $("insthint").textContent = "Dann hast du die Liste mit eigenem Symbol auf dem Startbildschirm.";
    $("instgo").hidden = false;
    box.hidden = false;
  });
  $("instgo").onclick = async () => {
    if (!deferred) return;
    deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    if (outcome === "accepted") box.hidden = true;
  };
  addEventListener("appinstalled", () => (box.hidden = true));
  $("instx").onclick = () => { box.hidden = true; store.set("installDismissed", "1"); };
  if (ios) {
    const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    $("insthint").textContent = safari
      ? "Unten auf das Teilen-Symbol (Quadrat mit Pfeil) tippen, dann „Zum Home-Bildschirm“."
      : "Bitte diesen Link in Safari öffnen, dann über Teilen → „Zum Home-Bildschirm“ installieren.";
    box.hidden = false;
  } else if (/Android/.test(ua)) {
    // Falls Chrome kein Installations-Angebot schickt (z. B. anderer Browser): Anleitung zeigen
    setTimeout(() => {
      if (deferred || !box.hidden) return;
      $("insthint").textContent = "Im Browser-Menü (⋮ oben rechts) auf „App installieren“ oder „Zum Startbildschirm hinzufügen“ tippen.";
      box.hidden = false;
    }, 4000);
  }
}

// ---------- Angebote-Seite ----------
function renderStores() {
  $("place").textContent = `Prospekte und Angebote eurer Märkte in ${PLACE.plz} ${PLACE.city}`;
  $("plz2").textContent = PLACE.plz;
  $("stores").innerHTML = STORES.map((st) => `
    <div class="store">
      <div class="sn"><span class="dot" style="background:${esc(st.color)}">${esc(st.name.charAt(0))}</span>
        <div><h3>${esc(st.name)}</h3>${st.note ? `<small>${esc(st.note)}</small>` : ""}</div></div>
      <div class="links">
        <a class="go" href="${esc(st.offers)}" target="_blank" rel="noopener">Angebote</a>
        <a class="mg" href="${esc(st.guide)}" target="_blank" rel="noopener">Prospekt</a>
      </div>
    </div>`).join("");
}
function renderDeals() {
  const open = [...items.values()].filter((i) => !i.done).sort((a, b) => a.name.localeCompare(b.name, "de"));
  $("dealList").innerHTML = open.map((i) =>
    `<li><a href="${esc(searchUrl(i.name))}" target="_blank" rel="noopener">${esc(i.name)}<span>Angebote suchen →</span></a></li>`).join("");
  $("dealEmpty").hidden = open.length > 0;
}
function route() {
  const offers = location.hash === "#angebote";
  $("viewList").hidden = offers;
  $("viewOffers").hidden = !offers;
  if (offers) renderDeals();
  scrollTo(0, 0);
}
addEventListener("hashchange", route);

// ---------- Start ----------
showName();
render();
setupSpeech();
setupInstall();
renderStores();
route();
if (!myName && $("welcome").showModal) $("welcome").showModal();
if (configured) {
  firebaseBackend().then((b) => (backend = b)).catch((e) => {
    console.error(e);
    backend = localBackend();
    setSync("Keine Verbindung zu Firebase – nur lokal");
  });
  backend = { save: async () => toast("Moment, verbinde noch …"), patch: async () => {}, remove: async () => {} };
} else {
  backend = localBackend();
}
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
