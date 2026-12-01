# Rutinappen – produktspec

Den här filen beskriver appen som den är byggd: principer, skärmar, datamodell och
standardrutiner. De numrerade, testbara kriterierna finns i
[acceptance-criteria.md](acceptance-criteria.md), och det är dem som tester och kod hänvisar
till. Utvecklingsmiljön beskrivs i [claude-setup-instructions.md](claude-setup-instructions.md).

## Syfte och designprinciper

Rutinappen är en statisk PWA där ett barn på sin egen Android-telefon ser exakt vad som ska göras just nu, i vilken ordning och hur lång tid som återstår – och känner sig lyckad när det är gjort. Målet är autonomi: att komma i tid med rätt saker utan att en vuxen behöver påminna.

Principer som gäller varje designbeslut:

- **Enkelt före komplett.** Hellre för enkelt än att allt täcks. Barn ska kunna använda och ändra appen själva.
- **Minsta möjliga energi.** Stora träffytor, en sak i fokus, bild eller emoji på varje steg, korta texter.
- **Ingen skam.** Inget rött, inga ord som ”missat”, ”sen” eller ”försenad”. Ogjorda steg försvinner tyst.
- **Bara det som gäller nu.** På morgonen syns inte kvällen och tvärtom. Ny dag, ny lista.
- **Tid som orientering, inte press.** Tänk time-timer och NPF-anpassning: en lugn krympande yta, inga tickande sekunder.
- **Ingen övervakning.** Ingen statistik, ingen historik, ingen föräldravy.

## Integritet

Appen är öppen och kan användas av vem som helst.

- **Allt stannar i telefonen.** Det finns inget konto och ingen server. Namn, rutiner och avbockningar lämnar aldrig telefonen.
- **Inga tredjepartsanrop.** Ingen analys, inga externa typsnitt eller CDN:er. Allt serveras från samma domän.
- **Inga personuppgifter i repot eller i bygget.** Testdata och skärmbilder använder påhittade namn, t.ex. ”Alex” och ”Sam”. En pre-commit-hook och två skript kontrollerar commits, historik och bygge mot en lokal spärrlista som aldrig checkas in.
- **Generiska standarder.** Standardrutiner och standardtider är platshållare som passar en vanlig skolvecka. Egna anpassningar görs i appen och flyttas med export och import, aldrig genom en commit.

## Plattform och teknik

Appen är en statisk SPA som installeras som PWA. Den har ingen backend och inget API, och all användardata ligger i localStorage på respektive telefon.

| Del | Val |
| --- | --- |
| Bygg | Vite + React 19 + TypeScript (strict) |
| Stil | Tailwind v4 med tokens, komponenter från shadcn/ui (Radix) där de fungerar under CSP:n |
| Validering | zod för allt som läses från lagring eller fil |
| PWA | `vite-plugin-pwa` (manifest, service worker, offline efter första laddning) |
| Dra och släpp | `@dnd-kit` (fungerar med touch och tangentbord) |
| Ljud | Web Audio API, två korta syntetiserade toner – inga ljudfiler |
| Skärm | Screen Wake Lock API under pågående rutin |
| Hosting | Statiska filer över HTTPS. Förberett för GitHub Pages under en undersökväg (`/<repo>/`) |
| Målplattform | Chrome på Android, stående läge |
| Språk | Endast svenska |

Service workern uppdaterar sig automatiskt (`registerType: 'autoUpdate'`): en ny version tar över utan att användaren behöver göra något.

Säkerhetsrubrikerna, med en strikt CSP och Trusted Types, har `deploy/headers` som källa. GitHub Pages kan inte skicka egna rubriker, så där levereras CSP:n som en `<meta>`-tagg i `index.html`. Rubriker som saknar meta-form (bland annat `frame-ancestors`, Permissions-Policy, COOP/CORP och nosniff) skickas då inte.

Publicering och deploy är inte gjorda än, se kriterierna 135–138.

## Användare och första start

Vid första start skriver man in sitt namn eller smeknamn och väljer en bild. Valet sparas på telefonen och appen öppnar därefter direkt i Nu-vyn. Det finns ingen inloggning, ingen PIN och inga namn i koden.

- **Välkomstsidan:** en välkomstbild, textfältet ”Vad heter du?” (1–20 tecken), tolv avatarer under ”Välj en bild” och knappen ”Börja”.
- **Avatarerna** är räv, björn, panda, koala, lejon, groda, bläckfisk, enhörning, sköldpadda, uggla, val och bi. De är illustrationer med emoji som reserv.
- Namnet används bara för att hälsa (”God morgon, Alex 🌞”) och i raden överst i Nu-vyn.
- Alla har samma funktioner. Det finns ingen roll som förälder eller barn.
- **Flera personer** kan finnas på samma telefon, högst tio. ”Byt person” i inställningarna visar dem plus ”+ Ny person”. Varje person har egna rutiner, egna avbockningar och eget tema.
- En ny person får standardrutinerna kopierade som sina egna.
- En person kan tas bort, efter en bekräftelse. Den sista personen på telefonen går inte att ta bort.
- Namn, bild och tema kan ändras i inställningarna.

## Rutinmodell

Varje person har tre rutiner: **Morgon**, **Eftermiddag** (efter skolan, t.ex. läxor) och **Kväll**. Varje rutin har en ordnad lista med steg och en sluttid per veckodag. Dagens lista består av de steg som är aktiva för dagens veckodag, i den ordning de ligger.

**Steg**

- Ett steg har emoji, text (1–30 tecken), längd i minuter (1–60) och veckodagar (M T O T F L S, alla på som standard, minst en vald). En rutin har högst 30 steg.
- Väsksaker är vanliga steg, t.ex. ”👟 Gympapåse” med endast en veckodag aktiv.

**Sluttider**

- Varje rutin har en sluttid per veckodag: morgon = ”Iväg” (05:01–12:59), eftermiddag = ”Klart” (13:01–19:00), kväll = ”Släck” (19:01–23:59).
- **Färdsätt (morgon):** varje veckodag har två sluttider, en för 🚶 Går själv och en för 🚗 Skjuts, och ett standardval för dagen. Nu-vyn visar vilket som gäller och det går att byta för just idag med ett tryck. Är bara en av tiderna satt finns inget val och den tiden gäller.
- **Väckningstid (morgon):** varje veckodag kan ha en tid ⏰ Vaknar. Den används bara för att kontrollera att stegen ryms, se Redigering.
- En rutin visas inte en dag som saknar sluttid eller där inget steg är aktivt. Det löser helger och lov.

**Tidsfönster och efterhäng**

| Rutin | Visas från | Visas till |
| --- | --- | --- |
| Morgon | 05:00 | sluttid + 60 min |
| Eftermiddag | 13:00 | 19:00, när kvällen tar vid |
| Kväll | 19:00 | sluttid + 60 min |

Efterhänget på 60 minuter gör att morgon och kväll ligger kvar en stund efter sluttiden. Eftermiddagen har inget efterhäng utan ligger kvar till 19:00 oavsett sluttid. Överlappar två fönster visas den senare rutinen. Ett kvällsfönster som går över midnatt tillhör dagen det började. 60 minuter ligger som en konstant i koden.

**Tidsplan**

Appen räknar baklänges från sluttiden: stegets planerade start = sluttid − summan av minuterna för det steget och alla efterföljande steg idag. Planen används bara för plingen och för takten i Nu-vyn, aldrig för att visa hur mycket någon ligger efter. Nu-kortets ”klar senast” räknas på samma sätt, men bara med de steg som inte är avbockade.

Det pågående steget ska vara klart senast sluttid − summan av minuterna för de ej avbockade stegen efter det. Den tiden står still när klockan går och flyttar sig bara när listan eller sluttiden ändras: ett steg bockas av eller ångras, läggs till, tas bort eller stängs av för idag, eller färdsättet byts. Den som följer tiden på Nu-kortet blir klar till sluttiden.

**Avbockningar**

Avbockningar sparas per rutintillfälle (datum + rutin). När fönstret har stängt raderas de. Ingen historik sparas.

**Tillfälliga steg (bara idag)**

- Ett tillfälligt steg gäller bara pågående tillfälle, t.ex. ”🎨 Ta med teckningen” en enda morgon. Det kommer inte tillbaka nästa gång.
- Det har emoji, text och minuter som ett vanligt steg men inga veckodagar. Högst tio samtidigt.
- Det sparas i tillfällets session, inte bland personens rutiner, och raderas tillsammans med avbockningarna när fönstret stänger. Det ingår inte i export.
- Det läggs sist i dagens lista och räknas som ett vanligt steg: det ingår i tidsplanen, Nu-kortet, plingen, takten och i vad som måste vara klart för firandet.

## Nu-vyn

Nu-vyn är startsidan och visar bara den rutin vars fönster är öppet just nu. Uppifrån och ned:

1. **Personraden:** bild och namn till vänster, kugghjulet till höger.
2. **Rubriken:** rutinens namn och sluttid i klartext (”Morgon · Iväg 07:30”, ”Eftermiddag · Klart 17:00”, ”Kväll · Släck 20:30”). På morgonen står färdsättet under (”🚶 Du går” eller ”🚗 Skjuts”). Finns båda tiderna är det en knapp som byter till det andra för just idag. Sluttid, plan och pling räknas om direkt, och bytet gäller bara det här tillfället.
3. **Time-timer:** en cirkel där en färgad yta krymper medsols mot noll vid sluttiden, som en Time Timer med 60-minutersskiva. Är det mer än 60 minuter kvar är skivan full. Under cirkeln står tiden, aldrig sekunder: ”23 min kvar”, och över en timme ”2 tim 20 min kvar”. Samma lugna färg hela tiden. På låga skärmar är skivan mindre med texten bredvid, så att ”Klart ✓” ryms utan att rulla.
4. **Takten:** en liten bild och en kort rad direkt under tiden: ”Du är på god väg 🌿” eller ”Bra läge att gå vidare 🍃”. Raden blickar bara framåt: inga minuter efter, inget rött, inget nytt ljud. Den byter till ”gå vidare” i samma minut som Nu-kortets ”klar senast” har kommit, alltså när de återstående stegen behöver all tid som är kvar, och går tillbaka så fort det som återstår ryms igen. Inget om takten sparas.
5. **Nu-kortet:** första ej avbockade steget, stort, med bild eller emoji, text och en stor knapp ”Klart ✓”. Under texten står stegets längd och när det senast behöver vara klart för att resten ska hinnas med (”5 min · klar senast 07:12”). Är det mindre tid kvar till dess än steget brukar ta står i stället minuterna som finns, med ett litet löv framför (”🍃 3 min · klar senast 07:12”). Har tiden redan kommit visas inget klockslag och inga minuter efter, bara en lugn rad: ”Dags för nästa steg snart”. Efter sluttiden står bara stegets längd.
6. **Resten av listan:** övriga steg i ordning, mindre, med bild eller emoji, text och minuter. Varje rad kan bockas av med ett tryck, i valfri ordning. Avbockade steg visas nedtonade med bock och kan tryckas igen för att ångras. Tillfälliga steg har etiketten ”bara idag” och ett ✕ för att ta bort dem, följt av samma ”Ångra”-toast som i redigeringen.
7. **”+ Bara idag”:** en diskret knapp under listan öppnar samma ark som ”+ Lägg till” i redigeringen (förslag och ”Eget steg”), men utan veckodagar. Knappen finns så länge fönstret är öppet, även under firandet och efter sluttiden; läggs ett steg till under firandet visas listan igen.

**När allt är klart:** ett tydligt firande – rutinens bild med en kort animation, konfetti och texten ”Allt klart! Bra jobbat 🌟”. Konfettin spelas bara i ögonblicket då sista steget bockas av. Firandet ligger kvar tills fönstret stänger, med den avbockade listan under.

**När sluttiden har passerat och steg återstår:** time-timern ersätts av en lugn text – morgon ”Dags att gå”, eftermiddag ”Snart kvällsdags”, kväll ”Dags att sova” – med en bild för morgon och kväll. Återstående steg ligger kvar och kan bockas av. Ingen räkning uppåt, inget rött.

**Vilovy (inget fönster öppet):** en lugn sida med en bild, en hälsning med namnet som följer tiden på dygnet (God morgon, Hej, God kväll, God natt), ”Ingen rutin just nu” och när nästa rutin börjar, t.ex. ”Nästa: Kväll 19:00” eller ”Nästa: Morgon imorgon 05:00”.

Vyn uppdateras varje minut och när appen blir synlig igen, så att rätt rutin visas direkt när telefonen väcks.

## Ljud och skärm

Appen har två olika diskreta pling och inga pushnotiser. Ljudet är på som standard och stängs av med en enda brytare i inställningarna.

| Händelse | Ljud | Villkor |
| --- | --- | --- |
| Ett steg borde börja | En kort, mjuk och ljus ton (cirka 0,4 s) | Klockan passerar ett stegs planerade start och steget är inte avbockat. Högst ett pling per steg och tillfälle, och ett enda pling även om flera steg borde ha börjat. |
| 5 minuter kvar | Två mjuka toner, lägre och tydligt annorlunda | En gång per tillfälle, 5 min före sluttiden, om något steg återstår. |

Tonerna genereras med Web Audio, med låg volym och utan hård attack. Inga pling när allt redan är klart eller efter sluttiden. När ljudet sätts på spelas plinget en gång som prov.

**Begränsningar:**

- Pling spelas bara när appen är öppen och synlig.
- Android kräver en användargest innan ljud får spelas. Ljudet låses upp vid första tryck i appen.

**Wake Lock:** när en rutin är öppen och steg återstår hålls skärmen tänd. Låset släpps när allt är klart, när fönstret stänger och när appen döljs, och begärs på nytt när appen syns igen. Saknas stöd fungerar appen ändå.

## Visuell stil

Appen ska kännas varm och lugn.

**Teman**

Tre teman finns, och varje person väljer sitt under Inställningar → Tema. Standard är Akvarell.

| Tema | Idé | Typsnitt (SIL OFL) |
| --- | --- | --- |
| Akvarell | Varmt papper, mjukt blågrön timer, runda former, mycket luft | Nunito |
| Skog | Dämpade gröna och jordnära toner, stadigare former, något tätare lista | Atkinson Hyperlegible |
| Skymning | Blek lavendel och skymningsblått med varm persikoaccent, luftigt | Quicksand |

- Varje tema är en komplett uppsättning tokens (färger, typsnitt, radie, täthet, rörelse). Komponenterna innehåller inga temaspecifika val och inga råa färgvärden.
- Alla teman är ljusa och saknar rött. Det finns inget mörkt läge.
- Typsnitten ligger i repot och serveras från samma domän.
- Animationer är korta, mjuka och aldrig blinkande eller snabba. Allt respekterar `prefers-reduced-motion` och visar då en stillbild.

**Illustrationer**

Illustrationerna är gjorda i en enda stil, blyerts och akvarell på genomskinlig bakgrund, som fungerar på alla tre teman. De skapas vid designtid och checkas in som färdiga filer.

| Plats | Typ |
| --- | --- |
| Välkomstsidan | En välkomnande stillbild och tolv avatarer |
| Firandet när allt är klart | Kort animation med transparens och en stillbild, en variant per rutin |
| Vilovyn | Stillbild för dag och för kväll/natt |
| ”Dags att gå” och ”Dags att sova” | Stillbild |
| Takten | Två stillbilder med samma lilla fågel: vilande på en kvist och på väg att lyfta |
| Katalogens steg | En liten illustration per katalogsteg |
| App-ikon | Stillbild i PWA-manifestets storlekar |

**Emoji som grund**

Emoji är obligatoriskt på varje steg, eftersom användarna skapar egna steg som ingen illustration finns för. Ett steg som kommer från katalogen visar katalogens illustration så länge stegets emoji är oförändrad; byter man emoji visas den i stället. Saknas en illustration visas emoji, så användardatan påverkas aldrig av vilka bilder som finns.

**Teknik**

- Filerna ligger i `public/art/` som WebP för stillbilder och WebM med transparens för animationer. De listas i `src/art-manifest.ts` och precachas av service workern så att appen fungerar offline.
- Budget: alla illustrationer tillsammans under 2 MB.
- Bilderna är dekorativa (tom alt-text, namnet eller texten står bredvid) och har fasta mått så att inget flyttar sig när de laddas.

## Redigering

All konfiguration görs i telefonen av personen själv, från kugghjulet. Redigeringen har tre flikar, **Morgon**, **Eftermiddag** och **Kväll**, och varje flik har två delar: stegen och Tider. Längst ned finns inställningarna. Allt sparas direkt vid varje ändring; det finns ingen spara-knapp.

**Steg**

- Listan visar alla stegen i rutinen, oavsett veckodag, i ordning. Varje rad visar bild eller emoji, text, minuter och små veckodagsprickar.
- **Ordning:** dra i handtaget (≡) till höger på raden, eller flytta med tangentbordet.
- **Ändra:** tryck på raden. Arket ”Ändra steg” öppnas med emoji-fält (telefonens vanliga emoji-tangentbord), text, minuter (stegknappar −/+ samt snabbval 2, 5, 10, 15) och sju veckodagsknappar.
- **Ta bort:** knapp i arket. Efter borttagning visas ”Borttaget” med ”Ångra” i 5 sekunder i stället för en bekräftelsedialog.
- **Lägg till:** ”+ Lägg till” under listan öppnar ett ark med ”Eget steg” överst och därefter förslag från katalogen. Ett valt förslag kopieras in som ett eget steg och kan sedan ändras fritt.
- En flik utan steg visar ”Inga steg än. Lägg till ett så visas rutinen 🌱”.

**Tider**

Ett kort per veckodag. På morgonfliken har varje kort ett fält ⏰ Vaknar och två tidsfält, 🚶 Går själv och 🚗 Skjuts, och ett val för vilket som är standard när båda är ifyllda. På eftermiddags- och kvällsfliken har varje kort ett tidsfält. Ett tomt fält betyder att det inte finns någon sådan tid den dagen, och saknar dagen sluttid blir det ingen rutin (en väckningstid ensam ger ingen rutin). Knappen ”Kopiera måndag till alla vardagar” fyller tisdag–fredag och kan ångras.

Under varje sluttid står hur lång tid dagens steg tar och när man senast behöver börja (”Stegen tar 41 min · börja senast 06:49”). Ryms stegen inte mellan start och sluttid visas i stället en lugn upplysning om vad som kan ändras, och överst på fliken står vilka veckodagar det gäller. Upplysningen hindrar aldrig att något sparas. Start är väckningstiden på morgonen, 13:00 på eftermiddagen och 19:00 på kvällen.

**Inställningar** (samma skärm, längst ned, nedtonat):

- **Du:** namn, bild och tema
- **Ljud** på/av
- **Byt person**, med ”+ Ny person” och ”Ta bort”
- **Säkerhetskopia**, ihopfällt: Exportera och Importera (se Data)

**Bakåtknappen** på telefonen stänger det som ligger överst: först ett öppet ark, sedan redigeringen. Från Nu-vyn lämnar den appen.

## Data och kompatibilitet

All användardata ligger i localStorage under ett fåtal nycklar med versionsnummer. Katalogen med förslag ligger i koden och läses aldrig in i användardatan som referens – den kopieras. Därför krockar en ny katalog aldrig med det användaren har valt.

**localStorage-nycklar**

| Nyckel | Innehåll |
| --- | --- |
| `rutin:v1:settings` | `Settings` |
| `rutin:v1:people` | `Person[]` – de personer som skapats på telefonen, högst 10 |
| `rutin:v1:person:<id>` | Personens rutiner (`PersonData`) |
| `rutin:v1:session:<id>` | Avbockningar, spelade pling, dagens färdsättsbyte och tillfälliga steg för pågående tillfälle; raderas när fönstret stänger |
| `rutin:backup:<timestamp>` | Kopia av ett värde som inte gick att läsa, eller av rutinerna före en import; högst 5 behålls |
| `rutin:preview` | Bara i utvecklingsbyggen: förhandsvisningspanelens klockförskjutning |

**Modell**

```ts
type PersonId = string;   // crypto.randomUUID()
type RoutineKind = 'morning' | 'afternoon' | 'evening';
type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = måndag
type Transport = 'walk' | 'drive';
type Theme = 'akvarell' | 'skog' | 'skymning';
type HHMM = string;  // "07:30"

interface Person {
  id: PersonId;
  name: string;        // inmatat av användaren, 1–20 tecken
  avatar: string;      // avatar-id från appen
  theme: Theme;
}

interface Settings {
  schemaVersion: number;             // 1
  currentPersonId: PersonId | null;  // null = visa välkomstsidan
  soundOn: boolean;
}

interface Step {
  id: string;          // crypto.randomUUID()
  emoji: string;
  text: string;        // 1–30 tecken
  minutes: number;     // 1–60
  days: boolean[];     // längd 7, index = Weekday
  catalogId?: string;  // endast information, aldrig en länk som skrivs över
}

interface MorningDay {
  wake: HHMM | null;   // ⏰ Vaknar, bara för kontrollen att stegen ryms
  walk: HHMM | null;   // 🚶 Går själv
  drive: HHMM | null;  // 🚗 Skjuts
  defaultTransport: Transport;
}

interface MorningRoutine {
  steps: Step[];       // ordningen = visningsordningen, högst 30
  days: MorningDay[];  // längd 7
}

interface SimpleRoutine {      // eftermiddag och kväll
  steps: Step[];
  endTimes: (HHMM | null)[];  // längd 7, null = ingen rutin
}

interface PersonData {
  schemaVersion: number;       // 2
  morning: MorningRoutine;
  afternoon: SimpleRoutine;
  evening: SimpleRoutine;
}

interface Session {
  key: string;                     // t.ex. "2026-01-05:afternoon"
  checked: string[];               // step-id:n
  chimed: string[];                // step-id:n + "five-min"
  transportOverride?: Transport;   // byte för just idag (bara morgon)
  extraSteps: Step[];              // tillfälliga steg, högst 10; days ignoreras
}
```

**Katalog från repot**

- `src/catalog.ts` exporterar katalogens steg (`id`, `emoji`, `text`, `minutes`, `kind`) och standardrutinerna (vilka katalog-id:n som ingår, i vilken ordning, och standardtiderna).
- Katalogen får fritt ändras och utökas. Den påverkar bara förslagsarket och standardrutinerna för nya personer.
- Befintlig användardata rörs aldrig av en katalogändring.

**Versioner och migreringar**

- Inställningar och personlista har schemaversion 1, personens rutiner version 2 (version 2 lade till väckningstiden). Vid uppstart körs en kedja av migreringsfunktioner över all lagrad data innan något renderas.
- Allt som läses valideras med zod. Data som inte går att tolka ersätts aldrig tyst: en kopia sparas under `rutin:backup:<timestamp>` innan standard läggs in, och en upplysning visas en gång.
- Rutiner som sparats av en nyare version av appen lämnas orörda. Appen ber då om en omladdning.
- Ändras datan i en annan flik eller i den installerade appen läses den om utan omladdning.
- Går det inte att spara (fullt eller avstängt) fortsätter appen i minnet och säger till en gång.

**Export och import**

- **Exportera** delar (via telefonens delningsmeny) eller laddar ned filen `rutiner-ÅÅÅÅ-MM-DD.json` med den aktuella personens rutiner. Filen innehåller inget namn, ingen bild, inget tema och inga avbockningar.
- **Importera** läser en sådan fil (högst 100 kB), kör migreringarna och ersätter den aktuella personens rutiner efter en bekräftelse. De tidigare rutinerna sparas först som säkerhetskopia. Så kan en vuxen göra i ordning rutinerna på sin telefon och flytta dem till ett barns.
- Funktionen ligger ihopfälld under ”Säkerhetskopia” så att den inte stör det vanliga gränssnittet.

## Standardrutiner

Morgonen summerar till 41 minuter, eftermiddagen till 42 och kvällen till 51, och alla steg är aktiva alla dagar. 💊 Ta medicin ligger med i morgon- och kvällsrutinen och tas bort där den inte behövs. Alla tider är platshållare som var och en ändrar till sina egna.

**Morgon** – måndag–fredag: ⏰ Vaknar 06:50, 🚶 Går själv 08:00 (standard) och 🚗 Skjuts 08:15. Lördag–söndag: ⏰ Vaknar 07:30 men ingen tid att gå, alltså ingen rutin.

| # | Steg | Min |
| --- | --- | --- |
| 1 | ⏰ Upp ur sängen | 2 |
| 2 | 🚽 Gå på toaletten | 3 |
| 3 | 👕 Klä på dig | 5 |
| 4 | 🥣 Ät frukost | 15 |
| 5 | 💊 Ta medicin | 1 |
| 6 | 🍽️ Ta undan disken | 2 |
| 7 | 🪥 Borsta tänderna | 3 |
| 8 | 💇 Borsta håret | 2 |
| 9 | 🎒 Kolla skolväskan | 3 |
| 10 | 🧥 Skor och jacka på och gå | 5 |

**Eftermiddag** – sluttid 17:00 måndag–fredag, ingen rutin lördag–söndag

| # | Steg | Min |
| --- | --- | --- |
| 1 | 🧥 Häng av jacka och skor | 2 |
| 2 | 🎒 Packa upp skolväskan | 3 |
| 3 | 📝 Lämna lappar till en vuxen | 2 |
| 4 | 🍎 Ät mellanmål | 15 |
| 5 | 📚 Gör läxan | 20 |

**Kväll** – sluttid 20:30 söndag–torsdag, ingen rutin fredag–lördag

| # | Steg | Min |
| --- | --- | --- |
| 1 | 🥪 Ät kvällsmat | 15 |
| 2 | 💊 Ta medicin | 1 |
| 3 | 🎒 Packa skolväskan | 5 |
| 4 | 👖 Ta fram kläder till imorgon | 5 |
| 5 | 🔌 Ladda mobilen | 2 |
| 6 | 🩳 Pyjamas på | 5 |
| 7 | 🪥 Borsta tänderna | 3 |
| 8 | 📖 Varva ner | 10 |
| 9 | 🛏️ Gå och lägg dig | 5 |

**Extra i katalogen**, för att lägga till själv: 👟 Gympapåse, 🎵 Öva instrument, 🚿 Duscha, 🍎 Ta med frukt, 📕 Biblioteksbok, 🧤 Vantar och mössa, 🔑 Nyckel, 📱 Mobilen i fickan.

## Utveckling och test

Utvecklingen sker testdrivet: varje beteende börjar som ett fallerande test, sedan minsta kod som gör det grönt, sedan refaktorering. All logik ligger i rena funktioner utan React, DOM eller systemklocka.

| Lager | Innehåll | Testas med |
| --- | --- | --- |
| `src/domain/` | Tidsfönster, sluttid och färdsätt, baklängesplan, Nu-steg, takt, kontrollen att stegen ryms, pling-beslut, migreringar, katalog → standardrutin | Vitest, rena enhetstester |
| `src/ports/` | Klocka, lagring, ljud, wake lock, filer och historik bakom små interface | Fakes i tester, riktiga adaptrar i appen |
| `src/ui/` | Vyer och komponenter | Vitest + React Testing Library + user-event |
| Hela appen | Huvudflödena, offline, tillgänglighet och säkerhetsrubriker på det byggda resultatet | Playwright, Chromium i mobil-viewport |

**Principer**

- Klockan injiceras. Ingen `new Date()` i domänen; tidsberoende UI-tester använder fejkade timers.
- Lagring, ljud, wake lock, filer och historik nås bara via portar, så att tester kan verifiera anrop med enkla fakes.
- Testdata byggs med builders, t.ex. `aStep().withMinutes(5)`, i stället för stora literals.
- UI-tester frågar efter roll och struktur, inte efter CSS-klasser, och hänvisar till textkonstanterna i `src/domain/copy.ts` där det går.
- Ett test per beteende, namngivet efter beteendet och med kriteriets nummer.

**CI**

Vid varje push körs typkontroll, ESLint, formatkontroll, enhetstester med täckning, granskning av produktionsberoenden (`pnpm audit`), bygge och Playwright. Domänen har täckningströsklar i `vite.config.ts`; för UI finns inget hårt täckningsmål.

## Avgränsningar

- Backend, API, konton, PIN och synk mellan enheter
- Föräldravy, statistik, historik och belöningssystem
- Pushnotiser och ljud när appen är stängd
- Olika rutiner beroende på vilket hem man är i och skolschema/lov utöver ”ingen rutin” per veckodag
- Fler rutiner än morgon, eftermiddag och kväll
- Tillfälliga steg i förväg för ett kommande tillfälle, och att flytta eller ändra tillfälliga steg i listan
- Att använda väckningstiden till något annat än kontrollen att stegen ryms
- iOS-anpassning, mörkt läge, liggande läge och andra språk än svenska

Det verkliga måttet: att komma iväg i tid med rätt saker och känna sig lyckad.
