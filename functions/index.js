// Alexa-Endpoint: nimmt Anfragen des eigenen Alexa-Skills entgegen und schreibt
// direkt in dieselbe Firestore-Liste, die die Web-App benutzt.
import { onRequest } from "firebase-functions/v2/https";
import { defineString } from "firebase-functions/params";
import { logger } from "firebase-functions";
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import Alexa from "ask-sdk-core";
import { SkillRequestSignatureVerifier, TimestampVerifier } from "ask-sdk-express-adapter";
import { parseItems, normalize } from "./parse.js";

const LIST_ID = defineString("LIST_ID", { description: "ID der Familienliste (steht im Einladungslink hinter ?liste=)" });
const SKILL_ID = defineString("ALEXA_SKILL_ID", { description: "Skill-ID aus der Alexa Developer Console (amzn1.ask.skill....)" });

initializeApp();
const db = getFirestore();
const itemsCol = () => db.collection("lists").doc(LIST_ID.value()).collection("items");

async function openItems() {
  const snap = await itemsCol().where("done", "==", false).get();
  return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.at || 0) - (b.at || 0));
}

function joinDe(list) {
  if (list.length <= 1) return list.join("");
  return `${list.slice(0, -1).join(", ")} und ${list[list.length - 1]}`;
}

const slotValue = (input, name) => Alexa.getSlotValue(input.requestEnvelope, name) || "";

// ---------- Handler ----------
const Launch = {
  canHandle: (i) => Alexa.getRequestType(i.requestEnvelope) === "LaunchRequest",
  handle: (i) =>
    i.responseBuilder
      .speak("Kluger Einkauf ist bereit. Was soll auf die Liste?")
      .reprompt("Sag zum Beispiel: setz Milch und Eier auf die Liste.")
      .getResponse(),
};

const isIntent = (name) => (i) =>
  Alexa.getRequestType(i.requestEnvelope) === "IntentRequest" && Alexa.getIntentName(i.requestEnvelope) === name;

const AddItem = {
  canHandle: isIntent("AddItemIntent"),
  async handle(i) {
    const text = slotValue(i, "artikel");
    const parsed = parseItems(text);
    if (!parsed.length) {
      return i.responseBuilder.speak("Das habe ich nicht verstanden. Was soll auf die Liste?").reprompt("Was soll auf die Liste?").getResponse();
    }
    const existing = new Set((await openItems()).map((it) => normalize(it.name)));
    const added = [];
    const already = [];
    const batch = db.batch();
    for (const it of parsed) {
      if (existing.has(normalize(it.name))) { already.push(it.name); continue; }
      existing.add(normalize(it.name));
      const doc = { name: it.name, qty: it.qty, cat: it.cat, by: "Alexa", via: "alexa", done: false, at: Date.now() };
      if (it.shop) doc.shop = it.shop;
      batch.set(itemsCol().doc(), doc);
      added.push((it.qty ? `${it.qty} ${it.name}` : it.name) + (it.shop ? ` von ${it.shop}` : ""));
    }
    if (added.length) await batch.commit();
    let speech = added.length ? `Okay, ${joinDe(added)} ${added.length === 1 ? "steht" : "stehen"} jetzt auf der Liste.` : "";
    if (already.length) speech += ` ${joinDe(already)} ${already.length === 1 ? "stand" : "standen"} schon drauf.`;
    return i.responseBuilder.speak(speech.trim()).withShouldEndSession(true).getResponse();
  },
};

const ReadList = {
  canHandle: isIntent("ReadListIntent"),
  async handle(i) {
    const items = await openItems();
    if (!items.length) return i.responseBuilder.speak("Die Einkaufsliste ist leer.").withShouldEndSession(true).getResponse();
    const names = items.slice(0, 20).map((it) => (it.qty ? `${it.qty} ${it.name}` : it.name));
    const more = items.length > 20 ? ` und ${items.length - 20} weitere` : "";
    return i.responseBuilder
      .speak(`Auf der Liste ${items.length === 1 ? "steht" : "stehen"}: ${joinDe(names)}${more}.`)
      .withShouldEndSession(true)
      .getResponse();
  },
};

const RemoveItem = {
  canHandle: isIntent("RemoveItemIntent"),
  async handle(i) {
    const wanted = parseItems(slotValue(i, "artikel")).map((p) => normalize(p.name));
    const items = await openItems();
    const hits = items.filter((it) => wanted.some((w) => normalize(it.name) === w || normalize(it.name).includes(w) || w.includes(normalize(it.name))));
    if (!hits.length) return i.responseBuilder.speak("Das steht nicht auf der Liste.").withShouldEndSession(true).getResponse();
    const batch = db.batch();
    hits.forEach((it) => batch.update(itemsCol().doc(it.id), { done: true, doneAt: Date.now() }));
    await batch.commit();
    return i.responseBuilder.speak(`Erledigt, ${joinDe(hits.map((h) => h.name))} abgehakt.`).withShouldEndSession(true).getResponse();
  },
};

const Help = {
  canHandle: isIntent("AMAZON.HelpIntent"),
  handle: (i) =>
    i.responseBuilder
      .speak("Du kannst sagen: setz Milch und Brot auf die Liste. Oder: was steht auf der Liste? Oder: streich die Milch. Was möchtest du?")
      .reprompt("Was möchtest du?")
      .getResponse(),
};

const StopCancel = {
  canHandle: (i) => isIntent("AMAZON.StopIntent")(i) || isIntent("AMAZON.CancelIntent")(i) || isIntent("AMAZON.NoIntent")(i),
  handle: (i) => i.responseBuilder.speak("Bis dann!").withShouldEndSession(true).getResponse(),
};

const Fallback = {
  canHandle: isIntent("AMAZON.FallbackIntent"),
  handle: (i) =>
    i.responseBuilder.speak("Das habe ich nicht verstanden. Sag zum Beispiel: setz Butter auf die Liste.").reprompt("Was soll auf die Liste?").getResponse(),
};

const SessionEnded = {
  canHandle: (i) => Alexa.getRequestType(i.requestEnvelope) === "SessionEndedRequest",
  handle: (i) => i.responseBuilder.getResponse(),
};

const ErrorHandler = {
  canHandle: () => true,
  handle(i, err) {
    logger.error("Alexa-Fehler", err);
    return i.responseBuilder.speak("Da ist leider etwas schiefgegangen. Versuch es gleich nochmal.").withShouldEndSession(true).getResponse();
  },
};

let skill;
function getSkill() {
  if (!skill) {
    skill = Alexa.SkillBuilders.custom()
      .addRequestHandlers(Launch, AddItem, ReadList, RemoveItem, Help, StopCancel, Fallback, SessionEnded)
      .addErrorHandlers(ErrorHandler)
      .withSkillId(SKILL_ID.value())
      .create();
  }
  return skill;
}

export const alexa = onRequest({ region: "europe-west3", maxInstances: 2 }, async (req, res) => {
  if (req.method !== "POST") { res.status(405).send("Nur POST"); return; }
  const body = req.rawBody ? req.rawBody.toString("utf8") : JSON.stringify(req.body);
  try {
    // Pflicht laut Amazon: prüfen, dass die Anfrage wirklich von Alexa kommt.
    await new SkillRequestSignatureVerifier().verify(body, req.headers);
    await new TimestampVerifier().verify(body);
  } catch (err) {
    logger.warn("Abgelehnte Anfrage", err.message);
    res.status(400).send("Ungültige Anfrage");
    return;
  }
  try {
    const response = await getSkill().invoke(JSON.parse(body));
    res.json(response);
  } catch (err) {
    logger.error(err);
    res.status(500).send("Fehler");
  }
});
