/**
 * Tour di benvenuto: le tappe si costruiscono dal menu del ruolo (src/components/navModel.ts), così chi entra
 * vede spiegate solo le sezioni che può aprire e il tour non resta indietro quando il menu cambia.
 * Modulo condiviso server/client: nessuna dipendenza da server.
 */
import type { Role } from "@prisma/client";
import { comeVoceMenu, menuPer } from "@/components/navModel";
import { can } from "@/lib/rbac";

/** Cambia la versione per riproporre il tour a tutti (es. dopo un cambio grosso del sito). */
export const TOUR_VERSIONE = "v4"; // v4 (9/12/2026): menu in sei gruppi, Costo per pacco, Controlli con i casi, assistente, notifiche sul telefono, la i sulle colonne. v3: stima di metà mese e corso dedicato. v2: v2: Spedizioni GLS, la "i" sugli indicatori, storico forecast, PDR, PIN fuel card, ruoli e password
/** La chiave contiene il ruolo: chi cambia ruolo (es. da Stagista ad Admin) rivede il tour del nuovo ruolo. */
export const chiaveTour = (role: Role) => `benvenuto-${TOUR_VERSIONE}:${role}`;
/** Il tour parte dalla Home: lo hanno i ruoli che la vedono. */
export const haTour = (role: Role) => can({ role }, "home.view");

export type PassoTour = {
  id: string;
  /** valore di data-tour dell'elemento da illuminare; null = riquadro al centro */
  bersaglio: string | null;
  titolo: string;
  testo: string[];
  /** riga "Quando si usa" */
  quando?: string;
  /** se l'elemento non c'è in pagina (es. nessun avviso) la tappa si salta */
  facoltativo?: boolean;
  /** la tappa sta su un'altra pagina: il giro ci va da solo prima di mostrarla (senza, le tappe stanno sulla pagina d'ingresso) */
  pagina?: string;
  tipo?: "benvenuto" | "dato" | "fine";
};

const RUOLO: Partial<Record<Role, { nome: string; cosa: string }>> = {
  ADMIN: { nome: "Admin", cosa: "vedi tutto il sito e puoi modificarlo, compresi utenti e impostazioni" },
  CONTROLLO: { nome: "Controllo presenze", cosa: "lavori su presenze, costi, fatture e spese dei mezzi" },
};

type Voci = Set<string>;
const elenco = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}` : xs[0] ?? "");
const GRUPPO: Record<string, (v: Voci) => { titolo: string; testo: string[]; quando: string }> = {
  personale: (v) => ({
    titolo: "Persone: presenze e buste",
    testo: ["Presenze controlla le giornate dei driver contro il tracking; la Verifica prepara le richieste per gli OS e Fine mese chiude il mese.",
      ...(v.has("/personale-buste") ? ["Buste paga, Assenze e infortuni e Costo della malattia leggono l'archivio dei cedolini: niente da ricaricare."] : []),
      ...(v.has("/divise-dpi") ? ["Divise e DPI: le giacenze dal form di inventario e gli ordini."] : [])],
    quando: "Ogni settimana le presenze; a inizio mese le buste.",
  }),
  flotta: (v) => ({
    titolo: "Mezzi: furgoni, telematica, telefoni",
    testo: ["Mezzi ha le sue schede: l'elenco con ogni targa e il suo canone, i furgoni in arrivo, le officine" + (v.has("/vehicles/listini") ? " e i listini dei noleggiatori." : "."),
      ...(v.has("/telematica/mappa") ? ["Telematica ha le sue schede: mappa, giornata, il mese per targa (con i pacchi), carburante" + (v.has("/telematica/furgoni-casa") ? ", i furgoni la notte a casa, controllati ogni sera alle 20" + (v.has("/telematica/soste") ? ", e le soste durante il giro." : ".") : ".")] : []),
      ...(v.has("/telefoni") ? ["Telefoni e SIM: a chi sono assegnati. I PIN sono nascosti, li legge solo un Admin con Mostra."] : [])],
    quando: v.has("/vehicles/aggiorna") ? "Quando cambia la flotta carichi la Lista Targhe; a fine mese la fattura Europcar." : "Quando ti serve sapere dov'è un furgone.",
  }),
  amazon: (v) => ({
    titolo: "Amazon: tutto l'appalto in un menu",
    testo: [...(v.has("/portale-amazon") ? ["Dati Amazon è il giro del portale di ogni giorno: da lì arrivano rotte, pacchi, fatture e qualità. Forecast dice le rotte previste e la stima del mese."] : []),
      ...(v.has("/fatture-amazon") || v.has("/fatture-amazon/fatturato") ? ["Fatture e fatturato: registro, fatturato per mese e station, rimborsi, tariffe e rotte da contestare."] : []),
      ...(v.has("/costo-pacco") ? ["Costo per pacco: costo, ricavo e margine per station e per driver."] : [])],
    quando: "Ogni giorno il giro del portale, che porta anche le fatture nuove.",
  }),
  gls: (v) => ({
    titolo: "GLS: tutto l'appalto in un menu",
    testo: [...(v.has("/gls/file") ? ["File GLS: trascini i file del giorno di Castel Maggiore, anche uno zip, e il sito dice cosa manca."] : []),
      ...(v.has("/costi/gls") ? ["Mandati GLS e Costi GLS: rotte, volumi e sanzioni dal mandato, e il costo del personale dell'appalto."] : []),
      ...(v.has("/presenze/gls") ? ["Presenze GLS: file presenze, Zucchetti, log e timbrature a confronto."] : [])],
    quando: "Ogni giorno i file di GLS; a fine mese mandato, presenze e costi.",
  }),
  soldi: (v) => ({
    titolo: "Soldi: costi e margini",
    testo: [...(v.has("/conto-economico") ? ["Conto economico: ricavi, costi e margine dei due appalti. «Quanto costa una rotta» divide ogni costo per le rotte."] : []),
      ...(v.has("/costi") ? ["Costo del personale: stime di metà e fine mese e consuntivo" + elencoSoldi(v) + "."] : []),
      ...(v.has("/carburante-telepass/telepass") || v.has("/carburante-telepass/anagrafiche") ? ["Telepass, fuel card e Area C, e Carburante: trascini i file del mese e il sito divide pedaggi e carburante per station."] : [])],
    quando: "A metà e fine mese i costi; ogni mese Telepass e carburante.",
  }),
  controlli: (v) => ({
    titolo: "Controlli: cosa non va",
    testo: [...(v.has("/controlli") ? ["Tutti i controlli in una pagina, con un semaforo: buste, ore Adecco, scadenze dei mezzi, notti a casa, DNR dei driver. Nelle schede: anomalie per rotta e totali a confronto."] : []),
      ...(v.has("/personale-buste/controlli") ? ["I casi si segnano «gestito» con una nota: restano in elenco ma non contano più nel semaforo."] : []),
      ...(v.has("/compliance") ? ["Compliance Tool: i documenti da caricare sul portale di Amazon, chi li deve dare ed entro quando."] : [])],
    quando: "Dopo ogni caricamento e quando vuoi sapere se c'è qualcosa da sistemare.",
  }),
  archivio: (v) => ({
    titolo: "Archivio: file e dati caricati",
    testo: [...(v.has("/caricamenti") ? ["Caricamenti del mese: ogni file del sito con «caricato fino a» e il colore se è ora di aggiornarlo."] : []),
      "Archivio file: i file trascinati nelle pagine da te e dai colleghi, con chi li ha caricati e quando."],
    quando: "Quando ti serve un file già caricato o vuoi sapere cosa manca.",
  }),
  aiuto: (v) => ({
    titolo: "Aiuto: quando hai un dubbio",
    testo: [...(v.has("/corsi") ? ["Nei Corsi impari una regola alla volta, con gli esercizi. Il Vademecum spiega le procedure e, nel suo Glossario, le sigle."] : ["Il Vademecum spiega ogni procedura passo per passo. Il suo Glossario traduce le sigle del lavoro: DSP, CDC, SIC, ADIT e le altre."]),
      ...(v.has("/giri") ? ["In Giri guidati puoi rifare questo tour quando vuoi, e rivedere le novità del sito."] : []),
      // Strumenti e portali: nel menu una voce sola del gruppo Aiuto; si nominano solo le schede che il ruolo vede
      ...(() => { const s = [v.has("/spedizioni-gls") ? "Spedizioni GLS" : "", v.has("/portali") ? "Portali fornitori" : "", v.has("/segnalibri") ? "Segnalibri" : ""].filter(Boolean); return s.length ? [`Strumenti e portali: ${elenco(s)}.`] : []; })()],
    quando: "Ogni volta che non sai come si fa una cosa, o devi entrare in un portale.",
  }),
  gestione: (v) => ({
    titolo: "Impostazioni: solo per Admin",
    testo: ["Crei gli utenti e scegli ruolo e voci di menu. Nel Registro attività c'è chi ha fatto cosa, e quando.",
      ...(v.has("/richieste") ? ["Richieste di modifica: quello che chiedi all'assistente diventa una richiesta per la prossima sessione di sviluppo."] : [])],
    quando: "Di rado: quando entra una persona nuova o cambia un'impostazione.",
  }),
};
function elencoSoldi(v: Voci) {
  const x = [v.has("/costi/gls") ? "GLS" : "", v.has("/personale-rotta") ? "Costo per rotta" : "", v.has("/conto-economico") ? "Conto economico" : ""].filter(Boolean);
  return x.length ? `; poi ${elenco(x)}` : "";
}

/**
 * Tappe del tour per un ruolo. `promosso` = il ruolo è stato appena cambiato da un Admin.
 * Ordine: benvenuto → Home (da fare, avvisi) → menu → una tappa per sezione → il "?" e la "i" → account → fine.
 */
export function passiTour({ role, nome, promosso = false, nascosti = [] }: { role: Role; nome: string; promosso?: boolean; nascosti?: string[] }): PassoTour[] {
  if (!haTour(role)) return [];
  const gruppi = menuPer(role, nascosti);
  const voci: Voci = new Set(gruppi.flatMap((g) => g.items.map((i) => i.href)));
  const r = RUOLO[role];
  // una sezione a schede (le panoramiche) si nomina una volta sola, come nel menu
  const home = gruppi.find((g) => g.id === "home");
  const altreHome = (home ? comeVoceMenu(home).items : []).filter((i) => i.href !== "/home").map((i) => i.label);

  const sezioni: PassoTour[] = gruppi.filter((g) => g.id !== "home" && GRUPPO[g.id]).map((g) => ({ id: `gruppo-${g.id}`, bersaglio: `gruppo-${g.id}`, ...GRUPPO[g.id](voci) }));

  const centrali: PassoTour[] = [
    { id: "dafare", bersaglio: "dafare", titolo: "Da fare: parti sempre da qui", testo: ["In cima alla pagina una frase dice quanti lavori hai aperti e se c'è un avviso urgente.", "Qui ogni lavoro è una scheda con i suoi passi: le fatture della settimana, le presenze, Telepass, i costi di fine mese.", "Le schede si aggiornano da sole con quello che carichi. Premi Vai e arrivi dritto al passo da fare."] },
    { id: "avvisi", bersaglio: "avvisi", facoltativo: true, titolo: "Avvisi: cose da non dimenticare", testo: ["Qui compare quello che sta per scadere o che manca: una tariffa che cambia, un file troppo vecchio.", "In rosso le cose urgenti. Apri ti porta dove si sistema."] },
    { id: "menu", bersaglio: "menu", titolo: "Il menu", testo: ["Il menu è diviso per domanda; i due appalti, Amazon e GLS, hanno ognuno il suo gruppo. Da telefono i primi gruppi sono nella barra in basso, il resto in Menu.", ...(altreHome.length ? [`In Oggi trovi anche: ${elenco(altreHome)}.`] : []), "Ora le guardiamo una per una."] },
    ...sezioni,
    { id: "dato", bersaglio: null, tipo: "dato", titolo: "Il ?, la i e dove finisce il dato", testo: ["Accanto ai pulsanti importanti c'è un ?: dice cosa fa il pulsante, cosa controllare prima e dove finisce il dato.", "Accanto ai numeri e sui titoli delle colonne c'è una i: cosa leggi, come si calcola e da dove viene, con «Vai alla fonte».", "Il sito è collegato: un dato caricato in una pagina vale in tutte le altre, senza ricaricarlo."] },
    { id: "chiedi", bersaglio: "chiedi", facoltativo: true, titolo: "✦ Chiedi: l'assistente", testo: ["Fai una domanda sui dati del sito o su come si fa una cosa: risponde con i numeri delle pagine.", "Puoi allegare un file. Se chiedi una modifica al sito, diventa una richiesta di sviluppo."] },
    ...(voci.has("/cruscotto") ? [{ id: "telefono", bersaglio: null, titolo: "Avvisi anche sul telefono", testo: ["Ogni sera alle 20 il sito guarda la telematica: se un furgone è a casa di un lavoratore ti avvisa sul telefono e in alto nel Cruscotto.", "Per riceverli premi «Ricevi gli avvisi su questo telefono» nel Cruscotto, dal cellulare (su iPhone prima aggiungi il sito alla schermata Home)."] } satisfies PassoTour] : []),
    { id: "account", bersaglio: "account", titolo: "Il tuo account", testo: ["Da qui cambi la password che ti è stata data: fallo al primo accesso.", "Il pulsante a fianco serve per uscire."] },
  ];

  return [
    {
      id: "benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, ti do il benvenuto`,
      testo: [
        "Questo è il sito con cui Professional Solutions segue il lavoro per Amazon e GLS: furgoni, persone, fatture e spese, tutto in un posto.",
        ...(r ? [`${promosso ? "Da oggi hai" : "Hai"} il ruolo ${r.nome}: ${r.cosa}.`] : []),
        "Ti faccio fare un tour di circa 3 minuti. Puoi fermarti quando vuoi e rifarlo dal menu Aiuto.",
      ],
    },
    ...centrali,
    { id: "fine", bersaglio: null, tipo: "fine", titolo: "Fatto: ora tocca a te", testo: ["Tre cose per cominciare bene:"] },
  ];
}
