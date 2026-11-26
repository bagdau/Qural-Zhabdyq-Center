#!/bin/zsh
cd "${0:A:h}" || exit 1
printf '\n=== CampusAsset · MacBook M1 Pro ===\n'
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) === 24 ? 0 : 1)'; then
  echo 'Node.js 24 орнатылмаған. https://nodejs.org/en/download/ мекенжайынан macOS Apple Silicon / LTS орнатыңыз.'
  read '?Enter басыңыз...'
  exit 1
fi
if [[ ! -d node_modules/pg || ! -d node_modules/qrcode || ! -d node_modules/html5-qrcode ]]; then
  echo 'Алғашқы іске қосу: тәуелділіктер орнатылып жатыр (интернет қажет)...'
  npm install || { echo 'npm install қатесі. Интернетті тексеріңіз.'; read '?Enter басыңыз...'; exit 1; }
fi
printf '\nSupabase параметрлерін .env файлында көрсетіңіз. README.md нұсқаулығын қараңыз.\nТоқтату: Control + C\n\n'
npm start
read '?Enter басыңыз...'
