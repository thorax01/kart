# Fartfest

Kartracing i 3D i webbläsaren: du mot sju datorförare på tre banor. Drifta genom
kurvorna för att ladda miniturbo, plocka föremål ur kristallerna och försök vinna.
Alla figurer, banor och föremål är egna. Spelet är byggt för mobilen (Android) och är
roligast med telefonen på tvären, men fungerar också på datorn.

Installera på Android: öppna `https://thorax01.github.io/kart/` i Chrome och välj
*Lägg till på startskärmen*. Spelet fungerar sedan utan uppkoppling.

## Köra

- **Gas** sköts automatiskt.
- **Styra:** sätt tummen på vänster halva och dra åt sidan. Under Inställningar kan
  du välja *Luta* i stället: håll telefonen på tvären och vrid den som en ratt
  (accelerometern mäter vinkeln, fullt utslag vid ungefär 26°).
- **Känslighet** (Låg, Normal, Hög) styr hur långt man drar eller vrider för fullt
  rattutslag. **Styrhjälp** rätar upp kartan längs vägen när man inte styr och drar den
  bort från kanten.
- **Drift:** håll in DRIFT medan du svänger. Gnistorna från bakhjulen blir blå, orange
  och sist lila. Släpp för en miniturbo, och ju längre driften varit desto längre blir turbon.
- **Startturbo:** håll in DRIFT när det står 1 i nedräkningen.
- **Föremål** (tryck på föremålsknappen):
  - ⚡ Turbo
  - 🚀 Raket, som letar upp föraren framför dig
  - 🔮 Studsboll, som skjuts rakt fram och studsar mot kanterna
  - 💧 Oljefläck, som läggs bakom dig
  - 🛡️ Sköld mot en träff
- **Orange pilar** på vägen ger turbo. Utanför vägen går det trögt.
- **Dator:** piltangenter eller WASD, mellanslag = drift, X = föremål, S = broms, Esc = paus.

## Förare och banor

Åtta egna förare, djur (och en robot) i racerhjälmar: Rasmus Räv, Kim Kanin, Robbi Robot,
Pia Panda, Dani Drake, Kaja Katt, Bosse Björn och Ulla Uggla. Varje kart har egna färger,
eget nummer och ett eget kännetecken på hjälmen.

| Bana | Miljö |
| --- | --- |
| Solkusten | Böljande kustväg i solsken med ett krön där man lyfter |
| Neonstaden | Våt asfalt och neon en sen kväll, en åtta med bro över korsningen |
| Snöpasset | Slingrande bergsväg upp genom snön och ner igen |

Tre fartnivåer: Lugn, Normal och Snabb. Bästa placering och tid sparas per bana och nivå.

## Grafik

Fokus ligger på det som händer på vägen. Allt ritas med kod, så inga modeller eller
bilder laddas ner.

- **Kartarna** har bilnack med klarlack (MeshPhysical clearcoat) som speglar banans
  himmel, kolfiberbotten, kromade avgasrör och motor, spoilrar, nummerskyltar och
  strålkastare. Däcken har mönster som syns när de rullar, framhjulen svänger och ratten
  vrids. Karossen lutar i kurvorna, gungar med motorn och trycks ihop när den landar efter
  ett hopp.
- **Förarna** har hjälmar med skimrande visir (iridescence). De lutar huvudet och vrider
  ratten.
- **Effekterna** är gnistor från bakhjulen i driftens färg, däckrök, sladdspår som ligger
  kvar på asfalten, turbolågor ur avgasrören, damm och snörök utanför vägen, explosioner
  med tryckvåg, kristaller som splittras och fartstreck vid turbo.
- **Vägen** har asfalt med grus och normalkarta, våta blanka fläckar på kvällsbanan,
  kantlinjer, mittstreck och rödvita kantstenar i kurvorna. Den har också turboplattor med
  rörliga pilar, skimrande kristaller, en startportal med startljus och barriärer.
- Mjuka skuggor följer spelaren, och glöd (bloom) och ACES-tonmappning används.
- **Grafiknivåer:** *Max* (full upplösning, skuggkarta 4096), *Snygg* (standard) och
  *Snabb* (för äldre telefoner).

## Filer

| Fil | Innehåll |
| --- | --- |
| `index.html` | Sidan, menyer, HUD och touchkontroller |
| `js/spel.js` | Huvudfilen: rendering, kamera, effekter, styrning, HUD, menyer |
| `js/lopp.js` | Körfysik (drift, hopp, barriärer), datorförare, föremål, varv och placering |
| `js/bana.js` | Banorna som data och 3D-modellen av vägen, terrängen och omgivningen |
| `js/kart.js` | Kartarna och förarna i 3D |
| `js/effekter.js` | Partiklar, sladdspår, himmel och fartstreck |
| `js/geo.js` | Hjälpfunktioner för geometri och texturer |
| `js/ljud.js` | Motorljud, effekter och musik med Web Audio |
| `lib/three/` | Three.js r170 (`three@0.170.0`, MIT) med tilläggen för bloom |
| `sw.js`, `manifest.webmanifest` | Gör spelet installerbart och spelbart utan nät |
| `scripts/ikoner.py` | Ritar ikonerna (`python scripts/ikoner.py`, kräver Pillow) |

För felsökning finns `fartfest` i webbläsarens konsol (`fartfest.lopp` och `fartfest.bana`).

## Köra lokalt

```
python -m http.server 8792
```

Öppna sedan http://localhost:8792.
