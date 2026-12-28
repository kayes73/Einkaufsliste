# Familien-Einkaufsliste 🛒

Gemeinsame Einkaufsliste für die ganze Familie:

- **Per Sprache füllen**: Mikrofon antippen und sagen „Milch, sechs Eier und zwei Packungen Nudeln“. Die App erkennt die einzelnen Artikel samt Menge und sortiert sie nach Supermarkt-Abteilung.
- **Live synchronisiert**: Alle Familienmitglieder sehen Änderungen sofort, auch offline wird gespeichert und später abgeglichen.
- **Wer hat's eingetragen?**: Jeder Eintrag zeigt, von wem er stammt (oder „über Alexa“).
- **Alexa**: Eigener Skill: „Alexa, sag kluger Einkauf, wir brauchen Butter“. Zusätzlich lässt sich Alexas eigene Einkaufsliste per Kopieren & Einfügen übernehmen.
- **Als App installierbar** (PWA): Auf dem Handy „Zum Home-Bildschirm hinzufügen“.

> **Warum ein eigener Skill statt Alexas eingebauter Einkaufsliste?**
> Amazon hat Fremd-Apps im Juli 2024 den Zugriff auf die Alexa-Listen entzogen (betrifft auch Bring!, AnyList, Todoist). Ein eigener Skill ist deshalb der einzige Weg, per Alexa direkt in diese Liste zu schreiben.

## Aufbau

```
web/          Die App (HTML/CSS/JS, kein Build nötig)
  js/parse.js   Erkennt Artikel, Mengen und Kategorien (auch vom Alexa-Skill genutzt)
  js/app.js     Oberfläche, Spracheingabe, Sync
functions/    Alexa-Endpoint (Firebase Cloud Function)
alexa/        Alexa-Skill: Manifest und deutsches Sprachmodell
firestore.rules  Zugriffsregeln der Datenbank
test/         Tests für die Spracherkennung der Artikel
```

## Schnell ausprobieren (ohne Sync)

```bash
npm start        # öffnet web/ unter http://localhost:3000
npm test         # Parser-Tests
```

Ohne Firebase-Konfiguration läuft die App nur lokal im Browser.

## Einrichten mit Sync (Firebase, kostenlos im Spark-Tarif)

1. Auf <https://console.firebase.google.com> ein Projekt anlegen.
2. **Authentication** → Anmeldemethode → **Anonym** aktivieren.
3. **Firestore Database** anlegen (Standort z. B. `eur3` / Frankfurt).
4. Projekteinstellungen → „Deine Apps“ → **Web-App** hinzufügen und die Konfiguration in `web/js/firebase-config.js` eintragen.
5. Deployen:
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add            # Projekt auswählen
   firebase deploy --only hosting,firestore
   ```
6. App unter `https://DEIN_PROJEKT.web.app` öffnen, Namen eingeben, **„Familie einladen“** tippen und den Link an alle schicken. Wer den Link öffnet, ist in derselben Liste.

> Der Einladungslink ist der Schlüssel zur Liste: nur an die Familie weitergeben.

**Spracheingabe**: Läuft in Chrome (Android, Desktop), Edge und Safari (iPhone/iPad, macOS). Wo der Browser keine Spracherkennung anbietet (z. B. Firefox), blendet die App das Mikrofon aus; dann geht das Diktieren über das Mikrofon der Handy-Tastatur.

## Alexa-Skill einrichten

Der Skill braucht Cloud Functions, also den **Blaze-Tarif** (Pay-as-you-go). Für eine Familie bleibt das praktisch immer im kostenlosen Kontingent. Am besten ein Budget-Limit setzen.

1. **Listen-ID** herausfinden: In der App „Familie einladen“ → im Link steht `?liste=XXXXXXXX…`. Das ist die ID.
2. Auf <https://developer.amazon.com/alexa/console/ask> einen **Custom Skill** anlegen (Sprache **Deutsch (DE)**, „Provision your own“ als Backend).
3. **Interaction Model** → JSON Editor → Inhalt von `alexa/skill-package/interactionModels/custom/de-DE.json` einfügen → *Build Model*.
4. Die **Skill-ID** (`amzn1.ask.skill.…`) kopieren.
5. Function deployen – am einfachsten in der **Google Cloud Shell** (console.cloud.google.com → oben rechts das Symbol `>_`, Projekt „Einkaufsliste“ wählen):
   ```bash
   git clone https://github.com/kayes73/Einkaufsliste.git && cd Einkaufsliste && bash scripts/alexa-deploy.sh
   ```
   Das Skript fragt nach dem Einladungslink und der Skill-ID, legt sie in `functions/.env` ab (wird nicht eingecheckt) und lädt den Endpoint hoch.
6. In der Alexa-Konsole unter **Endpoint** → HTTPS die URL der Function eintragen (wird beim Deploy angezeigt, z. B. `https://europe-west3-DEIN_PROJEKT.cloudfunctions.net/alexa`) und als Zertifikat *„My development endpoint is a sub-domain of a domain that has a wildcard certificate“* wählen.
7. Unter **Test** auf *Development* stellen. Der Skill ist jetzt auf allen Echo-Geräten verfügbar, die mit deinem Amazon-Konto verbunden sind, ohne Veröffentlichung.

Alternativ mit der ASK CLI: `alexa/skill-package/skill.json` enthält das komplette Manifest (Endpoint-URL vorher anpassen).

### Was man zu Alexa sagen kann

| Sagen | Ergebnis |
|---|---|
| „Alexa, sag kluger Einkauf, wir brauchen Milch und Eier“ | Milch und Eier werden hinzugefügt |
| „Alexa, sag kluger Einkauf, wir brauchen zwei Packungen Nudeln“ | 2 Packungen Nudeln |
| „Alexa, frag kluger Einkauf, was wir brauchen“ | Alexa liest die offenen Artikel vor |
| „Alexa, sag kluger Einkauf, streich die Butter“ | Butter wird abgehakt |
| „Alexa, öffne kluger Einkauf“ | Danach einfach sagen, was fehlt |

Den Aufrufnamen „kluger einkauf“ kannst du in `de-DE.json` (`invocationName`) ändern.

## Entwicklung

- `web/js/parse.js` ist die einzige Quelle für die Artikel-Erkennung. `functions/parse.js` ist eine Kopie und wird beim Deploy automatisch aktualisiert (`npm run sync-parser` für lokal). Ein Test prüft, dass beide gleich sind.
- Datenmodell: `lists/{listId}/items/{itemId}` mit `name`, `qty`, `cat`, `by`, `via` (`app`/`alexa`), `done`, `at`, `doneAt`.

## Artikel aus einem Prospekt übernehmen

- **Android:** Im Prospekt oder auf der Angebotsseite den Artikelnamen markieren (lange drücken) oder den Teilen-Knopf der Seite nutzen → **Teilen** → **Einkauf**. Die App öffnet sich mit dem Artikel im Eingabefeld; auf „Hinzufügen“ tippen. Voraussetzung: Die App ist über Chrome installiert.
- **iPhone:** Einmal einen Kurzbefehl anlegen (App „Kurzbefehle“ → +): *Im Share-Sheet anzeigen* (Text, URLs) → Aktion **„URL öffnen“** mit `https://kayes73.github.io/Einkaufsliste/?add=` + *Kurzbefehleingabe* (als URL codiert). Danach erscheint der Kurzbefehl beim Teilen.
- Allgemein: `…/Einkaufsliste/?add=Milch` füllt das Eingabefeld mit „Milch“.
