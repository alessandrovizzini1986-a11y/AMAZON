/**
 * Menu a gruppi per tema (fonte unica per barra in alto, barra in basso e menu del telefono).
 * Le voci si filtrano con i permessi (src/lib/rbac.ts): ogni ruolo vede solo quello che può aprire.
 * Modulo condiviso server/client: nessuna dipendenza da server.
 */
import type { Role } from "@prisma/client";
import { can, type Action } from "@/lib/rbac";
import { eRuoloGls } from "@/domain/ruoli";
import type { IconName } from "./icons";
import { PAROLE_RICERCA, SINONIMI } from "./paroleRicerca";

export type NavItem = { href: string; label: string; short?: string; icon: IconName; descr?: string; /** sezione: vedi SEZIONI */ sez?: string; /** una sezione disegnata come voce sola: gli indirizzi delle sue schede in quel gruppo */ contiene?: string[]; /** altre parole con cui si cerca la pagina (nomi dei file, modi di dire): non si vedono */ parole?: string; /** il nome che la voce aveva prima: nella ricerca vale come il titolo, non si vede */ prima?: string };
export type NavGroup = { id: string; label: string; icon: IconName; descr?: string; items: NavItem[] };

type Voce = NavItem & { perm: Action };
type Gruppo = { id: string; label: string; icon: IconName; /** cosa c'è dentro, in poche parole: si legge sul telefono sotto il nome del gruppo */ descr: string; voci: Voce[] };

export const GRUPPI: Gruppo[] = [
  // Menu del 24/12/2026 (titolare: «Si a tutto»; proposta e prove in docs/ux-guida/PROPOSTA_menu_2026-12-24.md): ogni voce ha un
  // nome che si direbbe a voce e una riga (`descr`) che dice cosa ci trovi, in vista anche sul telefono. Gli indirizzi non sono
  // cambiati. Il nome di prima sta in `prima` e vale nella ricerca: chi cerca come ha sempre fatto trova la pagina.
  {
    id: "home", label: "Oggi", icon: "home", descr: "come va, la riunione, cosa devi fare", voci: [
      // la prima pagina, per chi entra e non conosce il sito (titolare 20/12/2026): tre domande, tre numeri, il resto a un tocco
      { href: "/inizio", label: "Come va", icon: "home", perm: "dashboard.station", descr: "stanno tagliando le rotte? furgoni e persone bastano?", prima: "In breve" },
      // titolare 24/12/2026: «ogni settimana faccio una riunione… e prendiamo decisioni»: tutto quello che serve lì, in una pagina
      { href: "/riunione", label: "Numeri per la riunione", icon: "presenze", perm: "users.manage", descr: "la settimana scorsa, questa, la prossima e i mesi che vengono", prima: "Riunione", parole: "riunione settimanale rotte massime decisioni previsione prossima settimana prossimo mese anno scorso furgoni necessari teste stop medi penali" },
      { href: "/home", label: "Da fare", icon: "audit", perm: "home.view", descr: "cosa devi decidere e i lavori aperti" },
      // una voce sola per i riassunti, con le schede: prima Cruscotto e Panoramica per area erano due voci che sembravano uguali
      { href: "/cruscotto", label: "Cruscotto", icon: "dashboard", perm: "home.view", descr: "furgoni, fatturato, rotte e costi per rotta", sez: "panoramica" },
      { href: "/panoramica", label: "Come va l'azienda", short: "Azienda", icon: "dashboard", perm: "users.manage", descr: "soldi, rotte, persone e furgoni in una schermata", sez: "panoramica", prima: "Come sta andando / Panoramica" },
      { href: "/panoramica/soldi", label: "Panoramica dei soldi", short: "Soldi", icon: "euro", perm: "users.manage", descr: "ricavi, costi e margine, mese per mese e station per station", sez: "panoramica" },
      { href: "/panoramica/persone", label: "Panoramica delle persone", short: "Persone", icon: "presenze", perm: "users.manage", descr: "chi c'è, chi manca per le rotte, quanto costa", sez: "panoramica" },
      { href: "/panoramica/amazon", label: "Panoramica di rotte e qualità Amazon", short: "Rotte e qualità", icon: "refresh", perm: "users.manage", descr: "rotte fatte contro previste e voto di Amazon (scorecard), per station", sez: "panoramica" },
      { href: "/panoramica/controlli", label: "Panoramica di controlli e dati", short: "Controlli e dati", icon: "audit", perm: "users.manage", descr: "cosa non torna, soldi in gioco e dati che mancano", sez: "panoramica" },
      { href: "/panoramica/station", label: "Una station in una schermata", short: "Station", icon: "dashboard", perm: "users.manage", descr: "come va una station: soldi, rotte, persone, furgoni, giudizio di Amazon", sez: "panoramica" },
      { href: "/dashboard", label: "Situazione per station", icon: "dashboard", perm: "dashboard.station", descr: "furgoni e canoni di ogni station", prima: "Situazione per stazione" },
    ],
  },
  {
    // dal 23/12/2026 (titolare: «devo trovare bene le cose GLS e AMAZON, se necessario separa i 2 appalti»): un gruppo per
    // appalto, subito dopo Oggi. Gli indirizzi sono quelli di sempre; in Soldi resta quello che vale per tutti e due.
    id: "amazon", label: "Amazon", icon: "receipt", descr: "rotte, fatture, premi, voto, documenti", voci: [
      { href: "/fatture-amazon/forecast", label: "Rotte previste", icon: "map", perm: "forecast.view", descr: "quante ne prevede Amazon nelle prossime settimane e nei mesi, e quanto entrerà", prima: "Forecast" },
      { href: "/portale-amazon", label: "Rotte fatte", icon: "refresh", perm: "forecast.view", descr: "giorno per giorno contro le previste; qui si fa il giro delle 14", prima: "Dati Amazon", parole: "harmony km pagati" },
      { href: "/fatture-amazon", label: "Fatture", icon: "receipt", perm: "fatture.registro", descr: "importa i PDF, registro e allineamento", sez: "amazon" },
      { href: "/fatture-amazon/fatturato", label: "Fatturato", icon: "dashboard", perm: "fatturato.view", descr: "mese per mese, station per station", sez: "amazon" },
      { href: "/fatture-amazon/rimborsi", label: "Rimborsi", icon: "euro", perm: "fatturato.view", descr: "parcheggi, pedaggi, carburante, training", sez: "amazon" },
      { href: "/incentivi-peak", label: "Premi di Natale da Amazon", short: "Premi di Natale", icon: "euro", perm: "forecast.view", descr: "quanto ci spetta, quanto è già pagato e cosa manca", prima: "Incentivi Peak" },
      { href: "/qualita-amazon", label: "Come ci giudica Amazon", short: "Come ci giudica", icon: "audit", perm: "forecast.view", descr: "il voto di ogni settimana, pacchi non ricevuti, sicurezza", prima: "Qualità e sicurezza", parole: "scorecard dcr dnr pod dvic" },
      { href: "/costo-pacco", label: "Costo di un pacco Amazon", short: "Costo di un pacco", icon: "orders", perm: "costi.view", descr: "quanto costa, quanto rende e quali autisti", prima: "Costo per pacco" },
      // dal 24/12/2026 qui e non più in Controlli: chi cerca «che documenti devo mandare ad Amazon» guarda in Amazon
      { href: "/compliance", label: "Documenti da mandare", icon: "book", perm: "compliance.view", descr: "cosa caricare sul portale di Amazon, chi e entro quando", prima: "Compliance Tool" },
    ],
  },
  {
    id: "gls", label: "GLS", icon: "orders", descr: "com'è andata, file, penali, costi", voci: [
      // solo super admin (titolare: «vedo io e carica Sara»). L'indirizzo non è /gls: lì sotto c'è /gls/file, che carica anche
      // chi non è super admin, e una voce riservata lo chiuderebbe (`bloccato`)
      { href: "/gls/cruscotto", label: "Cruscotto GLS", short: "Cruscotto", icon: "dashboard", perm: "users.manage", descr: "andamento, top offender, autisti che migliorano o no", sez: "gls", parole: "autista autisti lavoratori kpi resa peggiori migliori classifica top offender andamento scheda" },
      { href: "/gls/controllo", label: "Com'è andata GLS", short: "Com'è andata", icon: "dashboard", perm: "users.manage", descr: "Castel Maggiore giorno per giorno: rotte, pacchi, consegnati", sez: "gls", prima: "Controllo giornaliero GLS" },
      { href: "/gls/mattina", label: "Controllo di ogni mattina", short: "Ogni mattina", icon: "dashboard", perm: "users.manage", descr: "cinque passi: resa del giorno, il perché, cosa chiudere, le penali", sez: "gls", parole: "processo standard penali resa motivi cause giacenze ritiri nap ticket fifo" },
      { href: "/gls/giornata", label: "Giornata tipo dell'autista GLS", short: "Giornata tipo", icon: "dashboard", perm: "users.manage", descr: "a che ora arriva, parte, consegna, ritira e rientra un autista di GLS, per tipo di mezzo", sez: "gls" },
      { href: "/gls/zone", label: "Zone di GLS", short: "Zone", icon: "map", perm: "users.manage", descr: "chi va in ogni zona, chi è il titolare, chi fa il jolly e come va la resa", sez: "gls", parole: "zona titolare jolly sostituto chi ci va paese mezzo giro fisso" },
      { href: "/gls/file", label: "Carica i file GLS", short: "Carica i file", icon: "import", perm: "forecast.view", descr: "i file di ogni giorno di Castel Maggiore, e quali mancano", prima: "File GLS", parole: "mandato consegne ritiri pannello log report forecast archivio originali" },
      { href: "/costi/gls/mandati", label: "Penali e mandati GLS", short: "Penali e mandati", icon: "receipt", perm: "costi.view", descr: "le sanzioni, le rotte e i pacchi del mandato, mese per mese", prima: "Mandati GLS" },
      { href: "/gls/pacco", label: "Costo di un pacco GLS", short: "Costo di un pacco", icon: "orders", perm: "costi.view", descr: "quanto costa e quanto rende", prima: "Costo per pacco GLS" },
      { href: "/costi/gls", label: "Costo del personale GLS", short: "Costo del personale", icon: "euro", perm: "costi.view", descr: "le persone di Castel Maggiore, mese per mese", prima: "Costi GLS" },
      // solo super admin (titolare 29/12/2026: «che posso vedere solo io»): file e ragionamenti della trattativa
      { href: "/gls/tariffa", label: "Tariffa GLS", short: "Tariffa", icon: "euro", perm: "users.manage", descr: "l'offerta del 2027: i file da scaricare e perché quei numeri", parole: "offerta prezzo spedizione rotta simulatore piano 2027 malus trattativa gara file excel" },
      { href: "/presenze/gls", label: "Presenze GLS", short: "Presenze", icon: "presenze", perm: "presenze.view", descr: "ore, timbrature e malattie di Castel Maggiore", parole: "zucchetti log badge badgebox certificati verifica" },
    ],
  },
  {
    id: "soldi", label: "Soldi", icon: "euro", descr: "quanto ci resta, costi, gasolio, Telepass", voci: [
      // in cima: «Soldi» sul telefono apre il Conto economico (titolare 15/12/2026)
      { href: "/conto-economico", label: "Quanto ci resta", icon: "euro", perm: "costi.view", descr: "ricavi, costi e guadagno del mese: Amazon e GLS", prima: "Conto economico" },
      // dal 23/12/2026 una voce sua (prima un pulsante nel Conto economico): vale per i due appalti, si sceglie nella pagina
      { href: "/conto-economico/rotta", label: "Quanto costa una rotta", short: "Costo di una rotta", icon: "map", perm: "costi.view", descr: "e di cosa è fatto quel costo: Amazon o GLS" },
      { href: "/costi", label: "Costo del personale Amazon", icon: "users", perm: "costi.view", descr: "la stima a metà e a fine mese, poi il costo vero (consuntivo)", sez: "costi", parole: "riepilogo mesi", prima: "Costi del personale / Costo del personale" },
      // dal 17/12/2026 schede di «Costo del personale» (titolare: una porta sola per il costo delle persone)
      { href: "/personale-rotta", label: "Quanto costa un autista per rotta", short: "Autista per rotta", icon: "euro", perm: "users.manage", descr: "quanto costa ogni autista dipendente per rotta fatta, e quanto pesano le assenze", sez: "costi", prima: "Costo per rotta" },
      { href: "/personale-malattia", label: "Costo della malattia", short: "Malattia", icon: "euro", perm: "users.manage", descr: "quanto paghiamo noi per le malattie dei dipendenti, persona per persona", sez: "costi" },
      // dal 17/12/2026 una sezione sola per il carburante (titolare): quanto mi rimborsano, quanto spendo, se i rifornimenti sono veri
      { href: "/fatture-amazon/carburante", label: "Gasolio: spesa e rimborso", short: "Rimborso e km", icon: "fuel", perm: "fatturato.view", descr: "quanto ci ridà Amazon al km e quanto paghiamo a Q8, stessi giorni", sez: "carburante", prima: "Carburante e km" },
      { href: "/carburante-telepass/q8", label: "Carburante Q8 del mese", short: "Spesa Q8 del mese", icon: "fuel", perm: "telepass.run", descr: "carica il file di Q8 e dividi la spesa per station", sez: "carburante" },
      { href: "/carburante-telepass/tessere", label: "Tessere del gasolio da controllare", short: "Tessere da controllare", icon: "fuel", perm: "telepass.run", descr: "tessere Q8 usate di notte, a station ferma o in posti nuovi", sez: "carburante" },
      { href: "/telematica/carburante", label: "Gasolio pagato e gasolio messo", short: "Pagato e messo", icon: "fuel", perm: "users.manage", descr: "quello pagato con Q8 contro i rifornimenti visti dai furgoni", sez: "carburante", prima: "Carburante: Q8 e telematica" },
      { href: "/carburante-telepass/telepass", label: "Telepass del mese", icon: "receipt", perm: "telepass.run", descr: "carica il file del mese", sez: "spese" },
      { href: "/carburante-telepass/anagrafiche", label: "Fuel card e Telepass", icon: "fuel", perm: "telepass.view", descr: "station, targa e PIN di ogni carta", sez: "spese" },
      { href: "/carburante-telepass/area-c", label: "Area C", icon: "fuel", perm: "telepass.view", descr: "targhe restituite ancora attive e mezzi senza attivazione", sez: "spese" },
    ],
  },
  {
    id: "personale", label: "Persone", icon: "users", descr: "presenze, buste, ferie, malattie, contratti", voci: [
      { href: "/presenze", label: "Presenze Amazon", icon: "presenze", perm: "presenze.view", descr: "carica i tracking, controllali e chiudi il mese", prima: "Presenze" },
      // dal 24/12/2026 le buste stanno tutte qui (prima l'archivio era in Archivio e i controlli in Controlli: tre persone su quattro sbagliavano)
      { href: "/personale-buste", label: "Buste paga", short: "Costi, ferie e multe", icon: "euro", perm: "users.manage", descr: "costo, straordinari, ferie e permessi, multe e danni", sez: "buste" },
      { href: "/personale-buste/archivio", label: "Cedolini", icon: "import", perm: "users.manage", descr: "la busta di ogni persona, voce per voce, e le persone per mese", sez: "buste", prima: "Archivio buste" },
      { href: "/personale-buste/controlli", label: "Controlli sulle buste", short: "Controlli", icon: "audit", perm: "users.manage", descr: "straordinario a forfait, assenze non pagate, trattenute, malattia", sez: "buste" },
      { href: "/costi/ferie", label: "Ferie e permessi", icon: "book", perm: "users.manage", descr: "quante ore restano da far fare, station per station", prima: "Ferie, ROL ed ex festività", parole: "rol debito euro 31 marzo" },
      { href: "/personale-assenze", label: "Malattie e infortuni", icon: "dashboard", perm: "users.manage", descr: "chi è a casa oggi e fino a quando", prima: "Assenze e infortuni" },
      { href: "/personale-fabbisogno", label: "Autisti e contratti in scadenza", short: "Autisti che servono", icon: "swap", perm: "users.manage", descr: "quante persone mancano e quali contratti rinnovare", prima: "Persone per le rotte" },
      { href: "/personale-buste/anagrafica", label: "Scheda dei dipendenti", icon: "user", perm: "users.manage", descr: "i dati di ogni persona", prima: "Anagrafica HR completa" },
      { href: "/divise-dpi", label: "Divise e DPI", icon: "orders", perm: "spedizioni.view", descr: "cosa c'è in magazzino e cosa ordinare" },
    ],
  },
  {
    id: "flotta", label: "Mezzi", icon: "fleet", descr: "bastano, dove sono, da restituire", voci: [
      // la risposta che tutti cercavano qui e stava in Oggi: resta anche una scheda di «Tutta l'azienda» (`sez`)
      { href: "/panoramica/mezzi", label: "Bastano i furgoni?", short: "Mezzi", icon: "dashboard", perm: "dashboard.station", descr: "quanti ne servono e quanti ne abbiamo", sez: "panoramica", prima: "Panoramica dei mezzi" },
      // dal 18/12/2026 una voce sola per l'elenco con le sue schede (giro del sito, punto 10)
      { href: "/vehicles", label: "Elenco dei furgoni", short: "Elenco", icon: "fleet", perm: "vehicle.view", descr: "targa, noleggiatore, scadenza, officina", sez: "mezzi", prima: "Mezzi" },
      { href: "/orders", label: "Furgoni in arrivo", short: "In arrivo", icon: "orders", perm: "orders.view", descr: "ordini ai noleggiatori", sez: "mezzi" },
      { href: "/officine", label: "Officine", icon: "wrench", perm: "officine.view", descr: "officine e carrozzerie autorizzate", sez: "mezzi" },
      { href: "/vehicles/listini", label: "Listini noleggiatori", short: "Listini", icon: "receipt", perm: "vehicle.manage", descr: "tariffe e confronto per classe", sez: "mezzi" },
      { href: "/vehicles/aggiorna", label: "Aggiorna da Lista Targhe", icon: "import", perm: "import.run", descr: "attivi, cessati e canoni dal file", sez: "mezzi", parole: "europcar fattura noleggiatori" },
      // una voce sua, con le parole di chi la cerca (titolare 24/12/2026: «la cerco sempre quando devo mandare la stima costi dei mezzi
      // … ma io non la trovo»): era una scheda dentro «Elenco dei furgoni» e si chiamava «Costo per noleggiatore»
      { href: "/vehicles/costi", label: "Stima costi dei mezzi", short: "Stima costi", icon: "euro", perm: "dashboard.cluster", descr: "la tabella da mandare via mail: Amazon e GLS, per noleggiatore", prima: "Costo dei furgoni per noleggiatore / Costo per noleggiatore" },
      { href: "/vehicles/riconsegne", label: "Furgoni da restituire", icon: "swap", perm: "vehicle.manage", descr: "cosa torna ai noleggiatori, giorno per giorno", prima: "Furgoni da riconsegnare", parole: "riconsegne ramp down" },
      { href: "/telematica/mappa", label: "Mappa dei furgoni", short: "Mappa", icon: "map", perm: "users.manage", descr: "dove sono adesso i mezzi", sez: "telematica" },
      { href: "/telematica/giornata", label: "Giornata di consegna", short: "Giornata", icon: "map", perm: "users.manage", descr: "cosa ha fatto ogni furgone in un giorno", sez: "telematica" },
      { href: "/telematica/mese", label: "Furgoni: il mese", short: "Il mese", icon: "map", perm: "users.manage", descr: "km, ore, soste e rifornimenti per targa", sez: "telematica" },
      { href: "/telematica/furgoni-casa", label: "Furgoni la notte a casa", short: "A casa", icon: "map", perm: "users.manage", descr: "furgoni fermi la sera a casa di un lavoratore: chi, quante volte", sez: "telematica" },
      { href: "/telematica/soste", label: "Soste del giro", icon: "map", perm: "users.manage", descr: "furgoni GLS fermi vicino a casa di chi guidava, e soste lunghe", sez: "telematica", parole: "pausa autista log" },
      { href: "/telefoni", label: "Telefoni e SIM", icon: "phone", perm: "telefoni.view", descr: "a chi sono", parole: "pin puk" },
    ],
  },
  {
    // dal 24/12/2026 un gruppo solo: prima «Controlli» e «Archivio», con le buste e i documenti di Amazon mescolati dentro
    id: "controlli", label: "File e controlli", icon: "import", descr: "carica un file, cosa non torna", voci: [
      { href: "/caricamenti", label: "Carica un file", icon: "import", perm: "import.run", descr: "trascinalo qui: il sito capisce dove va", prima: "Caricamenti del mese", parole: "registro di completezza punti ciechi cosa manca" },
      { href: "/controlli", label: "Cosa non torna", short: "Tutti i controlli", icon: "audit", perm: "users.manage", prima: "Tutti i controlli / Controlli", descr: "tutti i controlli, uno per riga, con i casi aperti", sez: "controlli" },
      { href: "/controlli/anomalie", label: "Anomalie dei numeri per rotta", short: "Anomalie per rotta", icon: "audit", perm: "users.manage", descr: "costi e ricavi per rotta fuori dal solito, con il perché", sez: "controlli" },
      { href: "/controlli/totali", label: "Totali a confronto", icon: "audit", perm: "users.manage", descr: "persone e mezzi contati nelle varie pagine: perché i numeri sono diversi", sez: "controlli" },
      { href: "/archivio", label: "File già caricati", icon: "book", perm: "home.view", descr: "chi li ha messi e quando, da riscaricare", prima: "Archivio file" },
    ],
  },
  {
    id: "aiuto", label: "Aiuto", icon: "book", descr: "istruzioni, corsi, siti dei fornitori", voci: [
      { href: "/vademecum", label: "Istruzioni", icon: "book", perm: "vademecum.view", descr: "come si fa ogni lavoro, passo per passo", prima: "Vademecum" },
      { href: "/corsi", label: "Corsi", icon: "presenze", perm: "vademecum.view", descr: "lezioni brevi, una regola alla volta" },
      // una voce sola per i due giri guidati (giro del sito del 18/12/2026, punto 4): la pagina li fa partire
      { href: "/giri", label: "Tour del sito", icon: "refresh", perm: "home.view", descr: "il sito spiegato, e le novità", prima: "Giri guidati" },
      // strumenti di lavoro (non archivi): una voce sola nel menu, con le schede in cima alle tre pagine
      { href: "/spedizioni-gls", label: "Spedire un pacco con GLS", icon: "orders", perm: "spedizioni.view", sez: "strumenti", descr: "il bollettino in PDF e il portale GLS", prima: "Spedizioni GLS" },
      { href: "/portali", label: "Portali fornitori", icon: "settings", perm: "users.manage", sez: "strumenti", descr: "indirizzi e accessi di noleggiatori, Telepass, Q8" },
      { href: "/segnalibri", label: "Segnalibri", icon: "wrench", perm: "home.view", sez: "strumenti", descr: "pulsanti per i preferiti del browser, da usare sui portali" },
    ],
  },
  {
    id: "gestione", label: "Impostazioni", icon: "settings", descr: "utenti, richieste, registro", voci: [
      { href: "/users", label: "Utenti e accessi", icon: "users", perm: "users.manage", descr: "chi entra e cosa vede", prima: "Utenti" },
      { href: "/richieste", label: "Richieste di modifica", icon: "wrench", perm: "users.manage", descr: "quelle arrivate dal sito" },
      { href: "/audit", label: "Chi ha fatto cosa", icon: "audit", perm: "audit.viewFull", descr: "il registro delle attività", prima: "Registro attività" },
      { href: "/uso", label: "Uso del sito", icon: "dashboard", perm: "users.manage", descr: "quali pagine si aprono davvero" },
      { href: "/config", label: "Configurazione", icon: "settings", perm: "config.manage", descr: "soglie e impostazioni del sito" },
    ],
  },
];

/**
 * Sezioni: voci dello stesso gruppo che nel menu diventano una voce sola (apre la prima che l'utente vede) e dentro le
 * pagine hanno una barra di schede. Le voci restano nel modello: permessi, voci nascoste, statistica e ricerca.
 */
export const SEZIONI: Record<string, { label: string; icon: IconName; descr: string }> = {
  panoramica: { label: "Tutta l'azienda", icon: "dashboard", descr: "soldi, persone, mezzi e ogni station in una schermata" },
  mezzi: { label: "Elenco dei furgoni", icon: "fleet", descr: "targa, noleggiatore, scadenza, officina" },
  telematica: { label: "Dove sono i furgoni", icon: "map", descr: "adesso sulla mappa, la notte a casa, le soste lunghe" },
  amazon: { label: "Fatturato, fatture e rimborsi", icon: "receipt", descr: "quanto abbiamo fatturato, carica i PDF, cosa contestare" },
  costi: { label: "Costo del personale Amazon", icon: "users", descr: "quanto costano le persone; qui si caricano le paghe (payroll)" },
  gls: { label: "Cruscotto GLS", icon: "dashboard", descr: "come va Castel Maggiore, autista per autista e giorno per giorno" },
  carburante: { label: "Gasolio", icon: "fuel", descr: "quanto spendiamo e quanto ci rimborsa Amazon" },
  spese: { label: "Telepass e Area C", icon: "receipt", descr: "pedaggi del mese, carte e targhe" },
  buste: { label: "Buste paga", icon: "euro", descr: "cerca il cedolino di una persona, costi e controlli" },
  controlli: { label: "Cosa non torna", icon: "audit", descr: "tutti i controlli, con i casi aperti" },
  strumenti: { label: "Siti dei fornitori", icon: "wrench", descr: "indirizzi e accessi, bollettini GLS" },
};

/**
 * La panoramica di un gruppo: la aprono i pulsanti in basso del telefono (solo per chi la vede). Dal 24/12/2026 nel menu non c'è
 * più la riga «In una schermata»: le panoramiche sono le schede di «Tutta l'azienda».
 */
export const PANORAMICA_DI: Record<string, string> = { amazon: "/panoramica/amazon", personale: "/panoramica/persone", flotta: "/panoramica/mezzi", soldi: "/panoramica/soldi", controlli: "/panoramica/controlli" };
export const panoramicaDi = (gruppoId: string, tutti: NavGroup[]): string | null => { const h = PANORAMICA_DI[gruppoId]; return h && tutti.some((g) => g.items.some((v) => v.href === h)) ? h : null; };

/**
 * Dove porta il nome di un gruppo (barra in basso del telefono): alla sua panoramica se l'utente la vede, altrimenti alla prima
 * voce. «Oggi» porta alla panoramica dell'azienda (titolare 17/12/2026: i gruppi aprono la loro panoramica).
 */
export function destinazioneGruppo(g: NavGroup, tutti: NavGroup[]): string {
  const vede = (h: string) => tutti.some((x) => x.items.some((v) => v.href === h));
  return panoramicaDi(g.id, tutti) ?? (g.id === "home" && vede("/inizio") ? "/inizio" : g.id === "home" && vede("/panoramica") ? "/panoramica" : g.items[0].href);
}

/** Come il gruppo si mostra nel menu: le voci di una sezione diventano una sola, con le schede elencate nella descrizione. */
export const comeVoceMenu = (g: NavGroup): NavGroup => {
  if (!g.items.some((v) => v.sez)) return g;
  const items: NavItem[] = [];
  for (const v of g.items) {
    if (!v.sez) { items.push(v); continue; }
    if (items.some((x) => x.sez === v.sez)) continue;
    const tutte = g.items.filter((x) => x.sez === v.sez);
    items.push(tutte.length > 1 ? { ...v, label: SEZIONI[v.sez].label, short: undefined, icon: SEZIONI[v.sez].icon, descr: SEZIONI[v.sez].descr, contiene: tutte.map((x) => x.href) } : v);
  }
  return { ...g, items };
};

/** Le schede di una sezione che l'utente vede (permessi e voci nascoste compresi). */
export const schedeSezione = (role: Role, nascosti: string[], sez: string): NavItem[] => menuPer(role, nascosti).flatMap((g) => g.items).filter((v) => v.sez === sez);

/**
 * Il menu degli operations (operation supervisor): quattro voci e basta. Sta fuori da GRUPPI apposta: quelle pagine delle
 * presenze non sono voci di menu per gli altri (per loro la voce è «Presenze», ed è quella che si nasconde a un utente).
 */
export const MENU_OPERATIONS: NavGroup[] = [
  // un gruppo per voce: nel menu sono quattro collegamenti diretti, senza tendine, e sul telefono quattro pulsanti in basso
  { id: "ops-archivio", label: "Archivio file", icon: "presenze", items: [{ href: "/presenze/archivio", label: "Archivio file", icon: "presenze", descr: "carica i tracking delle tue station" }] },
  { id: "ops-verifica", label: "Verifica tracking", icon: "audit", items: [{ href: "/presenze/verifica", label: "Verifica tracking", icon: "audit", descr: "gli errori trovati nei tuoi file" }] },
  { id: "ops-zucchetti", label: "Controllo Zucchetti", icon: "swap", items: [{ href: "/presenze/fine-mese", label: "Controllo Zucchetti", icon: "swap", descr: "a fine mese: le ore tornano con Zucchetti?" }] },
  { id: "ops-segnala", label: "Richieste modifica", icon: "users", items: [{ href: "/segnala", label: "Richieste modifica", icon: "users", descr: "un errore, un'idea, una schermata" }] },
];

/** In più per gli operations in `gasolio.tessere.utenti` (domain/carburante/accesso.ts): lo aggiunge il guscio, il ruolo da solo non basta. */
export const GRUPPO_TESSERE: NavGroup = { id: "ops-tessere", label: "Tessere del gasolio", icon: "fuel", items: [{ href: "/carburante-telepass/tessere", label: "Tessere del gasolio", icon: "fuel", descr: "quelle usate in modo strano, in tutte le station" }] };

/**
 * In più per chi segue GLS ed è in `gls.tariffa.utenti` (domain/gls/accessoPenali.ts): lo aggiunge il guscio (`conProposta`), il ruolo da
 * solo non basta. Chi vede già i costi la trova lì insieme: un gruppo in più, con «Chiedi», faceva uscire la barra dallo schermo di un PC.
 */
export const GRUPPO_PROPOSTA: NavGroup = { id: "pen-proposta", label: "Proposta", icon: "euro", items: [{ href: "/gls/tariffa/proposta", label: "Proposta di tariffa GLS", short: "Proposta", icon: "euro", descr: "il prezzo che chiediamo per il 2027, e i conti" }] };
export const conProposta = (gruppi: NavGroup[]): NavGroup[] => (gruppi.some((g) => g.id === "pen-costi")
  ? gruppi.map((g) => (g.id === "pen-costi" ? { ...g, label: "Tariffa e costi", items: [...GRUPPO_PROPOSTA.items, ...g.items] } : g)) : [...gruppi, GRUPPO_PROPOSTA]);

/**
 * Il menu di chi segue GLS (titolare 28/12/2026), fuori da GRUPPI per lo stesso motivo: cruscotto, controllo di ogni mattina, file,
 * penali, richieste. I costi solo a chi ha `gls.costi`. I nomi sono quelli delle voci di GLS.
 */
export const MENU_PENALI_GLS: NavGroup[] = [
  { id: "pen-cruscotto", label: "Cruscotto GLS", icon: "dashboard", items: [
    { href: "/gls/cruscotto", label: "Cruscotto GLS", short: "Cruscotto", icon: "dashboard", descr: "andamento, top offender, chi migliora e chi no" },
    { href: "/gls/controllo", label: "Com'è andata GLS", icon: "dashboard", descr: "giorno per giorno: rotte, pacchi, consegnati" },
    { href: "/gls/giornata", label: "Giornata tipo dell'autista GLS", icon: "dashboard", descr: "a che ora arriva, parte, consegna e rientra" },
    { href: "/gls/zone", label: "Zone di GLS", icon: "map", descr: "chi va in ogni zona, titolari e jolly" },
  ] },
  { id: "pen-mattina", label: "Controllo di ogni mattina", icon: "audit", items: [{ href: "/gls/mattina", label: "Controllo di ogni mattina", short: "Ogni mattina", icon: "audit", descr: "la resa di ieri, il perché, cosa chiudere" }] },
  { id: "pen-file", label: "Carica i file GLS", icon: "import", items: [{ href: "/gls/file", label: "Carica i file GLS", short: "Carica i file", icon: "import", descr: "i file di ogni giorno, e quali mancano" }] },
  { id: "pen-penali", label: "Penali e mandati GLS", icon: "receipt", items: [{ href: "/costi/gls/mandati", label: "Penali e mandati GLS", short: "Penali", icon: "receipt", descr: "quanto costano, quali non tornano, cosa contestare" }] },
  { id: "pen-segnala", label: "Richieste modifica", icon: "users", items: [{ href: "/segnala", label: "Richieste modifica", icon: "users", descr: "un errore, un'idea, una schermata" }] },
];
const ASSENZE_GLS: NavItem = { href: "/personale-assenze", label: "Malattie e infortuni GLS", icon: "users", descr: "quanto mancano gli autisti, mese per mese" };
const COSTI_GLS: NavGroup = { id: "pen-costi", label: "Costi GLS", icon: "euro", items: [
  { href: "/gls/pacco", label: "Costo di un pacco GLS", icon: "orders", descr: "quanto costa e quanto rende" },
  { href: "/conto-economico/rotta", label: "Quanto costa una rotta", icon: "euro", descr: "le voci di costo di una rotta di GLS" },
] };

/**
 * Voci che seguono un'altra voce: se quella è nascosta a un utente, è nascosta anche questa. Sono pagine che fino al
 * 23/12/2026 stavano «dentro» un'altra voce (schede o pagine fuori menu) e ora hanno la loro riga nel gruppo GLS: chi aveva
 * «Presenze» o «Costi GLS» nascoste non deve ritrovarsele aperte solo perché il menu è stato riordinato.
 */
export const SEGUE: Record<string, string> = { "/presenze/gls": "/presenze", "/gls/file": "/costi/gls", "/costi/gls/mandati": "/costi/gls", "/gls/pacco": "/costi/gls", "/conto-economico/rotta": "/conto-economico", "/costi/ferie": "/personale-buste", "/carburante-telepass/tessere": "/carburante-telepass/q8" };
const nascosta = (href: string, nascosti: string[]) => nascosti.includes(href) || (!!SEGUE[href] && nascosti.includes(SEGUE[href]));

/** Gruppi che nella barra in alto stanno a destra, separati dai gruppi di lavoro. */
export const GRUPPI_DESTRA = ["aiuto", "gestione"];

/**
 * Gruppi visibili per un ruolo (solo le voci permesse; i gruppi vuoti spariscono).
 * `nascosti` = voci che il super admin ha tolto a quell'utente (href): spariscono dal menu e non si aprono (vedi `bloccato`).
 */
export function menuPer(role: Role, nascosti: string[] = []): NavGroup[] {
  if (role === "OPERATIONS") return MENU_OPERATIONS;
  if (eRuoloGls(role)) return can({ role }, "gls.costi") ? [{ ...MENU_PENALI_GLS[0], items: [...MENU_PENALI_GLS[0].items, ASSENZE_GLS] }, ...MENU_PENALI_GLS.slice(1, 4), COSTI_GLS, ...MENU_PENALI_GLS.slice(4)] : MENU_PENALI_GLS;
  return GRUPPI.map((g) => ({
    id: g.id, label: g.label, icon: g.icon, descr: g.descr,
    items: g.voci.filter((v) => can({ role }, v.perm) && !nascosta(v.href, nascosti)).map(({ perm: _p, ...v }) => v),
  })).filter((g) => g.items.length > 0);
}

/** Tutte le voci visibili, in ordine. */
export const vociPer = (role: Role, nascosti: string[] = []) => menuPer(role, nascosti).flatMap((g) => g.items);

const TUTTI_GLI_HREF = GRUPPI.flatMap((g) => g.voci.map((v) => v.href)).filter((h) => !h.includes("?"));

/** Voci riservate al super admin: agli altri non compaiono mai e non si aprono (requireUser le aggiunge alle nascoste). */
export const SOLO_SUPER = ["/riunione", "/gls/tariffa", "/gls/cruscotto", "/costi/gls/mandati/contesta", "/gls/controllo", "/gls/mattina", "/gls/giornata", "/gls/zone", "/gls/zone/chi", "/cruscotto", "/panoramica", "/panoramica/soldi", "/panoramica/persone", "/panoramica/amazon", "/panoramica/controlli", "/panoramica/station", "/controlli", "/uso", "/personale-assenze", "/personale-buste", "/personale-buste/controlli", "/controlli/anomalie", "/controlli/totali", "/personale-buste/archivio", "/personale-buste/anagrafica", "/personale-malattia", "/personale-fabbisogno", "/personale-rotta", "/costi/ferie", "/richieste", "/telematica/furgoni-casa", "/telematica/soste", "/costo-pacco/driver", "/costo-pacco/collegamento", "/costo-pacco/importa"];

/**
 * Voci che al super admin non si mostrano nel menu (giro del sito del 18/12/2026, punto 11): «Situazione per station» per lui
 * ripete la Panoramica dei mezzi e «Una station in una schermata». Non sono voci nascoste: la pagina si apre dall'indirizzo e
 * dalla ricerca, e gli altri la vedono come prima. requireUser le mette in `fuoriMenu`; il menu si disegna con `nascostiMenu`.
 */
export const FUORI_MENU_SUPER = ["/dashboard"];
/** Le voci da non disegnare nel menu di un utente: quelle nascoste (che nemmeno si aprono) più quelle solo fuori menu. */
export const nascostiMenu = (user: { nascosti?: string[]; fuoriMenu?: string[] }): string[] => [...(user.nascosti ?? []), ...(user.fuoriMenu ?? [])];
/**
 * Le pagine da non proporre negli elenchi (ricerca, «Tutte le sezioni», assistente). Per il super admin `fuoriMenu` è solo una
 * scelta di ordine, e le pagine si trovano lo stesso; per gli altri sono pagine che non li fanno entrare: proporle li rimanderebbe indietro.
 */
export const nascostiElenchi = (user: { nascosti?: string[]; fuoriMenu?: string[]; superAdmin?: boolean }): string[] => (user.superAdmin ? user.nascosti ?? [] : nascostiMenu(user));

/** Le voci che un ruolo potrebbe vedere, per gruppo: è l'elenco dei flag che il super admin accende o spegne. */
export const vociDelRuolo = (role: Role) => menuPer(role, SOLO_SUPER);

/**
 * Pagine uscite dal menu che una persona aveva già tra le voci nascoste: in Utenti restano una spunta, così salvando il resto del menu
 * non si riaprono da sole, e si possono riaprire apposta.
 */
export const nascosteFuoriMenu = (nascosti: string[]): { href: string; label: string }[] => PAGINE_INTERNE.filter((p) => nascosti.includes(p.href)).map((p) => ({ href: p.href, label: p.label }));
/** Le voci nascoste da salvare: quelle non spuntate, tra le voci del ruolo e le pagine uscite dal menu che erano già nascoste. */
export const nascostiDaSalvare = (role: Role, prima: string[], visibili: Set<string>): string[] => [...vociDelRuolo(role).flatMap((g) => g.items.map((i) => i.href)), ...nascosteFuoriMenu(prima).map((p) => p.href)].filter((h) => !visibili.has(h));

/**
 * A quale voce di menu appartiene una pagina (quella con il percorso più lungo che combacia): è l'unità della statistica d'uso.
 * Le pagine fuori menu finiscono sotto "altro:/primo-pezzo".
 */
export function voceDi(pathname: string): string {
  const p = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  let voce: string | null = null;
  for (const h of TUTTI_GLI_HREF) if ((p === h || p.startsWith(`${h}/`)) && (!voce || h.length > voce.length)) voce = h;
  return voce ?? `altro:/${p.split("/")[1] ?? ""}`;
}

/** Tutte le voci del menu con gruppo ed etichetta, per la tabella della statistica (anche quelle mai aperte). */
export const tutteLeVoci = () => GRUPPI.flatMap((g) => g.voci.filter((v) => !v.href.includes("?")).map((v) => ({ href: v.href, label: v.label, gruppo: g.label })));

/**
 * Una pagina tolta dal menu (sta in PAGINE_INTERNE) e senza una voce di menu sopra di lei nell'indirizzo, come /import o
 * /training: resta legata alla voce a cui appartiene, per i permessi, per le voci nascoste e per accendere il menu.
 */
function internaDi(pathname: string): Interna | null {
  let best: Interna | null = null;
  for (const i of PAGINE_INTERNE) if ((pathname === i.href || pathname.startsWith(`${i.href}/`)) && (!best || i.href.length > best.href.length)) best = i;
  return best;
}

/**
 * Dove sta una pagina, con i nomi che si leggono nel menu: gruppo, voce (per una sezione il nome della sezione) e, dentro la
 * sezione, la scheda. Una pagina che non è una voce prende il posto della voce a cui appartiene. Se la voce si chiama come il
 * gruppo («Mezzi» dentro Mezzi) si usa il nome della scheda. Null = la pagina non sta nel menu.
 */
function postoNelMenu(href: string): { gruppo: string; voce: string; scheda: string | null } | null {
  const p = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  const interna = internaDi(p), sua = voceDi(p);
  const voce = interna && (sua.startsWith("altro:") || interna.href.length > sua.length) ? interna.voce : sua;
  for (const g of GRUPPI) {
    const v = g.voci.find((x) => x.href === voce);
    if (!v) continue;
    const sezione = v.sez && g.voci.filter((x) => x.sez === v.sez).length > 1 ? SEZIONI[v.sez].label : null;
    // la scheda si dice solo per le pagine che lo sono: per una pagina interna il pezzo in più lo scrive chi chiama
    const scheda = sezione && voce === p ? v.short ?? v.label : null;
    // il nome della sezione non si ripete, nemmeno accorciato («Com'è andata GLS → Com'è andata»)
    if (!sezione || scheda === sezione || (scheda && v.label === sezione && sezione.startsWith(scheda))) return { gruppo: g.label, voce: sezione ?? v.label, scheda: null };
    return sezione === g.label ? { gruppo: g.label, voce: v.short ?? v.label, scheda: null } : { gruppo: g.label, voce: sezione, scheda };
  }
  return null;
}

/** Il nome della scheda /presenze/configurazione, uguale nella scheda, nel titolo e nei testi che ci mandano («Configurazione» è un'altra pagina). */
export const IMPOSTAZIONI_PRESENZE = "Impostazioni delle presenze";

/**
 * Il percorso per arrivare a una pagina, da scrivere nei testi: «GLS → Mandati GLS», «Soldi → Carburante → Spesa Q8 del mese».
 * Si legge dal menu vero, così non resta scritto un posto di prima. `poi` = il pezzo che nel menu non c'è («Consuntivo»).
 */
export function percorsoMenu(href: string, poi?: string): string {
  const x = postoNelMenu(href);
  return x ? [x.gruppo, x.voce, x.scheda, poi].filter(Boolean).join(" → ") : href;
}

/** La scritta piccola sopra il titolo di una pagina: «Gruppo · voce», con gli stessi nomi del menu. `poi` = un dato in più (station, passo). */
export function scrittaSopra(href: string, poi?: string): string | undefined {
  const x = postoNelMenu(href);
  return x ? [x.gruppo, x.voce, poi].filter(Boolean).join(" · ") : poi;
}

/** Il nome della voce che apre quella pagina, come si legge nel menu: è anche il titolo della pagina («si preme una parola e si apre quella»). */
export const nomeVoce = (href: string): string => postoNelMenu(href)?.voce ?? href;

/**
 * Una pagina (o una sua chiamata /api/…) è bloccata se la voce di menu a cui appartiene è tra le nascoste.
 * Vale la voce con il percorso più lungo: nascondere "Costo del personale" non nasconde "Costi GLS".
 * Una pagina tolta dal menu segue la voce a cui appartiene (`internaDi`).
 */
export function bloccato(pathname: string, nascosti: string[]): boolean {
  if (!nascosti.length) return false;
  // la chiamata delle posizioni è della mappa, non della prova di accesso ai portali (/telematica)
  if (nascosti.includes("/telematica") && /^\/api\/telematica\/posizioni(\/|$)/.test(pathname)) return true; // chi l'aveva nascosta non le riceveva: resta così
  const p = (pathname.startsWith("/api/") ? pathname.slice(4) : pathname).replace(/^\/telematica\/posizioni(?=\/|$)/, "/telematica/mappa");
  let voce: string | null = null;
  for (const h of TUTTI_GLI_HREF) if ((p === h || p.startsWith(`${h}/`)) && (!voce || h.length > voce.length)) voce = h;
  // una pagina uscita dal menu resta chiusa a chi l'aveva già tra le voci nascoste con il suo indirizzo
  const interna = voce ? null : internaDi(p);
  if (interna && nascosti.includes(interna.href)) return true;
  voce ??= interna?.voce ?? null;
  return !!voce && nascosta(voce, nascosti);
}

/** La voce attiva è quella con il percorso più lungo che combacia (/vehicles/listini → Listini, non Mezzi). */
export function voceAttiva(pathname: string, voci: NavItem[]): NavItem | null {
  let best: NavItem | null = null;
  for (const v of voci) if ((pathname === v.href || pathname.startsWith(`${v.href}/`)) && (!best || v.href.length > best.href.length)) best = v;
  return best;
}

export const vocePrincipale = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

/** La voce di menu su cui si è: la più precisa che combacia; per una pagina tolta dal menu, la voce a cui appartiene. */
export function voceCorrente(pathname: string, voci: NavItem[]): NavItem | null {
  const v = voceAttiva(pathname, voci);
  if (v) return v;
  const i = internaDi(pathname);
  return i ? voci.find((x) => x.href === i.voce) ?? null : null;
}

/**
 * Se una voce va disegnata accesa nel menu: è la voce della pagina in cui si è, oppure è la voce (una sola) con cui il menu
 * mostra la sezione della pagina. `mostrate` = le voci del gruppo come sono disegnate (dopo `comeVoceMenu`, o così come sono).
 * Mai tutto il gruppo insieme: se ne accende una sola.
 */
export const voceAccesa = (v: NavItem, corrente: NavItem | null, mostrate: NavItem[]): boolean =>
  !!corrente && (corrente.href === v.href || (v.contiene ? v.contiene.includes(corrente.href) : false) || (!!v.sez && !v.contiene && corrente.sez === v.sez && mostrate.some((x) => x.href === corrente.href) && mostrate.filter((x) => x.sez === v.sez).length === 1));

/** Gruppo attivo: quello che contiene la voce attiva. */
export function gruppoAttivo(pathname: string, gruppi: NavGroup[]): NavGroup | null {
  // la panoramica di un gruppo accende quel gruppo (Soldi, Persone, Mezzi…), anche se la voce sta nel menu Oggi
  const diPanoramica = Object.entries(PANORAMICA_DI).find(([, h]) => h === pathname)?.[0];
  const gp = diPanoramica ? gruppi.find((g) => g.id === diPanoramica) : null;
  if (gp) return gp;
  const v = voceCorrente(pathname, gruppi.flatMap((g) => g.items));
  return v ? gruppi.find((g) => g.items.includes(v)) ?? null : null;
}

/** Barra in basso (telefono): i primi 4 gruppi (Gestione esclusa) aprono la loro panoramica, o la prima voce per chi non la vede; tutto il resto è nel "Menu". */
export function vociBarra(role: Role, n = 4, nascosti: string[] = []) {
  const gruppi = menuPer(role, nascosti).filter((g) => g.id !== "gestione");
  const barra = gruppi.slice(0, n).map((g) => ({ ...g.items[0], href: destinazioneGruppo(g, gruppi), label: g.label, short: g.label, icon: g.icon, gruppo: g.id }));
  const tutte = vociPer(role, nascosti);
  const conMenu = tutte.length > barra.length;
  return { barra, conMenu };
}

/** Il pulsante "Menu" è attivo se la pagina corrente non è in un gruppo della barra. */
export function menuAttivo(pathname: string, role: Role, n = 4): boolean {
  const g = gruppoAttivo(pathname, menuPer(role));
  return !g || !vociBarra(role, n).barra.some((b) => b.gruppo === g.id);
}

/** Pagina iniziale del ruolo. */
export function paginaIniziale(role: Role, nascosti: string[] = [], superAdmin = false): string {
  // il titolare (super admin) atterra sulla panoramica dell'azienda (17/12/2026; prima il Cruscotto, che resta a un tocco); gli altri sulle cose da fare
  // dal 20/12/2026 chi vede le rotte contro il forecast (il titolare e l'amministrazione) atterra su «In breve»: tre numeri e basta
  const candidate = [superAdmin || can({ role }, "forecast.view") ? "/inizio" : null, superAdmin ? "/panoramica" : null, superAdmin ? "/cruscotto" : null, can({ role }, "home.view") ? "/home" : null, can({ role }, "dashboard.station") ? "/dashboard" : null, role === "STAGISTA" ? "/training" : null, role === "COMPLIANCE" ? "/compliance" : null, role === "OPERATIONS" ? "/presenze/archivio" : null, eRuoloGls(role) ? "/gls/cruscotto" : null, "/vehicles"];
  // se anche la pagina iniziale è stata nascosta, si atterra sul proprio account (che non si può nascondere)
  // `bloccato` e non «è tra le nascoste»: /training non è più una voce di menu e segue la voce a cui appartiene
  return candidate.find((h): h is string => !!h && !bloccato(h, nascosti)) ?? "/account";
}

/**
 * Pagine che non sono voci di menu ma schede dentro una sezione, o pagine tolte dal menu: compaiono solo nella ricerca.
 * `voce` = la voce di menu a cui appartengono: se è nascosta all'utente, sparisce anche la scheda.
 */
type Interna = { href: string; label: string; descr: string; perm: Action; voce: string; parole?: string; /** il nome di prima: nella ricerca vale come il titolo */ prima?: string };
export const PAGINE_INTERNE: Interna[] = [
  { href: "/portale-amazon/telefono", label: "Il giro del portale, dal telefono", descr: "l'app Android da scaricare, o il preferito passo per passo con la prova", perm: "forecast.view", voce: "/portale-amazon", prima: "Il giro dal telefono: app e preferito", parole: "preferito segnalibro telefono cellulare giro portale app android apk" },
  { href: "/personale-assenze/certificati", label: "Certificati di malattia", descr: "chi è assente oggi, malattie non ancora in busta, tracking contro certificati", perm: "users.manage", voce: "/personale-assenze" },
  { href: "/presenze/archivio", label: "Presenze: archivio dei file del tracking", descr: "passo 1, i file del tracking del mese", perm: "presenze.view", voce: "/presenze" },
  { href: "/presenze/verifica", label: "Presenze: verifica tracking", descr: "passo 2, controllo giorno per giorno", perm: "presenze.view", voce: "/presenze" },
  { href: "/presenze/settimanale", label: "Presenze: controllo settimanale", descr: "i giorni di ogni autista uno per uno: tracking contro rotte Amazon, domeniche, giorni di fila", perm: "presenze.view", voce: "/presenze", parole: "settimana" },
  { href: "/presenze/fine-mese", label: "Presenze: fine mese", descr: "passo 3, chiusura e invio del mese", perm: "presenze.view", voce: "/presenze" },
  { href: "/presenze/gls/zucchetti", label: "Compila lo Zucchetti di GLS", descr: "gli orari del mese prima riportati sul mese nuovo; si ferma se una persona è nuova", perm: "presenze.run", voce: "/presenze/gls", parole: "zucchetti gls orari standard castel maggiore compila autisti" },
  { href: "/presenze/configurazione", label: IMPOSTAZIONI_PRESENZE, descr: "giustificativi, dispatcher, referenti", perm: "presenze.config", voce: "/presenze", parole: "configurazione sigle" },
  { href: "/costi/meta-mese", label: "Costi: stima di metà mese", descr: "quanto costa il personale a metà mese", perm: "costi.view", voce: "/costi" },
  { href: "/costi/fine-mese", label: "Costi: fine mese", descr: "stima completa del mese", perm: "costi.view", voce: "/costi" },
  { href: "/costi/consuntivo", label: "Costi: consuntivo", descr: "stima contro buste e fattura agenzia", perm: "costi.view", voce: "/costi", parole: "adecco std adit payroll mog report ore" },
  { href: "/costi/parametri", label: "Costi: parametri e anagrafica", descr: "tariffe, contratti e persone", perm: "costi.view", voce: "/costi", parole: "cdl tariffe mog" },
  { href: "/fatture-amazon/importa", label: "Fatture: importa le fatture PDF", descr: "carica le fatture Amazon", perm: "fatture.import", voce: "/fatture-amazon" },
  { href: "/fatture-amazon/registro", label: "Fatture: registro", descr: "tutte le fatture caricate", perm: "fatture.registro", voce: "/fatture-amazon" },
  // il file della contabilità di ogni mese: ci si arriva solo da un pulsante dei Rimborsi
  { href: "/fatture-amazon/rimborsi/consuntivo", label: "Dati della contabilità (file FO)", descr: "carica i costi e i ricavi registrati in contabilità, per Amazon e per GLS", perm: "import.run", voce: "/fatture-amazon/rimborsi", prima: "Carica il consuntivo contabile (file FO) / Consuntivo contabile", parole: "contabilità fo outsourcing solito fornitori" },
  { href: "/fatture-amazon/tagli", label: "Fatture: tagli della mattina", descr: "le rotte che Amazon toglie la mattina stessa: quando e quante volte", perm: "fatturato.view", voce: "/fatture-amazon/fatturato", parole: "late cancel annullate" },
  { href: "/fatture-amazon/allinea", label: "Fatture: controllo con il tuo file", descr: "allineamento con il tuo Excel", perm: "fatture.allinea", voce: "/fatture-amazon" },
  { href: "/fatture-amazon/contestare", label: "Fatture: rotte da contestare", descr: "rotte pagate meno della tariffa", perm: "fatturato.view", voce: "/fatture-amazon/fatturato" },
  { href: "/gls/tariffa/proposta", label: "Proposta di tariffa GLS", descr: "il prezzo che chiediamo per il 2027 e il 2028, e quanto ci resta", perm: "users.manage", voce: "/gls/tariffa", parole: "proposta finale prezzo spedizione rotta abort adeguamento" },
  { href: "/gls/zone/chi", label: "Chi mando in quale zona?", descr: "segni chi manca e il sito propone il sostituto; riserve di ogni zona e griglia di chi sa fare cosa", perm: "users.manage", voce: "/gls/zone", parole: "sostituto sostituire riserva affidare assegnare zone autisti matrice competenze skill matrix assente piano mattina route manager" },
  { href: "/costi/gls/mandati/contesta", label: "Contesta le penali GLS", descr: "da dove nasce ogni penale, la prova, il testo e il pacchetto per la PEC", perm: "costi.view", voce: "/costi/gls/mandati", parole: "contestare reclamo ricorso penale multa gls storno pec raccomandata prova lettera" },
  { href: "/telefoni/censimento", label: "Censimento SIM", descr: "le station dicono a chi è ogni SIM; chiusura solo dopo i controlli", perm: "telefoni.view", voce: "/telefoni" },
  { href: "/fatture-amazon/tariffe", label: "Fatture: tariffe delle rotte", descr: "tariffe in vigore e aumenti, dalle fatture", perm: "fatturato.view", voce: "/fatture-amazon/fatturato" },
  { href: "/fatture-amazon/forecast/storico", label: "Quanto sono giuste le rotte previste", descr: "di quanto sbaglia Amazon, e i furgoni che servono nelle prossime settimane", perm: "forecast.view", voce: "/fatture-amazon/forecast", prima: "Storico forecast e furgoni" },
  // Driver e Collegamento sono solo del super admin (SOLO_SUPER): la voce a cui appartengono la vedono anche altri, quindi in
  // `pagineCercabili` si guarda anche l'indirizzo della pagina stessa
  { href: "/costo-pacco/driver", label: "Costo per pacco, autista per autista", descr: "pacchi, pacchi non ricevuti (DNR) e costo per pacco di ogni autista", perm: "costi.view", voce: "/costo-pacco", parole: "autisti driver", prima: "Costo per pacco: driver" },
  { href: "/costo-pacco/collegamento", label: "Autisti da collegare", descr: "ogni codice autista di Amazon collegato alla persona del sito", perm: "costi.view", voce: "/costo-pacco", parole: "costo per pacco autisti driver transporter", prima: "Costo per pacco: collegamento driver" },
  { href: "/costo-pacco/qualita", label: "Dati di Amazon: manca qualcosa?", descr: "fino a che giorno arrivano, per quali station, e cosa non torna", perm: "costi.view", voce: "/costo-pacco", prima: "Dati del portale: tornano?", parole: "qualità dei dati costo per pacco copertura giorni" },
  { href: "/personale-buste/tredicesime", label: "Tredicesime", descr: "chi l'ha ricevuta, lordo e netto per station, cedolino voce per voce", perm: "users.manage", voce: "/personale-buste/archivio", parole: "tredicesima mensilità dicembre" },
  { href: "/corsi/sicurezza", label: "Il giro sicuro", descr: "il percorso sulla sicurezza, a fermate", perm: "vademecum.view", voce: "/corsi", parole: "sicurezza hse qhse golden rule corso" },
  { href: "/corsi/mattina-gls", label: "Impara il controllo di ogni mattina", descr: "resa e penali di GLS: una giornata inventata da provare, e dieci casi con il conto", perm: "costi.view", voce: "/corsi", parole: "tour giro guidato prova esercizio esempi esempio pratico come funziona gls mattina penali resa giacenza nap express" },
  // tolte dal menu il 18/12/2026 (giro del sito, deciso dal titolare): l'indirizzo è lo stesso, si trovano dalla ricerca e da un
  // collegamento nella pagina della loro voce. Si rimettono nel menu riportandole in GRUPPI.
  { href: "/carburante-telepass", label: "Telepass e carburante: stato del mese", descr: "cosa manca per Telepass e carburante", perm: "telepass.view", voce: "/carburante-telepass/telepass" },
  { href: "/carburante-telepass/tessere/dettaglio", label: "Gasolio di un furgone o di una tessera", descr: "i rifornimenti di un mese accanto al giornale di bordo, con i km che tornano o no", perm: "telepass.run", voce: "/carburante-telepass/tessere", parole: "rifornimenti giornale di bordo km litro furgone tessera pan" },
  { href: "/carburante-telepass/storico", label: "File elaborati Q8 e Telepass", descr: "carica i mesi già lavorati fuori dal sito", perm: "telepass.run", voce: "/carburante-telepass/telepass" },
  // una prova di accesso ai due portali GPS: chi cerca un furgone la scambiava per la mappa (24/12/2026)
  { href: "/telematica", label: "Collegamento GPS (Targa e FlottaWeb)", descr: "prova l'accesso ai due portali della telematica", perm: "users.manage", voce: "/config" },
  { href: "/vademecum/18-glossario", label: "Glossario", descr: "sigle e parole del lavoro", perm: "vademecum.view", voce: "/vademecum" },
  { href: "/training", label: "Il mio training", descr: "percorso della stagista", perm: "training.view", voce: "/corsi" },
  { href: "/training/admin", label: "Training (tutor)", descr: "avanzamento e validazioni", perm: "training.admin", voce: "/corsi" },
  { href: "/import", label: "Import iniziale", descr: "caricamenti massivi da Excel, di rado", perm: "import.run", voce: "/config" },
];

export type Pagina = NavItem & { gruppo: string };

/**
 * Tutte le pagine che l'utente può cercare: le voci del suo menu più le schede interne delle voci che vede. Una scheda interna
 * può essere riservata anche se la sua voce non lo è (SOLO_SUPER): si guarda anche il suo indirizzo. E può stare sotto l'indirizzo
 * di un'altra voce, nascosta (i tagli della mattina sono del Fatturato ma stanno sotto Fatture): lì `bloccato` la chiude, e
 * proporla porterebbe altrove.
 */
export function pagineCercabili(role: Role, nascosti: string[] = []): Pagina[] {
  const gruppi = menuPer(role, nascosti);
  const voci = gruppi.flatMap((g) => g.items.map((v) => ({ ...v, gruppo: g.label })));
  const viste = new Set(voci.map((v) => v.href));
  // chi segue il training da tutor non ha un training suo: «Il mio training» non gli si propone (come prima nel menu)
  const tutor = can({ role }, "training.admin");
  const interne = PAGINE_INTERNE.filter((p) => viste.has(p.voce) && !nascosti.includes(p.href) && !bloccato(p.href, nascosti) && can({ role }, p.perm) && !(p.href === "/training" && tutor)).map(({ perm: _p, voce, ...p }) => ({
    ...p, icon: voci.find((v) => v.href === voce)!.icon, gruppo: voci.find((v) => v.href === voce)!.gruppo,
  }));
  return [...voci, ...interne, { href: "/account", label: "Il mio account e la password", prima: "Il mio account", icon: "user", descr: "cambia la password, ricevi gli avvisi sul telefono", gruppo: "Account" }];
}

/**
 * Gli indirizzi delle pagine che una persona apre davvero, per non proporle di portare un file dove verrebbe rimandata indietro:
 * le stesse della ricerca. File GLS fa eccezione, perché la apre chi è in un elenco e non chi ha un permesso (`apreFileGls`).
 */
export const pagineApribili = (user: { role: Role; nascosti?: string[]; fuoriMenu?: string[]; superAdmin?: boolean }, fileGls: boolean): string[] =>
  [...pagineCercabili(user.role, nascostiElenchi(user)).map((p) => p.href).filter((h) => h !== "/gls/file"), ...(fileGls ? ["/gls/file"] : [])];

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Parole che non dicono cosa si cerca («dov'è la busta di ottobre»): si tolgono, se resta qualcosa. */
const VUOTE = new Set("a ad al alla alle ai agli allo che chi ci con come cosa da dal dalla dei del della delle dello degli di dove dov e ed ho il in io la le lo gli i l un una uno mi mio mia nel nella per piu quale quali quanto quanti quante quanta questo questa se si sono su sul sulla sta stanno vedo vedere trovo trovare voglio devo dobbiamo abbiamo ho hai serve servono metto mettere non ma cui quello quella quelle quelli cose stato stata stati essere puo posso possono fa fare faccio far ancora gia tutto tutta tutti tutte proprio sito qui gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(" "));
/** Parole che dicono quando o quante volte: aiutano a scegliere, ma se una pagina non le ha non vuol dire che non c'entra. */
const DEBOLI = new Set("mese mesi mensile anno annuale giorno giorni giornaliero settimana settimanale oggi ieri domani adesso ora lunedi martedi mercoledi giovedi venerdi sabato domenica mattina sera 2024 2025 2026 2027 2028 azienda elenco lista totale totali file foglio excel numero".split(" "));
/** La parola senza la vocale finale, da cinque lettere in su: «fattura» trova anche «fatture», «busta» anche «buste». */
const radice = (w: string) => (w.length >= 5 ? w.replace(/[aeio]$/, "") : w);
const comincia = (testo: string, w: string) => testo.split(/[^a-z0-9]+/).some((t) => t.startsWith(w));

/**
 * Cerca tra le pagine come parla una persona: singolare e plurale sono la stessa parola, le parole vuote non contano, e ogni pagina
 * ha anche le parole di tutti i giorni (`PAROLE_RICERCA`). Una parola vale solo dall'inizio di una parola della pagina, mai in mezzo
 * («ferie» non è dentro «preferito»). Vale di più la frase intera, poi la parola all'inizio del titolo (o del nome di prima), poi nel
 * titolo o tra le altre parole, poi altrove. Con `somiglianti` si prendono invece le pagine che hanno solo una parte delle parole,
 * dalla parola più rara: servono quando non c'è altro, e chi le mostra deve dirlo (un nome e cognome non deve aprire una pagina).
 */
export function cercaPagine(q: string, pagine: Pagina[], max = 8, somiglianti = false): Pagina[] {
  const cercate = paroleCercate(q), forti = cercate.filter((w) => !DEBOLI.has(w));
  // «ieri», «mese», «2026» contano solo per scegliere tra le pagine che hanno il resto
  const parole = forti.length ? forti : cercate, deboli = forti.length ? cercate.filter((w) => DEBOLI.has(w)) : [];
  if (!parole.length || (somiglianti && parole.length < 2)) return [];
  const intera = norm(q).trim().replace(/\s+/g, " ");
  const voti = pagine.map((p, i) => {
    const testi = testiDi(p), { titolo, comuni, altre } = testi;
    // una pagina che ha solo una parte delle parole deve averle nel nome o tra le sue parole: nella riga che la spiega ci sta di tutto
    const tutto = somiglianti ? `${titolo} ${altre}` : testi.tutto;
    const trovate: string[] = []; let s = 0;
    for (const w of parole) {
      const r = radice(w);
      if (!comincia(tutto, r)) {
        // non c'è la parola, ma ce n'è una che vuol dire lo stesso: vale, un po' meno
        const uguali = sinonimiDi(w).filter((x) => comincia(tutto, x));
        if (!uguali.length) continue;
        trovate.push(w); s += uguali.some((x) => comincia(titolo, x)) ? 1.6 : uguali.some((x) => comincia(altre, x)) ? 1.2 : 0.7;
        continue;
      }
      trovate.push(w);
      s += comincia(titolo, w) ? 3 : comincia(titolo, r) ? 2.6 : comincia(altre, r) ? 2 : 1;
      s += (titolo.startsWith(w) || norm(p.prima ?? "").startsWith(w) ? 0.5 : titolo.startsWith(r) ? 0.3 : 0) + (comuni.split(" ").includes(w) ? 0.3 : 0);
    }
    if (trovate.length) for (const w of deboli) if (comincia(testi.tutto, radice(w))) s += comincia(titolo, radice(w)) ? 1 : 0.6;
    if (intera.length > 5 && tutto.includes(intera)) s += 2; // proprio quelle parole, in fila
    if ([p.label, ...(p.prima ?? "").split(" / ")].some((x) => norm(x) === intera)) s += 2; // è proprio il suo nome, di adesso o di prima
    return { p, s, trovate, i };
  });
  const rara = (w: string) => 1 / voti.filter((x) => x.trovate.includes(w)).length;
  // con le somiglianti conta quanto pesano, insieme, le parole trovate: una parola rara dice di più di una che sta dappertutto
  const peso = (x: (typeof voti)[number]) => (somiglianti ? x.trovate.reduce((a, w) => a + Math.sqrt(rara(w)), 0) : 0);
  return voti.filter((x) => (somiglianti ? x.trovate.length > 0 && x.trovate.length < parole.length : x.trovate.length === parole.length))
    .sort((a, b) => peso(b) - peso(a) || b.s - a.s || a.i - b.i).slice(0, max).map((x) => x.p);
}

/** Le parole che contano in quello che si è scritto: senza articoli e parole di passaggio, se resta qualcosa. */
function paroleCercate(q: string): string[] {
  const tutte = norm(q).split(/[^a-z0-9]+/).filter(Boolean), piene = tutte.filter((w) => !VUOTE.has(w));
  return piene.length ? piene : tutte;
}
const testiDi = (p: Pagina) => {
  const titolo = norm(`${p.label} ${p.prima ?? ""}`), comuni = norm(PAROLE_RICERCA[p.href] ?? ""), altre = `${norm(`${p.short ?? ""} ${p.parole ?? ""}`)} ${comuni}`;
  return { titolo, comuni, altre, tutto: `${titolo} ${altre} ${norm(p.descr ?? "")} ${norm(p.gruppo)}` };
};
/** Due forme della stessa parola: «importa» e «importare», «carica» e «caricamento» hanno lo stesso inizio, lungo quasi quanto la più corta. */
function stessa(a: string, b: string): boolean {
  const x = radice(a), y = radice(b), corta = Math.min(x.length, y.length);
  if (x === y) return true;
  let n = 0; while (n < corta && x[n] === y[n]) n++;
  return n >= Math.max(5, corta - 1);
}
/** Le altre parole per dire la stessa cosa (radici), secondo `SINONIMI`. */
const sinonimiDi = (w: string) => SINONIMI.filter((g) => g.some((x) => stessa(x, w))).flat().map(radice).filter((x) => x !== radice(w));
/** La pagina di un punto: «/vehicles#scadenze» sta in «/vehicles». */
export const puntoDentro = (href: string) => href.split("#")[0];
/** Le parole cercate e tutte le parole che nel sito esistono, con quante pagine le usano: serve a correggere gli errori di battitura. */
export function paroleTutte(q: string, pagine: Pagina[]): { parole: string[]; vocabolario: Map<string, number> } {
  const vocabolario = new Map<string, number>();
  const metti = (testo: string) => { for (const w of new Set(testo.split(/[^a-z0-9]+/))) if (w) vocabolario.set(w, (vocabolario.get(w) ?? 0) + 1); };
  for (const p of pagine) metti(testiDi(p).tutto);
  metti(SINONIMI.flat().join(" "));
  return { parole: paroleCercate(q), vocabolario };
}

/**
 * Chi può aprire una pagina: il permesso della voce di menu a cui appartiene, non nascosta a quell'utente.
 * Serve a decidere chi vede i file caricati da quella pagina. Le pagine che non sono né nel menu né tra le interne le vedono tutti.
 */
export function puoAprire(user: { role: Role; nascosti?: string[] }, pathname: string): boolean {
  if (bloccato(pathname, user.nascosti ?? [])) return false;
  let voce: Voce | null = null;
  for (const g of GRUPPI) for (const v of g.voci) if (!v.href.includes("?") && (pathname === v.href || pathname.startsWith(`${v.href}/`)) && (!voce || v.href.length > voce.href.length)) voce = v;
  // una pagina tolta dal menu tiene il suo permesso (le viste dell'assistente e i file caricati da lì non si aprono a tutti)
  const perm = voce?.perm ?? internaDi(pathname)?.perm;
  return !perm || can(user, perm);
}
