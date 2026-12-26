/**
 * Le fermate del «giro sicuro». Numeri e frasi vengono dalla mail e dalla presentazione della funzione QHSE del 17/12/2026
 * (dati al 10/12/2026, di tutta l'azienda) e dalle sei Golden Rule. Regole sui dati: nessun nome di persona, gli altri
 * clienti non si nominano, le malattie professionali solo come totale (docs/corsi/PROMPT_corso_sicurezza_hse.md).
 * I sette siti Amazon delle slide sono le nostre station: qui hanno la sigla della station.
 */
import type { Fermata } from "@/domain/corsi/percorso";

export const FERMATE: Fermata[] = [
  {
    slug: "numeri", titolo: "Perché siamo qui", breve: "I numeri dell'anno", minuti: 2,
    apertura: "Quattro numeri, prima di tutto. Sono di tutta l'azienda, al 10 dicembre 2026, confrontati con lo stesso periodo degli anni prima.",
    indovina: { tipo: "numero", domanda: "Nel 2025, a questo punto dell'anno, gli infortuni riconosciuti erano 111. Quanti sono nel 2026?", min: 80, max: 220, passo: 1, unita: "infortuni", vero: 168, rivela: "168: il 51% in più. E i giorni persi sono raddoppiati, da 1.424 a 2.875." },
    guarda: [
      { tipo: "numeri", numeri: [
        { valore: "168", etichetta: "infortuni riconosciuti", nota: "+51% sul 2025 (111)", tono: "male" },
        { valore: "2.875", etichetta: "giorni persi", nota: "il doppio del 2025 (1.424)", tono: "male" },
        { valore: "17,1", etichetta: "giorni per infortunio", nota: "12,8 nel 2025 · 7,4 nel 2024", tono: "male" },
        { valore: "16", etichetta: "casi oltre i 40 giorni", nota: "6 nel 2025 · nessuno nel 2024", tono: "male" },
      ] },
      { tipo: "barre", titolo: "Giorni persi per infortunio, stesso periodo", unita: "giorni", barre: [{ nome: "2024", valore: 966 }, { nome: "2025", valore: 1424 }, { nome: "2026", valore: 2875, evidenzia: true }] },
      { tipo: "sito", dato: "infortuni" },
    ],
    testo: `Gli infortuni sono cresciuti della metà, ma i giorni persi sono **raddoppiati**: vuol dire che ogni infortunio, in media, è molto più serio di prima.

Anche tenendo conto che siamo di più (a parità di ore lavorate) la frequenza sale del **23,6%** e la gravità del **67,3%**. Il peggioramento più forte è la gravità.

Su 188 eventi segnalati nell'anno, 168 sono stati riconosciuti come infortunio.`,
    portaVia: "Non ci facciamo male solo più spesso: ci facciamo male molto più gravemente.",
  },
  {
    slug: "cadute", titolo: "Le cadute fanno il danno", breve: "Cadute, inciampi, scivolate", minuti: 3,
    apertura: "C'è un tipo di infortunio che pesa più di tutti gli altri messi insieme.",
    indovina: { tipo: "numero", domanda: "Su 100 giorni persi per infortunio, quanti vengono da una caduta, un inciampo o una scivolata?", min: 0, max: 100, passo: 1, unita: "giorni su 100", vero: 56, rivela: "56. Eppure le cadute sono solo 36 infortuni su 100: quando si cade, ci si fa male sul serio." },
    guarda: [
      { tipo: "quote", titolo: "Cadute, inciampi e scivolate sul totale dell'anno", quote: [{ nome: "degli infortuni", pct: 36, nota: "61 su 168" }, { nome: "dei giorni persi", pct: 56, nota: "1.600 su 2.875" }] },
      { tipo: "barre", titolo: "I cinque infortuni più gravi del 2026", unita: "giorni persi", barre: [
        { nome: "Inciampo sulle scale", valore: 326, evidenzia: true }, { nome: "Scivolata in trasferta, in albergo", valore: 179, evidenzia: true },
        { nome: "Caduta da una scaletta", valore: 131, evidenzia: true }, { nome: "Schiacciamento", valore: 105 }, { nome: "Schiacciamento", valore: 87 },
      ], nota: "Tre su cinque sono cadute. Nessuna da grande altezza: scale, un pavimento bagnato, una scaletta." },
    ],
    testo: `Non servono lavori pericolosi per farsi male davvero: bastano **un gradino, un pavimento bagnato, uno scalino del furgone**.

HSE ha chiesto per i prossimi 30 giorni un controllo di **piazzali, pavimentazioni, scale, roll container e scalini dei furgoni**. L'obiettivo dichiarato è uno solo: meno cadute.

Tre abitudini classiche, che valgono sempre:

- sul furgone si sale e si scende **guardando lo scalino**, con una mano che tiene;
- sulle scale **una mano resta libera** per il corrimano;
- se non vedi dove metti i piedi, **porti troppo**.`,
    tocca: { tipo: "scena", scena: "piazzale", consegna: "Sera d'inverno in piazzale. Tocca i cinque punti dove qualcuno sta per cadere.", pericoli: [
      { id: "ghiaccio", x: 45, y: 86, r: 8, titolo: "La lastra di ghiaccio", perche: "Sul ghiaccio non si corre e non si taglia la strada: si gira intorno, e si segnala perché venga tolto." },
      { id: "scalino", x: 71, y: 73, r: 7, titolo: "Lo scalino del furgone, bagnato", perche: "Si scende guardando lo scalino, con una mano che tiene. Mai saltare giù, mai scendere con le mani piene." },
      { id: "pila", x: 29, y: 44, r: 8, titolo: "La pila di pacchi davanti agli occhi", perche: "Se non vedi dove metti i piedi, porti troppo. Due viaggi, o il carrello." },
      { id: "reggetta", x: 12.5, y: 89, r: 7, titolo: "La reggetta per terra", perche: "Reggette, film e cartoni lasciati a terra sono inciampi pronti: chi li vede li toglie." },
      { id: "buio", x: 90, y: 17, r: 8, titolo: "Il lampione spento", perche: "Una zona buia nasconde buche e ghiaccio. È un quasi infortunio: si segnala oggi, non dopo che qualcuno è caduto." },
    ] },
    portaVia: "Guarda dove metti i piedi: una mano libera sulle scale, gli occhi sullo scalino del furgone.",
    gls: {
      testo: `Non servono lavori pericolosi per farsi male davvero: bastano **un gradino, un pavimento bagnato, uno scalino del furgone**.

HSE ha chiesto per i prossimi 30 giorni un controllo di **piazzali, pavimentazioni, scale e scalini dei furgoni**. L'obiettivo dichiarato è uno solo: meno cadute.

Tre abitudini classiche, che valgono sempre:

- sul furgone e sulla ribalta si sale e si scende **guardando dove si mette il piede**, con una mano che tiene;
- sulle scale **una mano resta libera** per il corrimano;
- se non vedi dove metti i piedi, **porti troppo**.`,
    },
  },
  {
    slug: "peak", titolo: "Il peak e i nuovi", breve: "Chi è arrivato da poco", minuti: 3,
    apertura: "Novembre è stato il mese con più infortuni dell'anno. Non per caso.",
    indovina: { tipo: "numero", domanda: "Quanti nuovi lavoratori sono entrati nel 2026 nelle nostre sette delivery station Amazon?", min: 100, max: 800, passo: 1, unita: "persone", vero: 487, rivela: "487, su 1.308 nuovi in tutta l'azienda. Metà dei nuovi dell'anno (659) è entrata tra settembre e novembre." },
    guarda: [
      { tipo: "barre", titolo: "Nuovi lavoratori del 2026, mese per mese (tutta l'azienda)", unita: "persone", barre: [
        { nome: "Gen", valore: 63 }, { nome: "Feb", valore: 75 }, { nome: "Mar", valore: 39 }, { nome: "Apr", valore: 35 }, { nome: "Mag", valore: 84 }, { nome: "Giu", valore: 64 },
        { nome: "Lug", valore: 134 }, { nome: "Ago", valore: 115 }, { nome: "Set", valore: 207, evidenzia: true }, { nome: "Ott", valore: 219, evidenzia: true }, { nome: "Nov", valore: 233, evidenzia: true }, { nome: "Dic", valore: 39, nota: "fino al 15" },
      ], nota: "I mesi, letti dal grafico di HSE, sommano 1.307: uno in meno del totale scritto (1.308)." },
      { tipo: "barre", titolo: "Nuovi lavoratori del 2026 nelle nostre station (dato HSE)", unita: "persone", barre: [
        { nome: "DVN1", valore: 92 }, { nome: "DLO2", valore: 81 }, { nome: "DER2", valore: 80 }, { nome: "DLO5", valore: 60 }, { nome: "DLZ2", valore: 60 }, { nome: "DLO4", valore: 58 }, { nome: "DER1", valore: 56 },
      ], nota: "Totale 487: più di un nuovo lavoratore su tre di tutta l'azienda." },
      { tipo: "numeri", titolo: "Dal 1° novembre al 10 dicembre", numeri: [
        { valore: "30", etichetta: "infortuni", nota: "19 nel 2025 · 14 nel 2024", tono: "male" },
        { valore: "16", etichetta: "nel peak di Amazon", nota: "su 30", tono: "male" },
        { valore: "6,7", etichetta: "giorni per infortunio", nota: "15,6 nel 2025", tono: "bene" },
        { valore: "0", etichetta: "casi oltre i 40 giorni", nota: "2 nel 2025", tono: "bene" },
      ] },
      { tipo: "sito", dato: "nuovi" },
    ],
    testo: `Nell'anno **metà degli infortuni è in Amazon** (85 su 168). Sono meno gravi che altrove (11,8 giorni contro 23,1), ma sono tanti: è la frequenza che va tenuta sotto controllo.

Il momento peggiore: **dal 14 al 18 novembre, 11 infortuni in 5 giorni, 9 in Amazon**. Tante persone nuove, tanto lavoro, tutto insieme.

La notizia buona è che nell'ultimo mese e mezzo gli infortuni sono stati molti ma leggeri, e nessuno grave.

Cosa chiede HSE per i prossimi 30 giorni: **briefing e affiancamento per chi è appena arrivato**.`,
    tocca: { tipo: "storia", situazione: "È una mattina di peak. Arriva un autista al suo primo giorno, il giro è pieno e siete già in ritardo.", scelte: [
      { testo: "Gli do il furgone e il giro: imparerà facendo.", esito: "Non sa che lo scalino bagnato scivola, né come si muove un roll container, né a chi segnalare. Tutto quello che tu hai imparato in mesi, lui lo scopre oggi, di fretta.", sicura: false },
      { testo: "Dieci minuti con lui: scalino, roll container, piazzale, a chi segnalare.", esito: "Dieci minuti oggi contro giorni di infortunio domani. È il briefing che chiede HSE.", sicura: true },
      { testo: "Lo metto in affiancamento a un collega esperto per i primi giri.", esito: "È l'altra metà di quello che chiede HSE: chi è nuovo impara guardando uno che lo sa fare.", sicura: true },
    ], morale: "Chi è arrivato da poco non sa ancora dove si scivola. Briefing il primo giorno e affiancamento nei primi giri: tutte e due le cose." },
    portaVia: "Chi è arrivato da poco non sa ancora dove si scivola: diglielo tu, il primo giorno.",
    gls: {
      indovina: { tipo: "numero", domanda: "Quanti nuovi lavoratori sono entrati in tutta l'azienda nel 2026?", min: 300, max: 2500, passo: 4, unita: "persone", vero: 1308, rivela: "1.308, e metà (659) tra settembre e novembre: nei mesi di più lavoro ci sono più persone che non conoscono ancora il posto." },
      guarda: [
        { tipo: "barre", titolo: "Nuovi lavoratori del 2026, mese per mese (tutta l'azienda)", unita: "persone", barre: [
          { nome: "Gen", valore: 63 }, { nome: "Feb", valore: 75 }, { nome: "Mar", valore: 39 }, { nome: "Apr", valore: 35 }, { nome: "Mag", valore: 84 }, { nome: "Giu", valore: 64 },
          { nome: "Lug", valore: 134 }, { nome: "Ago", valore: 115 }, { nome: "Set", valore: 207, evidenzia: true }, { nome: "Ott", valore: 219, evidenzia: true }, { nome: "Nov", valore: 233, evidenzia: true }, { nome: "Dic", valore: 39, nota: "fino al 15" },
        ], nota: "I mesi, letti dal grafico di HSE, sommano 1.307: uno in meno del totale scritto (1.308)." },
        { tipo: "numeri", titolo: "Dal 1° novembre al 10 dicembre, tutta l'azienda", numeri: [
          { valore: "30", etichetta: "infortuni", nota: "19 nel 2025 · 14 nel 2024", tono: "male" },
          { valore: "6,7", etichetta: "giorni per infortunio", nota: "15,6 nel 2025", tono: "bene" },
          { valore: "0", etichetta: "casi oltre i 40 giorni", nota: "2 nel 2025", tono: "bene" },
        ] },
        { tipo: "sito", dato: "nuovi" },
      ],
      testo: `Novembre è stato il mese con più infortuni dell'anno (26 segnalati). Tante persone nuove, tanto lavoro, tutto insieme.

La notizia buona è che nell'ultimo mese e mezzo gli infortuni sono stati molti ma leggeri, e nessuno grave.

Le slide di HSE non danno i nuovi arrivati di GLS sito per sito: sotto, per chi può vederli, ci sono quelli del nostro organico.

Cosa chiede HSE per i prossimi 30 giorni: **briefing e affiancamento per chi è appena arrivato**.`,
      tocca: { tipo: "storia", situazione: "È una mattina di dicembre. Arriva un autista al suo primo giorno, il giro è pieno e siete già in ritardo.", scelte: [
        { testo: "Gli do il furgone e il giro: imparerà facendo.", esito: "Non sa dove si scivola in magazzino, né come si prende un collo pesante, né a chi segnalare. Lo scopre oggi, di fretta.", sicura: false },
        { testo: "Dieci minuti con lui: ribalta, colli pesanti, piazzale, a chi segnalare.", esito: "Dieci minuti oggi contro giorni di infortunio domani. È il briefing che chiede HSE.", sicura: true },
        { testo: "Lo metto in affiancamento a un collega esperto per i primi giri.", esito: "È l'altra metà di quello che chiede HSE: chi è nuovo impara guardando uno che lo sa fare.", sicura: true },
      ], morale: "Chi è arrivato da poco non sa ancora dove si scivola. Briefing il primo giorno e affiancamento nei primi giri: tutte e due le cose." },
    },
  },
  {
    slug: "mani", titolo: "Mani e piedi", breve: "Guanti, scarpe, roll container", minuti: 3,
    apertura: "«Ma aveva i guanti e le scarpe?» Quasi sempre sì. E si è fatto male lo stesso.",
    indovina: { tipo: "numero", domanda: "Su 23 infortuni successi sul lavoro tra ottobre e novembre, in quanti la persona indossava i dispositivi di protezione?", min: 0, max: 23, passo: 1, unita: "casi su 23", vero: 22, rivela: "22 su 23. Le protezioni c'erano: non sono bastate. La leva, dice HSE, sono l'ambiente e i comportamenti." },
    guarda: [
      { tipo: "barre", titolo: "Infortuni di ottobre e novembre (fino al 23), per tipo", unita: "infortuni", barre: [
        { nome: "Cadute e inciampi", valore: 10, evidenzia: true }, { nome: "Altre", valore: 9 }, { nome: "Stradale", valore: 4 }, { nome: "Schiacciamento", valore: 3 }, { nome: "Sforzo", valore: 2 },
      ], nota: "28 in tutto: 18 nelle delivery station Amazon. Quattro alla mano." },
    ],
    testo: `Guanti e scarpe sono **l'ultima difesa**: attutiscono il colpo, non lo evitano. Prima viene dove metti le mani e i piedi.

Due dei cinque infortuni più gravi dell'anno sono **schiacciamenti**: 105 e 87 giorni.

HSE ha chiesto un controllo su **guanti, scarpe e roll container**. Con il roll container valgono le regole di sempre:

- si **spinge**, non si tira camminando all'indietro;
- le mani stanno **sui montanti, mai tra il roll e qualcosa di fermo**;
- fermo vuol dire **frenato**, soprattutto in pendenza;
- non si carica più in alto degli occhi.`,
    tocca: { tipo: "scena", scena: "roll", consegna: "Scarico di un roll container. Tocca le cinque cose che non vanno.", pericoli: [
      { id: "mano", x: 63, y: 50, r: 7, titolo: "La mano tra il roll e il furgone", perche: "È così che succedono gli schiacciamenti: le mani stanno sui montanti, mai tra il roll e qualcosa di fermo." },
      { id: "indietro", x: 16, y: 60, r: 6, titolo: "Tira camminando all'indietro", perche: "All'indietro non vedi dove metti i piedi e il roll ti arriva addosso. Si spinge, guardando avanti." },
      { id: "guanti", x: 24, y: 76, r: 5, titolo: "I guanti sono in tasca", perche: "I guanti in tasca non proteggono nessuno. Si mettono prima di toccare il roll." },
      { id: "freno", x: 50, y: 88, r: 8, titolo: "Ruote senza freno, in pendenza", perche: "Un roll fermo in pendenza senza freno parte da solo. Fermo vuol dire frenato." },
      { id: "alto", x: 47, y: 20, r: 8, titolo: "Carico più alto degli occhi", perche: "Se non vedi oltre il roll non vedi chi hai davanti, e quello che sta in cima cade." },
    ] },
    portaVia: "Le protezioni sono l'ultima difesa, non la prima: prima viene dove metti mani e piedi.",
    gls: {
      testo: `Guanti e scarpe sono **l'ultima difesa**: attutiscono il colpo, non lo evitano. Prima viene dove metti le mani e i piedi.

Due dei cinque infortuni più gravi dell'anno sono **schiacciamenti**: 105 e 87 giorni.

HSE ha chiesto un controllo su **guanti, scarpe e roll container**. Con gabbie, roll e transpallet valgono le regole di sempre:

- si **spinge**, non si tira camminando all'indietro;
- le mani stanno **sui montanti, mai tra il carico e qualcosa di fermo**;
- fermo vuol dire **frenato**, soprattutto in pendenza;
- non si carica più in alto degli occhi.`,
    },
  },
  {
    slug: "schiena", titolo: "La schiena e le mani", breve: "Sollevare e ripetere", minuti: 2,
    apertura: "Non tutti i danni arrivano con un colpo. Alcuni arrivano un pacco alla volta.",
    indovina: { tipo: "numero", domanda: "Quante richieste di malattia professionale sono aperte oggi in azienda?", min: 0, max: 20, passo: 1, unita: "richieste", vero: 9, rivela: "9, una arrivata a dicembre. Tutte per due sole cause: sollevare pesi e ripetere lo stesso movimento." },
    guarda: [
      { tipo: "barre", titolo: "Richieste di malattia professionale aperte, per causa", unita: "richieste", barre: [{ nome: "Sollevare e spostare carichi", valore: 6, evidenzia: true }, { nome: "Movimenti ripetuti", valore: 3 }], nota: "Riguardano la schiena e le mani. Nessun altro dettaglio: sono dati di persone." },
    ],
    testo: `Una malattia professionale non è un incidente: è il conto di **migliaia di sollevamenti fatti male**. Per questo non si vede arrivare.

Come si solleva, da sempre:

- **vicino**: prima avvicina il pacco, poi alzalo;
- **gambe piegate, schiena dritta**: la forza la fanno le gambe;
- **mai girare il busto** con il peso in mano: si girano i piedi;
- se è pesante o ingombrante, **in due o con il carrello**.`,
    tocca: { tipo: "storia", situazione: "In fondo al furgone c'è un collo da 20 chili. Sei da solo e hai fretta.", scelte: [
      { testo: "Mi allungo, piego la schiena e lo tiro verso di me.", esito: "Schiena piegata e braccia tese: è la posizione in cui il peso fa più danno. Una volta non succede niente. Alla millesima sì.", sicura: false },
      { testo: "Lo avvicino facendolo scorrere, piego le gambe e lo alzo tenendolo contro il corpo.", esito: "Vicino, gambe piegate, schiena dritta. Ci vogliono tre secondi in più.", sicura: true },
      { testo: "Lo alzo e mi giro di scatto per appoggiarlo sul carrello.", esito: "Girare il busto con il peso in mano è il movimento che rovina i dischi della schiena. Si girano i piedi, non la vita.", sicura: false },
    ], morale: "Vicino al corpo, gambe piegate, niente torsioni. Se pesa troppo: in due, o con il carrello." },
    portaVia: "Gambe piegate, pacco vicino al corpo, mai girare il busto: la schiena non si cambia.",
  },
  {
    slug: "strada", titolo: "In strada", breve: "Inverno, bici e monopattini", minuti: 3, carte: ["bici"],
    apertura: "Ci si fa male anche prima di timbrare: andando al lavoro, tornando a casa, guidando.",
    indovina: { tipo: "numero", domanda: "Su 100 infortuni segnalati nel 2026, quanti sono successi per strada (nel tragitto casa–lavoro o guidando per lavoro)?", min: 0, max: 100, passo: 1, unita: "su 100", vero: 31, rivela: "31: 26 nel tragitto tra casa e lavoro e 5 guidando per lavoro. Quasi uno su tre." },
    guarda: [
      { tipo: "barre", titolo: "Dove sono successi gli infortuni segnalati nel 2026", unita: "infortuni", barre: [{ nome: "Sul luogo di lavoro", valore: 130 }, { nome: "Nel tragitto casa–lavoro", valore: 49, evidenzia: true }, { nome: "Guidando per lavoro", valore: 9, evidenzia: true }], nota: "188 segnalati in tutto." },
      { tipo: "numeri", titolo: "Dal 1° novembre al 10 dicembre", numeri: [{ valore: "8", etichetta: "incidenti stradali", tono: "male" }, { valore: "6", etichetta: "nel tragitto casa–lavoro", tono: "male" }, { valore: "20", etichetta: "giorni: una caduta in monopattino, andando al lavoro", tono: "male" }] },
    ],
    testo: `Per l'inverno HSE prepara una **campagna sulla guida invernale e sulla mobilità leggera** (bici e monopattini).

Intanto c'è una Golden Rule nuova per chi viene al lavoro in bici o in monopattino. Le cose da ricordare:

- **casco**: obbligatorio sul monopattino, raccomandato in bici;
- sul monopattino **una persona sola**, niente passeggeri né oggetti;
- **niente telefono** e niente cuffie che isolano dal traffico;
- sul marciapiede **si scende** e si porta a mano;
- bici elettriche e monopattini **non si ricaricano nel sito**;
- si parcheggia **senza chiudere passaggi e uscite di emergenza**.`,
    tocca: { tipo: "scena", scena: "incrocio", consegna: "Le sei di sera, davanti alla station. Tocca le cinque cose che la Golden Rule vieta.", pericoli: [
      { id: "due", x: 42, y: 78, r: 6, titolo: "In due sul monopattino", perche: "Sul monopattino viaggia una sola persona: niente passeggeri, oggetti o animali." },
      { id: "casco", x: 42, y: 56, r: 6, titolo: "Senza casco", perche: "Il casco è obbligatorio sul monopattino e raccomandato in bici." },
      { id: "telefono", x: 78, y: 43, r: 7, titolo: "Telefono in mano e cuffie", perche: "Niente smartphone alla guida e niente cuffie che isolano dai rumori del traffico." },
      { id: "uscita", x: 12, y: 69, r: 7, titolo: "Parcheggiato davanti all'uscita di emergenza", perche: "Si parcheggia negli spazi consentiti, senza ostruire passaggi e vie di esodo." },
      { id: "ricarica", x: 26, y: 76, r: 6, titolo: "In carica alla presa del sito", perche: "Bici elettriche e monopattini non si ricaricano nel sito aziendale. Una batteria danneggiata o che scalda si segnala." },
    ] },
    portaVia: "La sicurezza non è una destinazione: è il modo in cui ci arrivi.",
  },
  {
    slug: "freddo", titolo: "Il freddo", breve: "Microclima invernale", minuti: 2, carte: ["freddo"],
    apertura: "Il freddo non fa rumore. Rallenta le mani, poi la testa.",
    indovina: { tipo: "bivio", domanda: "Nel piazzale tira vento. Cappuccio tirato su mentre cammini tra i mezzi: sì o no?", a: "Sì, almeno sto caldo", b: "No, meglio un berretto che lascia libere le orecchie", giusta: "b", rivela: "No. La Golden Rule lo dice chiaro: niente cappelli o cappucci che limitano la vista di lato o l'udito. Devi vedere e sentire i mezzi che si muovono." },
    guarda: [
      { tipo: "passi", titolo: "Le cinque regole del freddo", passi: [
        { titolo: "Proteggiti", testo: "A strati, e asciutto. Aprili quando fai fatica, richiudili prima di tornare al freddo. Le protezioni obbligatorie non si tolgono." },
        { titolo: "Organizza", testo: "Pause in un posto riparato e riscaldato. Occhio al vento e al raffreddamento dopo lo sforzo." },
        { titolo: "Riconosci i segnali", testo: "Brividi, mani intorpidite, fatica a concentrarsi: fermati e dillo subito." },
        { titolo: "Muoviti sicuro", testo: "Scarpe antiscivolo, alta visibilità, vista e udito liberi. Sul ghiaccio non si corre." },
        { titolo: "Stai bene", testo: "Bevi anche senza sete, meglio caldo. Rispetta le pause." },
      ] },
    ],
    testo: `Il segnale che non si discute: **confusione o forte sonnolenza**. Non è stanchezza: si chiamano i soccorsi.

Per chi consegna il freddo vuol dire anche **mani meno pronte** sullo scalino e sul volante, e vestiti bagnati addosso per ore. Un cambio asciutto in furgone vale più di una giacca pesante.`,
    tocca: { tipo: "storia", situazione: "Un collega ha i brividi da un'ora, le mani che non stringono bene e risponde a fatica.", scelte: [
      { testo: "«Tieni duro, tra un'ora abbiamo finito.»", esito: "Brividi, intorpidimento e poca concentrazione sono i tre segnali della Golden Rule. Andare avanti li peggiora.", sicura: false },
      { testo: "Lo faccio fermare, lo porto al caldo, qualcosa di caldo da bere, e lo dico al responsabile.", esito: "Fermarsi, ripararsi, segnalare. Se poi è confuso o si addormenta: soccorsi.", sicura: true },
      { testo: "Gli dico di mettersi a correre un po' per scaldarsi.", esito: "Sudare e poi fermarsi al freddo raffredda ancora di più. E sul ghiaccio non si corre.", sicura: false },
    ], morale: "Brividi, mani intorpidite, testa lenta: ci si ferma e si segnala. Confusione o forte sonnolenza: si chiamano i soccorsi." },
    portaVia: "Confusione o forte sonnolenza non sono stanchezza: attiva i soccorsi.",
  },
  {
    slug: "trasferta", titolo: "In trasferta", breve: "Fuori sede", minuti: 2, carte: ["trasferta"],
    apertura: "In trasferta il lavoro è lo stesso. Tutto il resto no.",
    indovina: { tipo: "bivio", domanda: "Il secondo infortunio più grave dell'anno (179 giorni) è successo in trasferta. Dove?", a: "Alla guida, in autostrada", b: "In albergo", giusta: "b", rivela: "In albergo: una scivolata. Per questo la Golden Rule parla di docce, pavimenti bagnati e scale, non solo di strada." },
    guarda: [
      { tipo: "passi", titolo: "Prima, durante, sul posto", passi: [
        { titolo: "Prima di partire", testo: "Itinerario, alloggio, contatti, cosa vai a fare. Documenti, protezioni e autorizzazioni con te. Non si parte se non si sta bene." },
        { titolo: "Guida", testo: "Pause pianificate, mezzo in ordine. Non si guida stanchi, sotto stress o con il telefono." },
        { titolo: "Alloggio", testo: "Tre stelle in su, in zona sicura. Guarda pavimenti, bagno, luci e uscite di emergenza. Attenzione a docce e zone bagnate." },
        { titolo: "Dal cliente", testo: "Regole del sito, formazione d'ingresso, protezioni richieste. Trova subito vie di fuga e punto di raccolta." },
        { titolo: "Se succede qualcosa", testo: "Mettiti al sicuro e avvisa subito il tuo responsabile: anomalie, quasi infortuni, infortuni. Senza ritardi." },
      ] },
    ],
    testo: `La trasferta **non finisce quando stacchi**: la Golden Rule chiede attenzione anche fuori dall'orario, in albergo e negli spazi comuni.

Chi va a dare una mano in un'altra station trova un piazzale che non conosce, un magazzino con altre regole, una strada nuova: il primo giorno si chiede dove sono **le vie di fuga, il punto di raccolta e a chi si segnala**.`,
    tocca: { tipo: "storia", situazione: "Trasferta di una settimana. Hai dormito quattro ore e alle 5 devi partire per tre ore di guida.", scelte: [
      { testo: "Parto lo stesso, un caffè e passa.", esito: "«Non guidare stanco» è scritto nella Golden Rule. Il caffè non sostituisce il sonno.", sicura: false },
      { testo: "Avviso il responsabile: parto più tardi o guida un collega riposato, con le pause pianificate.", esito: "Si segnala prima, non dopo. Organizzare il viaggio fa parte del lavoro.", sicura: true },
      { testo: "Parto e, per restare sveglio, mi faccio tenere compagnia al telefono.", esito: "Stanco e al telefono: due divieti della stessa regola insieme.", sicura: false },
    ], morale: "In trasferta si guida riposati e con le pause. Se non si è in condizione, si dice prima di partire." },
    portaVia: "La sicurezza ti accompagna ovunque: anche in trasferta, anche in albergo.",
  },
  {
    slug: "evacuazione", titolo: "Fuori tutti", breve: "L'evacuazione", minuti: 3, carte: ["evacuazione"],
    apertura: "L'infortunio più grave dell'anno, 326 giorni, è un inciampo sulle scale. Ricordalo quando suona l'allarme.",
    indovina: { tipo: "bivio", domanda: "Suona l'allarme. È una prova, lo sanno tutti. Lo zaino con il telefono è a dieci metri.", a: "Lo prendo, tanto è una prova", b: "Lo lascio ed esco", giusta: "b", rivela: "Lo lasci. «Anche durante la prova, evacua in sicurezza»: la prova serve a farlo giusto senza pensarci, il giorno che non è una prova." },
    guarda: [
      { tipo: "passi", titolo: "Le dieci regole in tre momenti", passi: [
        { titolo: "Preparati all'esodo", testo: "Mantieni la calma. Non correre mai. Usa sempre il corrimano. Guarda gradini, pianerottoli e porte. Non spingere e non sorpassare." },
        { titolo: "Durante l'evacuazione", testo: "Lascia gli oggetti personali. Niente telefono. Segui la segnaletica fino al punto di raccolta." },
        { titolo: "Proteggi te e gli altri", testo: "Segui gli addetti all'emergenza. Al punto di raccolta resta con il tuo gruppo: serve per l'appello. Non rientrare finché non te lo dicono." },
      ] },
    ],
    testo: `In un'evacuazione vera il pericolo più probabile non è il fuoco: è **la scala piena di gente che ha fretta**.

Al punto di raccolta si resta con il proprio gruppo per una ragione pratica: **l'appello**. Chi manca all'appello è qualcuno che i soccorsi rientrano a cercare.`,
    tocca: { tipo: "scena", scena: "scale", consegna: "Allarme, tutti verso l'uscita. Tocca i cinque che stanno sbagliando.", pericoli: [
      { id: "corre", x: 17, y: 20, r: 7, titolo: "Corre", perche: "Non correre mai: passo regolare e controllato. Sulle scale chi corre cade e fa cadere." },
      { id: "telefono", x: 41, y: 30, r: 7, titolo: "Sta filmando con il telefono", perche: "Niente telefono durante l'esodo: non ci si ferma per foto o messaggi, si guarda dove si cammina." },
      { id: "torna", x: 59, y: 53, r: 7, titolo: "Torna su a prendere lo zaino", perche: "Gli oggetti personali si lasciano. Non si torna indietro, mai contro il flusso." },
      { id: "spinge", x: 79, y: 69, r: 7, titolo: "Spinge per passare avanti", perche: "Non spingere e non sorpassare: si tiene la fila, con spazio tra le persone e una mano sul corrimano." },
      { id: "porta", x: 91, y: 33, r: 7, titolo: "Scatoloni davanti alla porta", perche: "L'area di apertura delle porte e le vie di esodo restano libere, sempre, non solo il giorno dell'allarme." },
    ] },
    portaVia: "La sicurezza non è arrivare per primi, ma arrivare tutti.",
  },
  {
    slug: "pacco", titolo: "Il pacco che perde", breve: "Prodotti chimici e sversamenti", minuti: 3, carte: ["chimico", "seveso"],
    apertura: "Non lavoriamo in una fabbrica chimica. Ma dentro i pacchi, e nell'armadietto delle pulizie, la chimica c'è.",
    indovina: { tipo: "bivio", domanda: "Un collo è bagnato, perde un liquido e l'odore punge. Cosa fai?", a: "Lo asciugo con uno straccio e lo carico: va consegnato", b: "Non lo tocco, allontano gli altri e avviso", giusta: "b", rivela: "Non lo tocchi. «Non accettare colli danneggiati o che perdono.» A fine novembre, in un magazzino, un contatto con un acido è costato 8 giorni di infortunio a una mano." },
    guarda: [
      { tipo: "passi", titolo: "Se qualcosa si rovescia", passi: [
        { titolo: "Allarme", testo: "Avvisa, allontana le persone, cerca di capire che prodotto è (etichetta, scheda di sicurezza)." },
        { titolo: "Contieni", testo: "Solo se puoi farlo senza rischi: ferma la perdita e proteggi tombini e scarichi." },
        { titolo: "Assorbi", testo: "Con il kit assorbente. Tutto quello che raccogli è un rifiuto: in un contenitore con l'etichetta." },
        { titolo: "Mai", testo: "Mai lavare via con l'acqua. Mai negli scarichi. Se è tanto: fuori tutti e si attiva l'emergenza." },
      ] },
      { tipo: "numeri", titolo: "Due numeri da non confondere", numeri: [
        { valore: "15 min", etichetta: "di acqua su occhi o pelle", nota: "e si chiama il Primo Soccorso", tono: "neutro" },
        { valore: "0", etichetta: "acqua sul prodotto a terra", nota: "si assorbe, non si lava via", tono: "neutro" },
      ] },
    ],
    testo: `Due Golden Rule nuove: **rischio chimico** (l'uso di tutti i giorni) e **Seveso, ADR e sversamenti** (magazzini, trasporto, emergenze).

Per chi consegna e per chi sta in magazzino l'essenziale è questo:

- un prodotto **senza etichetta non si usa**; e non si travasa mai in una bottiglia d'acqua;
- **non si mescolano mai** due prodotti (candeggina con acidi o ammoniaca fa un gas tossico);
- bombolette e profumi **lontano da calore e fiamme**;
- un collo **danneggiato o che perde non si accetta** e non si carica;
- per ogni dubbio sulle merci pericolose c'è il **consulente ADR**.`,
    tocca: { tipo: "scena", scena: "prodotti", consegna: "L'angolo delle pulizie in magazzino. Tocca le cinque cose vietate dalle due Golden Rule.", pericoli: [
      { id: "bottiglia", x: 17, y: 27, r: 7, titolo: "Detergente in una bottiglia d'acqua", perche: "Mai travasare in bottiglie per alimenti o contenitori senza etichetta: qualcuno, prima o poi, la beve." },
      { id: "panino", x: 36, y: 51, r: 6, titolo: "Il panino tra i prodotti", perche: "Non si mangia, non si beve e non si fuma dove si usano prodotti chimici. Mani lavate prima delle pause." },
      { id: "miscela", x: 40, y: 69, r: 7, titolo: "Due prodotti nello stesso secchio", perche: "Non miscelare mai prodotti diversi: candeggina con acidi o ammoniaca libera un gas tossico." },
      { id: "bomboletta", x: 83, y: 42, r: 7, titolo: "Bombolette accanto alla stufetta", perche: "Aerosol e infiammabili stanno lontano da calore, sole e fiamme." },
      { id: "tombino", x: 67, y: 86, r: 7, titolo: "Il liquido va verso il tombino", perche: "Uno sversamento si contiene e si assorbe con il kit, proteggendo tombini e scarichi. Non si lava via con l'acqua." },
    ] },
    portaVia: "Conosci il prodotto, non miscelare mai. E quello che perde non si lava via: si contiene.",
  },
  {
    slug: "quasi", titolo: "Il quasi infortunio", breve: "Segnalare e chiudere", minuti: 2,
    apertura: "Sei scivolato e non ti sei fatto niente. È andata bene. A chi passa dopo di te?",
    indovina: { tipo: "numero", domanda: "Su 100 appalti dell'azienda, quanti a novembre hanno segnalato almeno un quasi infortunio?", min: 0, max: 100, passo: 1, unita: "su 100", vero: 27, rivela: "27. Gli altri 73 non hanno segnalato niente: non perché non succeda niente, ma perché nessuno lo scrive." },
    guarda: [
      { tipo: "numeri", numeri: [
        { valore: "1.018", etichetta: "quasi infortuni segnalati", nota: "da gennaio a novembre", tono: "bene" },
        { valore: "27%", etichetta: "degli appalti segnala", nota: "22 su 82 a novembre · obiettivo 40%", tono: "male" },
        { valore: "35", etichetta: "appalti muti", nota: "nessuna segnalazione da 3 mesi", tono: "male" },
        { valore: "7 giorni", etichetta: "per rispondere", nota: "ogni segnalazione ha un responsabile", tono: "neutro" },
      ] },
    ],
    testo: `Qui **Amazon è il modello**: insieme a un altro cliente fa il 61% di tutte le segnalazioni. HSE vuole portare lo stesso metodo ai 35 appalti che non segnalano.

La regola nuova è sulla seconda metà: una segnalazione **non serve se nessuno risponde**. Ogni quasi infortunio deve avere un responsabile e una risposta entro 7 giorni.

Segnalare non è fare la spia e non è ammettere una colpa: è **togliere il ghiaccio prima che ci cada qualcuno**.`,
    tocca: { tipo: "storia", situazione: "Scendendo dal furgone scivoli su una macchia d'olio nel piazzale. Ti riprendi, non ti sei fatto niente.", scelte: [
      { testo: "Niente di fatto, vado avanti: ho il giro da finire.", esito: "La macchia resta lì. Domattina ci passa un collega con le mani piene.", sicura: false },
      { testo: "Lo segnalo subito, con la foto e il punto esatto.", esito: "Trenta secondi. Adesso qualcuno ha il compito di toglierla entro una settimana, e tu puoi chiedere se è stato fatto.", sicura: true },
      { testo: "Lo dico a voce a un collega, se lo ricorda lui.", esito: "A voce non resta traccia e nessuno ne è responsabile. Le segnalazioni scritte sono quelle che vengono chiuse.", sicura: false },
    ], morale: "Un quasi infortunio è un infortunio gratis: ti dice dove ci si farà male, senza che nessuno si sia fatto male." },
    portaVia: "Un quasi infortunio è un infortunio gratis: segnalalo, e chiedi che venga chiuso.",
    gls: {
      testo: `HSE vuole portare il metodo dei clienti che segnalano di più ai 35 appalti che non segnalano.

La regola nuova è sulla seconda metà: una segnalazione **non serve se nessuno risponde**. Ogni quasi infortunio deve avere un responsabile e una risposta entro 7 giorni.

Segnalare non è fare la spia e non è ammettere una colpa: è **togliere il ghiaccio prima che ci cada qualcuno**.`,
    },
  },
  {
    slug: "controlli", titolo: "Il controllo del furgone", breve: "Checklist: chi controlla si fa meno male", minuti: 3,
    apertura: "Una checklist sembra carta. I numeri di quest'anno dicono un'altra cosa.",
    indovina: { tipo: "numero", domanda: "A gennaio compilava la checklist dei mezzi il 22% degli appalti. E a novembre?", min: 0, max: 50, passo: 1, unita: "% degli appalti", vero: 9, rivela: "Il 9%. I controlli su ogni mezzo sono scesi da 4,5 a 1,7 al mese: l'obiettivo è 20." },
    guarda: [
      { tipo: "barre", titolo: "Appalti che hanno fatto i controlli nel mese", unita: "% degli appalti", barre: [
        { nome: "Comportamenti · maggio", valore: 54 }, { nome: "Comportamenti · ottobre", valore: 33 }, { nome: "Comportamenti · novembre", valore: 49, evidenzia: true },
        { nome: "Luoghi di lavoro · maggio", valore: 55 }, { nome: "Luoghi di lavoro · ottobre", valore: 28 }, { nome: "Luoghi di lavoro · novembre", valore: 40, evidenzia: true },
        { nome: "Mezzi · gennaio", valore: 22 }, { nome: "Mezzi · novembre", valore: 9, evidenzia: true },
      ], nota: "L'obiettivo di HSE è tornare al 54–55% di maggio." },
      { tipo: "sito", dato: "dvic" },
    ],
    testo: `HSE ha messo in fila i mesi: **nei mesi che vengono dopo più controlli ci sono meno infortuni**. Il legame è medio-forte (r tra −0,6 e −0,7), ma è misurato su dieci mesi soli: lo dice HSE stessa, è un'indicazione e non una prova.

Le tre azioni decise:

1. **Tutti controllano, ogni mese**: comportamenti e luoghi di lavoro in ogni appalto.
2. **Ogni segnalazione si chiude** entro 7 giorni.
3. **Più controlli dove il rischio è alto**, e Amazon è tra questi: controlli dei mezzi a 20 compilazioni al mese.

Per noi il controllo del mezzo ha già un nome: è il **controllo giornaliero del furgone**, che Amazon misura ogni settimana.`,
    tocca: { tipo: "storia", situazione: "Sono le 7:40, sei in ritardo e l'app ti chiede il controllo giornaliero del furgone.", scelte: [
      { testo: "Spunto tutto senza scendere: il furgone è lo stesso di ieri.", esito: "Ieri sera però l'ha usato un altro. La gomma tagliata o lo scalino piegato li trovi tu, in curva o scendendo con un pacco.", sicura: false },
      { testo: "Faccio il giro: gomme, luci, specchi, scalino, portellone. Due minuti.", esito: "Due minuti. E se trovi qualcosa, il furgone non parte e la segnalazione resta scritta.", sicura: true },
      { testo: "Lo faccio stasera al rientro, con calma.", esito: "Il controllo serve prima di guidare, non dopo. Stasera è un altro controllo.", sicura: false },
    ], morale: "Il controllo si fa guardando il furgone, non lo schermo. Quello che trovi si scrive." },
    portaVia: "Dove si controlla di più, il mese dopo ci si fa meno male.",
    gls: {
      testo: `HSE ha messo in fila i mesi: **nei mesi che vengono dopo più controlli ci sono meno infortuni**. Il legame è medio-forte (r tra −0,6 e −0,7), ma è misurato su dieci mesi soli: lo dice HSE stessa, è un'indicazione e non una prova.

Le tre azioni decise:

1. **Tutti controllano, ogni mese**: comportamenti e luoghi di lavoro in ogni appalto.
2. **Ogni segnalazione si chiude** entro 7 giorni.
3. **Più controlli dove il rischio è alto**: controlli dei mezzi a 20 compilazioni al mese.`,
      guarda: [
        { tipo: "barre", titolo: "Appalti che hanno fatto i controlli nel mese", unita: "% degli appalti", barre: [
          { nome: "Comportamenti · maggio", valore: 54 }, { nome: "Comportamenti · ottobre", valore: 33 }, { nome: "Comportamenti · novembre", valore: 49, evidenzia: true },
          { nome: "Luoghi di lavoro · maggio", valore: 55 }, { nome: "Luoghi di lavoro · ottobre", valore: 28 }, { nome: "Luoghi di lavoro · novembre", valore: 40, evidenzia: true },
          { nome: "Mezzi · gennaio", valore: 22 }, { nome: "Mezzi · novembre", valore: 9, evidenzia: true },
        ], nota: "L'obiettivo di HSE è tornare al 54–55% di maggio." },
      ],
      tocca: { tipo: "storia", situazione: "Sono le 7:40, sei in ritardo e devi ancora fare il controllo del furgone prima di uscire.", scelte: [
        { testo: "Firmo il foglio senza guardare: il furgone è lo stesso di ieri.", esito: "Ieri sera però l'ha usato un altro. La gomma tagliata o lo scalino piegato li trovi tu, in curva o scendendo con un collo.", sicura: false },
        { testo: "Faccio il giro: gomme, luci, specchi, scalino, portellone. Due minuti.", esito: "Due minuti. E se trovi qualcosa, il furgone non parte e la segnalazione resta scritta.", sicura: true },
        { testo: "Lo faccio stasera al rientro, con calma.", esito: "Il controllo serve prima di guidare, non dopo. Stasera è un altro controllo.", sicura: false },
      ], morale: "Il controllo si fa guardando il furgone, non il foglio. Quello che trovi si scrive." },
    },
  },
  {
    slug: "carte-in-regola", titolo: "Carte in regola", breve: "Visita, formazione, patente", minuti: 2,
    apertura: "Qui i numeri sono buoni. Il punto debole però è proprio il nostro: le patenti.",
    indovina: { tipo: "numero", domanda: "In tutta l'azienda ci sono 13 attestati scaduti tra quelli non obbligatori. Quanti sono nelle nostre station (Amazon e GLS)?", min: 0, max: 13, passo: 1, unita: "su 13", vero: 13, rivela: "Tutti e 13. E 11 su 13 sono patenti di guida: per chi consegna, la carta più importante." },
    guarda: [
      { tipo: "numeri", titolo: "In regola, in tutta l'azienda", numeri: [
        { valore: "97,8%", etichetta: "visite mediche", tono: "bene" }, { valore: "98,4%", etichetta: "formazione specifica", tono: "bene" },
        { valore: "99,2%", etichetta: "formazione generale", tono: "bene" }, { valore: "93%", etichetta: "attestati non obbligatori", tono: "male" },
      ] },
      { tipo: "barre", titolo: "Attestati scaduti, per station (quasi tutti patenti)", unita: "attestati", barre: [
        { nome: "DLO2", valore: 6, evidenzia: true }, { nome: "DVN1", valore: 2 }, { nome: "DLO4", valore: 1 }, { nome: "DLO5", valore: 1 }, { nome: "DER2", valore: 1 }, { nome: "DER1", valore: 1 }, { nome: "GLS", valore: 1 },
      ], nota: "Totale 13. HSE chiede il rinnovo entro 30 giorni, cominciando da DLO2." },
      { tipo: "numeri", titolo: "Deroghe: chi lavora in attesa di un attestato", numeri: [
        { valore: "94", etichetta: "deroghe aperte", nota: "da luglio a oggi", tono: "neutro" }, { valore: "28", etichetta: "aperte da più di 30 giorni", nota: "vanno chiuse o rinnovate", tono: "male" },
      ] },
    ],
    testo: `Visita medica e formazione non sono burocrazia: la visita dice **se quel lavoro lo puoi fare**, la formazione **come farlo senza farti male**.

Una deroga è un permesso a tempo: si lavora intanto che l'attestato arriva. Se dopo un mese è ancora aperta, non è più una deroga: è un buco.

Per chi guida, la data da sapere a memoria è una: **la scadenza della patente**.`,
    tocca: { tipo: "storia", situazione: "Controllando le carte ti accorgi che la patente di un autista è scaduta ieri. Il suo giro è già caricato.", scelte: [
      { testo: "Per oggi esce lo stesso, la rinnova domani.", esito: "Con la patente scaduta non si guida, nemmeno per un giorno e nemmeno per un giro già caricato.", sicura: false },
      { testo: "Oggi non guida: il giro va a un altro e lui avvia subito il rinnovo.", esito: "È la sola risposta. E si aggiunge un controllo: le scadenze si guardano un mese prima, non il giorno dopo.", sicura: true },
      { testo: "Lo faccio guidare ma lo affianco a un collega.", esito: "L'affiancamento non sostituisce la patente: sul furgone guida solo chi ce l'ha valida.", sicura: false },
    ], morale: "Patente scaduta, non si guida. Le scadenze si controllano un mese prima." },
    portaVia: "La patente scaduta ferma il furgone: la data si controlla prima, non dopo.",
  },
  {
    slug: "ambiente", titolo: "Anche l'ambiente", breve: "ISO 14001 nel 2027", minuti: 2,
    apertura: "Dal 2027 quello che cade a terra conta quanto quello che cade addosso.",
    indovina: { tipo: "bivio", domanda: "Dal furgone gocciola olio sul piazzale, a due metri da un tombino. Sta per piovere.", a: "È poco, ci pensa la pioggia", b: "Proteggo il tombino, assorbo e segnalo", giusta: "b", rivela: "Proteggi, assorbi, segnala. La pioggia non pulisce: porta l'olio nello scarico. Ed è un quasi infortunio ambientale, da scrivere come gli altri." },
    guarda: [
      { tipo: "passi", titolo: "Cosa cambia con la certificazione ambientale (ISO 14001)", passi: [
        { titolo: "Formazione e regole", testo: "Golden Rule e politica ambientale spiegate a responsabili e squadre, con esempi dei nostri siti." },
        { titolo: "Controlli e segnalazioni", testo: "Le checklist e i quasi infortuni avranno anche le voci ambientali." },
        { titolo: "Numeri", testo: "Pochi indicatori semplici, raccolti e riguardati a scadenze fisse." },
        { titolo: "Chi fa cosa", testo: "Ogni azione correttiva con un responsabile, una scadenza e la verifica che abbia funzionato." },
      ] },
    ],
    testo: `**ISO 14001** è la norma internazionale per gestire l'impatto di un'azienda sull'ambiente. La certificazione è in corso: l'obiettivo del 2027 è che l'ambiente entri nel lavoro di tutti i giorni, come la sicurezza.

Per chi lavora con furgoni e pacchi vuol dire soprattutto **sversamenti**: olio, carburante, il liquido di un collo rotto. La regola è la stessa della fermata del pacco che perde: **contenere, assorbire, segnalare. Mai nel tombino.**`,
    portaVia: "Quello che cade a terra non deve arrivare al tombino: contieni, assorbi, segnala.",
  },
  {
    slug: "coordina", titolo: "Dalla regola alle persone", breve: "Per chi coordina", minuti: 3, coordina: true,
    apertura: "Ultima fermata, per chi ha una squadra. Una regola appesa al muro non ha mai fermato un infortunio.",
    indovina: { tipo: "bivio", domanda: "Hai stampato la Golden Rule, l'hai data a tutti e hai raccolto le firme. Hai finito?", a: "Sì: consegnata e firmata", b: "No: manca spiegarla e controllare che sia stata capita", giusta: "b", rivela: "Mancano i due passaggi in mezzo. HSE ne chiede quattro, in quest'ordine: consegna, spiega, verifica, fai firmare." },
    guarda: [
      { tipo: "passi", titolo: "I quattro passaggi", passi: [
        { titolo: "Consegna", testo: "La Golden Rule a tutte le persone interessate." },
        { titolo: "Spiega", testo: "A voce, in squadra, con esempi della vostra station." },
        { titolo: "Verifica", testo: "Controlla che sia stata capita: domande, dubbi, casi pratici." },
        { titolo: "Fai firmare", testo: "La persona firma di averla ricevuta, letta e compresa. I fogli firmati si conservano e una copia va a QHSE." },
      ] },
      { tipo: "passi", titolo: "Le azioni dei prossimi 30 giorni", passi: [
        { titolo: "Peak", testo: "Briefing e affiancamento per chi è appena arrivato." },
        { titolo: "Cadute", testo: "Controllo di piazzali, pavimentazioni, scale, roll container e scalini dei furgoni." },
        { titolo: "Strada", testo: "Campagna sulla guida invernale e su bici e monopattini." },
        { titolo: "Delivery station", testo: "Una settimana di controlli rapidi nelle station con più infortuni." },
        { titolo: "Patenti", testo: "Rinnovo delle patenti scadute, a partire da DLO2." },
      ] },
    ],
    testo: `«La firma non è una formalità: è **la prova che il messaggio è arrivato**.» E se una persona ha un dubbio, o c'è una situazione che la regola non copre, si dice subito a QHSE.

Tre obiettivi con il numero accanto:

| Azione | Oggi | Obiettivo |
|---|---|---|
| Appalti che fanno i controlli ogni mese | 49% e 40% | 54–55% |
| Appalti che segnalano quasi infortuni | 27% | 40% |
| Controlli su ogni mezzo, al mese | 1,7 | 20 |

La presentazione di HSE si chiude con una frase di Sidney Dekker, che studia come nascono gli incidenti. È quella da portare via.`,
    portaVia: "«Le organizzazioni ottengono esattamente il livello di sicurezza che decidono di accettare.»",
  },
];
