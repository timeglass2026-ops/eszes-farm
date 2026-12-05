# Eszes Farm – beállítás lépésről lépésre

Minden ingyenes. Kb. 15 perc. Két dolog kell hozzá: egy **GitHub tároló** (ott lesz az app, mint a TimeGlass) és egy **Firebase projekt** (ott vannak az adatok).

## 1. GitHub tároló (2 perc)

1. Nyisd meg: https://github.com/new
2. **Repository name:** `eszes-farm`
3. Válaszd: **Public** (az ingyenes GitHub oldalhoz ez kell; az adatok nem itt vannak, hanem a Firebase-ben, jelszóval védve).
4. **Create repository**.
5. Engedd, hogy Claude feltöltse az appot: https://github.com/apps/claude/installations/select_target → a fiókodnál **Configure** → **Repository access** alatt add hozzá az `eszes-farm` tárolót → **Save**.
6. Szólj Claude-nak: „kész a tároló”. Feltölti az appot.
7. Utána kapcsold be az oldalt: https://github.com/timeglass2026-ops/eszes-farm/settings/pages → **Source: Deploy from a branch**, Branch: `main`, mappa: **`/docs`** → **Save**. Pár perc múlva az app itt lesz: **https://timeglass2026-ops.github.io/eszes-farm/**

## 2. Firebase projekt (10 perc)

1. Nyisd meg: https://console.firebase.google.com → **Projekt létrehozása** (Create a project).
   - Név: `eszes-farm`. A Google Analytics-et **kapcsold ki**, nem kell.
   - Fizetős csomagot **ne** válassz: az ingyenes „Spark” csomag elég, bankkártya sem kell.
2. **Belépés bekapcsolása:** bal oldalt **Build › Authentication › Get started** → **Sign-in method** fül → **Email/Password** → **Enable** (csak az első kapcsoló) → **Save**.
3. **Az app címének engedélyezése:** ugyanitt **Settings** fül → **Authorized domains** → **Add domain** → `timeglass2026-ops.github.io` → **Add**.
4. **Adatbázis:** **Build › Firestore Database › Create database**
   - Location: **europe-west3 (Frankfurt)** vagy bármelyik európai.
   - **Start in production mode** → **Create**.
5. **Jogosultsági szabályok:** a Firestore oldalán a **Rules** fül → töröld ki, ami ott van, és másold be a tárolóban lévő `firestore.rules` fájl teljes tartalmát → **Publish**.
   Ez biztosítja, hogy mindenki csak a saját beírásait módosíthassa, a profilokat csak te kezelhesd, és idegen ne lásson semmit.
6. **Az app azonosítói:** bal felül a fogaskerék → **Project settings** → lent **Your apps** → a **`</>`** (Web) ikon → App nickname: `Eszes Farm` → (a Firebase Hosting pipát **ne** tedd be) → **Register app**.
   Megjelenik egy `const firebaseConfig = { apiKey: "...", authDomain: "...", ... };` rész. **Ezt másold be Claude-nak.** Ezek nem titkos adatok, az app nyilvánosan is tartalmazza őket; az adatokat a 5. lépés szabályai védik.

## 3. Első indítás (tulaj)

1. Nyisd meg az appot: https://timeglass2026-ops.github.io/eszes-farm/
2. Alul: **telep létrehozása** → add meg a neved, a felhasználóneved (pl. `erik`) és a jelszavad. Ettől leszel a tulaj.
3. **Több › Beállítások:**
   - **Korábbi rotációk betöltése:** válaszd ki az `eszes-farm-elozmenyek.json` fájlt (Claude küldte, az Excel 8 rotációja).
   - **Új rotáció indítása** az istállókkal és a bak/tojó létszámmal.
   - **Silók** felvétele.
   - **Új profil** minden dolgozónak és a telepvezetőnek: név, felhasználónév, kezdő jelszó, szerepkör.

## 4. A dolgozók telefonja (dolgozónként 3 perc)

1. Küldd el neki a linket, a felhasználónevét és a kezdő jelszavát.
2. **Kezdőképernyőre tétel:**
   - **iPhone:** Safariban nyissa meg a linket → **Megosztás** gomb (négyzet felfelé nyíllal) → **Főképernyőhöz adás**.
   - **Android:** Chrome-ban nyissa meg → felugrik a **Telepítés** gomb, vagy a **⋮** menü → **Alkalmazás telepítése**.
   Ezután az Eszes Farm ikonról indul, teljes képernyőn, mint egy app.
3. Lépjen be, és a **Profilom** alatt cserélje le a jelszavát.
4. **Értesítés és ébresztő:**
   - Töltse le az ingyenes **ntfy** appot (App Store / Google Play).
   - Az Eszes Farm **Több** oldalán látja a saját csatornanevét (és a közöset). Az ntfy appban a **+** gombbal adja hozzá mindkettőt (szerver: az alapértelmezett `ntfy.sh`).
   - Nyomja meg a **Próbaértesítés küldése** gombot. Ha megjön, kész.
   - Ébresztőhöz az ntfy app beállításaiban engedélyezze a hangos / sürgős értesítést (Androidon: „Keep alarm sounding” és a csatornánál „Instant delivery”; iPhone-on a Fókusz módban engedélyezze az ntfy-t).

## Jó tudni

- **Társtulaj (pl. Eszes Csaba):** a Beállításokban új profilnál válaszd a **Társtulaj** szerepkört. Ugyanazt tudja, mint a tulaj (profilok, rotációk, előzmények). Ehhez a Firebase-ben egyszer újra be kell másolni a `firestore.rules` fájl tartalmát (Firestore › Rules › Publish).
- **Egy istállós betelepítés:** új rotációnál a többi istállóba írj 0-t. Amikor áthordjátok a madarak egy részét, a **Rögzítés** oldalon az **Áthordás istállók között** résznél add meg, hány bakot és tojót vittetek át. Utána a riasztások az új létszámokkal számolnak.
- **Elhullási riasztás:** a határokat az app a korábbi rotációkból számolja életkor szerint (Elemzés › Rotációk alján látod). Sárga: a szokásosnál több (10 napból csak 1-en volt ennyi). Piros: több, mint eddig bármelyik napon ebben a korban.
- **Takarmány és víz norma:** az Aviagen B.U.T. 6 hivatalos görbéje, a telep adataihoz igazítva (1–4. hét 1,59 kg, 5–6. hét 2,1 kg madaranként). Víz: a takarmány kétszerese literben, 20–25 °C-on. Mindhárom szám átírható a Beállításokban.

- **Elfelejtett jelszó:** a Beállításokban tiltsd le a régi profilt, és hozz létre újat (a régi beírásai megmaradnak a naplóban).
- **Ébresztők:** a feladat kiírásakor megadott időpontokra (pl. `22:00, 01:00, 03:30`) az ntfy legfeljebb 3 nappal előre tud időzíteni. A távolabbi napok ébresztőit az app akkor ütemezi be, amikor a dolgozó vagy egy vezető megnyitja az appot (naponta egyszer elég). Ha egy időzített feladatot törölsz, a már beütemezett ébresztő még megszólalhat.
- **Ingyenes keret:** a Firebase ingyenes csomagja napi 50 000 olvasást és 20 000 írást ad. Egy telepnek ez bőven elég.
- **AI összefoglaló:** ebben a változatban nincs (az csak a Claude oldalon ingyenes). A szabály alapú riasztások és javaslatok működnek.
