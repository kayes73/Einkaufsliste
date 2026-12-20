#!/usr/bin/env bash
# Richtet den Alexa-Endpoint ein. Gedacht für die Google Cloud Shell
# (console.cloud.google.com → Symbol ">_" oben rechts), dort ist alles vorinstalliert.
#
#   git clone https://github.com/kayes73/Einkaufsliste.git && cd Einkaufsliste && bash scripts/alexa-deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT="einkaufsliste-4432e"
if ! command -v firebase >/dev/null; then firebase() { npx --yes firebase-tools@latest "$@"; }; fi

echo
echo "== Alexa-Endpoint für die Familien-Einkaufsliste =="
echo
read -rp "Einladungslink der Liste (aus der App: 'Familie einladen'): " LINK
LIST_ID="$(printf '%s' "$LINK" | sed -n 's/.*liste=\([A-Za-z0-9]\{20,64\}\).*/\1/p')"
[ -z "$LIST_ID" ] && LIST_ID="$(printf '%s' "$LINK" | tr -cd 'A-Za-z0-9')"
if ! [[ "$LIST_ID" =~ ^[A-Za-z0-9]{20,64}$ ]]; then echo "Das sieht nicht nach einem Einladungslink aus."; exit 1; fi

read -rp "Skill-ID aus der Alexa Developer Console (amzn1.ask.skill....): " SKILL_ID
SKILL_ID="$(printf '%s' "$SKILL_ID" | tr -d '[:space:]')"
if ! [[ "$SKILL_ID" =~ ^amzn1\.ask\.skill\. ]]; then echo "Die Skill-ID beginnt mit amzn1.ask.skill."; exit 1; fi

# Wird nicht ins Repo eingecheckt (.gitignore): die Listen-ID ist der Schlüssel zur Liste.
printf 'LIST_ID=%s\nALEXA_SKILL_ID=%s\n' "$LIST_ID" "$SKILL_ID" > functions/.env
cp web/js/parse.js functions/parse.js

echo; echo "Installiere Abhängigkeiten …"
(cd functions && npm install --no-audit --no-fund --silent)

if ! firebase projects:list >/dev/null 2>&1; then
  echo; echo "Bitte einmal bei Firebase anmelden (Link öffnen, Code hier einfügen):"
  firebase login --no-localhost
fi

echo; echo "Lade den Alexa-Endpoint hoch (dauert ein paar Minuten) …"
firebase deploy --only functions --project "$PROJECT" --force

URL="https://europe-west3-${PROJECT}.cloudfunctions.net/alexa"
echo
echo "=============================================================="
echo " Fertig! Diese Adresse in der Alexa Developer Console unter"
echo " Build → Endpoint → HTTPS → Default Region eintragen:"
echo
echo "   $URL"
echo
echo " SSL-Zertifikat: 'My development endpoint is a sub-domain of a"
echo " domain that has a wildcard certificate from a certificate authority'"
echo "=============================================================="
