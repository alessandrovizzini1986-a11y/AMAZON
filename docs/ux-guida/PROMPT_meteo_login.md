# Prompt: pagina di accesso con il meteo vero (fuori dalle feste)

Richiesta del titolare del 10/12/2026: «Fuori dal periodo di feste la pagina del login deve rispecchiare il meteo del luogo
da cui ci si trova; se chiedi la posizione, specifica che è solo per il meteo, e inizia a chiederlo dopo le feste. Sole,
pioggia, neve, grandine, nebbia (che si dirada col mouse e non copre del tutto il login). Con il sole la pagina più
luminosa, nuvoloso o pioggia più scura. Un assistente sempre, non il pupazzo di neve: qualcosa delle consegne, un
furgoncino carino. Link per vedere come viene con ogni meteo.»

## Ricerca fatta (10/12/2026)

- **Dati meteo: Open-Meteo** (`api.open-meteo.com/v1/forecast`): gratis, senza chiave, risponde con
  `access-control-allow-origin: *` (verificato), limite 10.000 chiamate al giorno per indirizzo. Campi `current`:
  `weather_code` (codici WMO), `is_day`, `cloud_cover`, `precipitation`, `temperature_2m`, `wind_speed_10m`.
  Termini: gratis per uso non commerciale, che comprende «siti privati senza abbonamenti né pubblicità»; per altro c'è il
  piano a pagamento. Codici WMO: 0–1 sereno, 2–3 nuvoloso, 45–48 nebbia, 51–67 e 80–82 pioggia, 71–77 e 85–86 neve,
  95 temporale, 96–99 temporale con grandine.
- **Posizione** (web.dev, «Permissions best practices» e «User location»): mai chiederla all'apertura della pagina;
  spiegare prima a cosa serve; chiederla dopo un gesto dell'utente (pulsante «usa la mia posizione»); avere sempre
  un'alternativa se viene negata.
- **Nebbia che si dirada col mouse**: la tecnica della pagina di accesso di Canva (maschera costruita dal movimento del
  cursore sopra uno strato sfocato) e il «fog of war» su canvas (si cancella dove passa il cursore, poi si richiude piano).
- **Animazioni** (web.dev, MDN `prefers-reduced-motion`): un solo canvas decorativo (`aria-hidden`), pochi elementi,
  pausa quando la scheda non è in vista, rispetto di «riduci animazioni».

## Regole

1. **Quando**: il meteo c'è solo quando non c'è la neve delle feste (`faseNeve` = null: dal 7 gennaio, quando il pupazzo
   è volato via, fino al 30 novembre). Nel periodo delle feste resta tutto com'è.
2. **Dove**: all'inizio il meteo della sede (Bologna). In un angolo c'è «📍 Usa il meteo di dove sei»: prima spiega
   «La posizione serve solo per il meteo di questa pagina: resta sul tuo computer, non arriva al sito», poi chiede la
   posizione al browser. Coordinate arrotondate a 2 decimali (circa 1 km) e mandate solo a Open-Meteo, dal browser.
   Se la posizione è negata si resta su Bologna, senza chiedere di nuovo.
3. **Quanto spesso**: il meteo si legge al massimo ogni 30 minuti (copia nel browser).
4. **Come si vede**:
   - sole: cielo chiaro e luminoso, sole con raggi lenti; di notte cielo scuro con luna e stelle;
   - nuvole: nuvole che passano, cielo grigio-azzurro, un po' più scuro;
   - pioggia: cielo scuro, gocce in diagonale con il vento, schizzi a terra e sul riquadro di accesso;
   - neve: fiocchi che cadono (senza pupazzo: quello resta delle feste);
   - grandine: chicchi che rimbalzano a terra e sul riquadro;
   - temporale: pioggia forte e lampi ogni tanto;
   - nebbia: strati di nebbia che si muovono; il mouse (o il dito) la dirada dove passa e piano si richiude; sopra il
     riquadro di accesso è sempre leggera, il login si legge sempre.
5. **L'assistente**: un furgoncino delle consegne, carino, in basso. Arriva guidando, parcheggia, e si veste col meteo:
   occhiali da sole, tergicristalli con la pioggia, fendinebbia accesi con la nebbia, neve sul tetto, fari di notte,
   ombrellino con la grandine. Toccandolo dice una frase (promemoria sul lavoro o sul meteo; niente dati: la pagina è
   pubblica). Decorativo: nascosto ai lettori di schermo.
6. **Prova**: `/login?meteo=sole|nuvole|pioggia|neve|grandine|nebbia|temporale|notte` mostra quel meteo in qualunque
   giorno (anche durante le feste), senza chiedere la posizione.
7. **Prestazioni**: un canvas sopra la pagina che non blocca i clic, massimo 30 fotogrammi al secondo, pausa quando la
   scheda non è in vista o dopo un minuto senza movimenti; con «riduci animazioni» poche particelle e lente.

## Aggiunte del titolare (10/12/2026, stessa conversazione)

### Il cielo vero, tutto l'anno (anche ora, con la neve e il pupazzo)
- Periodo del giorno dall'altezza del sole a Bologna (calcolo sul posto, formule di SunCalc/Meeus, nessuna rete):
  **notte** sotto −6°, **alba** e **tramonto** tra −6° e +6° (mattina o sera), **giorno** sopra. Lo sfondo cambia:
  azzurro di giorno, rosa-arancio all'alba, arancio-viola al tramonto, blu notte con le stelle.
- **Sole** nella sua posizione vera (est a sinistra, ovest a destra), dorato vicino all'orizzonte. **Luna** nella sua
  posizione e nella sua **fase vera** (crescente, piena, calante…), visibile soprattutto dopo il tramonto.
- **Eclissi** visibili dall'Italia (elenco NASA, orari arrotondati da ricontrollare): di sole la luna passa davanti al sole
  e il cielo si scurisce; di luna la luna diventa rossa. Il furgoncino lo dice.
- Con le nuvole sole, luna e stelle si vedono meno.

### La neve vera durante le feste
Nel periodo della neve il sito legge il meteo della sede (nessuna posizione: si chiede solo dopo le feste). Se a Bologna
nevica davvero, il pupazzo dice «Toh, nevica anche fuori dallo schermo! 👉 Guarda dalla finestra».

### Le altre feste dell'anno
- **Carnevale** (dal giovedì al martedì grasso): coriandoli e stelle filanti; il furgoncino si traveste con la **maschera
  della regione**: Balanzone (sede, Bologna) o, se la persona ha già dato la posizione per il meteo, quella del posto più
  vicino (Arlecchino, Meneghino, Gianduja, Pantalone, Capitan Spaventa, Stenterello, Burlamacco, Rugantino, Pulcinella,
  Farinella, Giangurgolo, Peppe Nappa, Mamuthones). Nessuna richiesta nuova e nessun servizio esterno: la regione si
  ricava dalla maschera più vicina.
- **Pasqua** (dal venerdì santo a Pasquetta): petali, orecchie da coniglio e uova nel furgoncino.
- **Ferragosto** (14–16 agosto): ombrellone e salvagente.

### Leggerezza
La pagina di accesso resta leggerissima: si caricano subito solo i calcoli piccoli (cielo, calendario); i motori delle
animazioni, il furgoncino e il mini gioco si scaricano solo quando servono, e niente gira quando la scheda non è in vista.

### Link di prova
`?meteo=sole|nuvole|pioggia|neve|grandine|temporale|nebbia|notte` · `?cielo=alba|giorno|tramonto|notte` · `?ora=06:50` ·
`?luna=nuova|crescente|primo|piena|ultimo|calante` · `?eclissi=sole|luna` · `?festa=carnevale|pasqua|ferragosto` ·
`?maschera=pulcinella` (o un'altra) · `?neve=dicembre&fuori=neve` (pupazzo con la neve vera). Si combinano con `&`.
