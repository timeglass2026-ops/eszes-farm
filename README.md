# Eszes Farm

Telepnapló app az Eszes Farm pulyka előnevelő telepéhez. Telefonra telepíthető webapp (PWA): ikon a kezdőképernyőn, teljes képernyő, offline indulás.

- **App:** `docs/` (GitHub Pages innen szolgálja ki). Firebase: belépés felhasználónévvel (Authentication), adatok a Firestore-ban, jogosultság a `firestore.rules` szerint.
- **Értesítés, ébresztő:** az ingyenes ntfy appon át, szerver nélkül (a böngésző küldi, az időzítettet az ntfy.sh tartja, legfeljebb 3 napra előre).
- **Beállítás:** [BEALLITAS.md](BEALLITAS.md)

## Fejlesztés, próba

```bash
npm install
npx esbuild vendor-entry.js --bundle --format=esm --minify --outfile=docs/vendor/firebase.js --legal-comments=none
npx firebase emulators:start --only auth,firestore --project demo-eszes   # külön ablakban
node test/serve.js 3200 demo-eszes-1                                     # külön ablakban
node test/e2e.js "" 3200                                                  # tulaj + 3 profil, szabályok, értesítések
```
