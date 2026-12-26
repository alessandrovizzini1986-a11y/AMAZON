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
  amazon: (v) => ({
    titolo: "Amazon: tutto l'appalto in un menu",
    testo: [...(v.has("/portale-amazon") || v.has("/fatture-amazon/forecast") ? [[v.has("/fatture-amazon/forecast") ? "Rotte previste: quante ne prevede Amazon e la stima del mese." : "", v.has("/portale-amazon") ? "Rotte fatte: quelle vere, giorno per giorno; qui si fa il giro del portale delle 14." : ""].filter(Boolean).join(" ")] : []),
      ...(v.has("/fatture-amazon/fatturato") ? [`Fatturato, fatture e rimborsi: ${v.has("/fatture-amazon") ? "le fatture una per una, " : ""}il fatturato per mese e station, le rotte da contestare.`] : v.has("/fatture-amazon") ? ["Fatture: carichi i PDF e trovi il registro, una per una."] : []),
      ...(() => { const s = [v.has("/qualita-amazon") ? "come ci giudica Amazon" : "", v.has("/incentivi-peak") ? "i premi di Natale" : "", v.has("/costo-pacco") ? "quanto costa un pacco" : "", v.has("/compliance") ? "i documenti da mandare" : ""].filter(Boolean); return s.length ? [`Ci trovi anche ${elenco(s)}.`] : []; })()],
    quando: "Ogni giorno il giro del portale, che porta anche le fatture nuove.",
  }),
  gls: (v) => ({
    titolo: "GLS: tutto l'appalto in un menu",
    testo: [...(v.has("/gls/file") ? ["Carica i file GLS: trascini i file del giorno di Castel Maggiore, anche uno zip, e il sito dice cosa manca."] : []),
      ...(v.has("/costi/gls") ? ["Penali e mandati GLS: rotte, volumi e sanzioni di ogni mese. Accanto, quanto costano un pacco e le persone di GLS."] : []),
      ...(v.has("/presenze/gls") ? ["Presenze GLS: file presenze, Zucchetti, log e timbrature a confronto."] : [])],
    quando: "Ogni giorno i file di GLS; a fine mese mandato, presenze e costi.",
  }),
  soldi: (v) => ({
    titolo: "Soldi: costi e guadagno",
    testo: [...(v.has("/conto-economico") ? ["Quanto ci resta: ricavi, costi e guadagno dei due appalti. «Quanto costa una rotta» divide ogni costo per le rotte."] : []),
      ...(v.has("/costi") ? ["Costo del personale Amazon: le stime di metà e fine mese e il costo vero" + (v.has("/personale-rotta") ? ", e quanto costa un autista per rotta." : ".")] : []),
      ...(v.has("/carburante-telepass/telepass") || v.has("/carburante-telepass/anagrafiche") ? [`${v.has("/fatture-amazon/carburante") ? "Gasolio, e Telepass e Area C" : "Carburante Q8 del mese, e Telepass e Area C"}: trascini i file del mese e il sito divide la spesa per station.`] : [])],
    quando: "A metà e fine mese i costi; ogni mese Telepass e gasolio.",
  }),
  personale: (v) => ({
    titolo: "Persone: presenze, buste, ferie",
    testo: ["Presenze Amazon: carichi i tracking, la Verifica ti dice cosa non torna e Fine mese chiude il mese.",
      ...(v.has("/personale-buste") ? ["Buste paga: cedolini, costi e controlli in una voce sola. Accanto ci sono Ferie e permessi, Malattie e infortuni e i contratti in scadenza."] : []),
      ...(v.has("/divise-dpi") ? ["Divise e DPI: cosa c'è in magazzino e cosa ordinare."] : [])],
    quando: "Ogni settimana le presenze; a inizio mese le buste.",
  }),
  flotta: (v) => ({
    titolo: "Mezzi: furgoni, GPS, telefoni",
    testo: [[v.has("/panoramica/mezzi") ? "Bastano i furgoni? Quanti ne servono e quanti ne abbiamo." : "", v.has("/vehicles") ? "Elenco dei furgoni: targhe e canoni, e nelle schede gli arrivi e le officine." : ""].filter(Boolean).join(" "),
      ...(v.has("/telematica/mappa") ? ["Dove sono i furgoni: sulla mappa adesso, la loro giornata, i km del mese" + (v.has("/telematica/furgoni-casa") ? " e quelli fermi la notte a casa, controllati ogni sera alle 20." : ".")] : []),
      ...(v.has("/telefoni") ? ["Telefoni e SIM: a chi sono assegnati. I PIN sono nascosti, li legge solo un Admin con Mostra."] : [])],
    quando: v.has("/vehicles/aggiorna") ? "Quando cambia la flotta carichi la Lista Targhe; a fine mese la fattura Europcar." : "Quando ti serve sapere dov'è un furgone.",
  }),
  // dal 24/12/2026 «Controlli» e «Archivio» sono un gruppo solo
  controlli: (v) => ({
    titolo: "File e controlli",
    testo: [...(v.has("/caricamenti") ? ["Carica un file: lo trascini e il sito capisce dove va. Sotto vedi quali file mancano ancora."] : []),
      ...(v.has("/controlli") ? ["Cosa non torna: tutti i controlli in una pagina, uno per riga. Un caso guardato si segna «gestito» con una nota e non conta più."] : []),
      ...(v.has("/archivio") ? ["File già caricati: quelli trascinati nelle pagine da te e dai colleghi, con chi li ha messi e quando."] : [])],
    quando: v.has("/controlli") ? "Quando hai un file da caricare, e dopo ogni caricamento." : v.has("/caricamenti") ? "Ogni volta che hai un file da caricare." : "Quando ti serve un file già caricato.",
  }),
  aiuto: (v) => ({
    titolo: "Aiuto: quando hai un dubbio",
    testo: [(v.has("/corsi") ? "Istruzioni: come si fa ogni lavoro, passo per passo, e le sigle spiegate. Corsi: una regola alla volta, con gli esercizi." : "Istruzioni: come si fa ogni lavoro, passo per passo, e le sigle spiegate."),
      ...(v.has("/giri") ? ["In Tour del sito puoi rifare questo giro quando vuoi, e rivedere le novità."] : []),
      // Siti dei fornitori: nel menu una voce sola del gruppo Aiuto; si nominano solo le schede che il ruolo vede
      ...(() => { const s = [v.has("/spedizioni-gls") ? "Spedire un pacco con GLS" : "", v.has("/portali") ? "Portali fornitori" : "", v.has("/segnalibri") ? "Segnalibri" : ""].filter(Boolean); return s.length > 1 ? [`Siti dei fornitori: ${elenco(s)}.`] : s.length ? [`Ci trovi anche ${s[0]}.`] : []; })()],
    quando: "Ogni volta che non sai come si fa una cosa, o devi entrare in un portale.",
  }),
  gestione: (v) => ({
    titolo: "Impostazioni: solo per Admin",
    testo: ["Utenti e accessi: chi entra e cosa vede. In «Chi ha fatto cosa» c'è il registro delle attività.",
      ...(v.has("/richieste") ? ["Richieste di modifica: quello che chiedi all'assistente diventa una richiesta da approvare."] : [])],
    quando: "Di rado: quando entra una persona nuova o cambia un'impostazione.",
  }),
};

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
    { id: "dafare", bersaglio: "dafare", titolo: "Da fare: parti sempre da qui", testo: ["In cima alla pagina una frase dice quanti lavori hai aperti e se c'è un avviso urgente.", "Qui ogni lavoro è una scheda con i suoi passi: le fatture della settimana, le presenze, Telepass, i costi di fine mese.", "Le schede si aggiornano da sole con quello che carichi. Ogni scheda ti porta dritto al passo da fare."] },
    { id: "avvisi", bersaglio: "avvisi", facoltativo: true, titolo: "Avvisi: cose da non dimenticare", testo: ["Qui compare quello che sta per scadere o che manca: una tariffa che cambia, un file troppo vecchio.", "In rosso le cose urgenti. Toccane una e arrivi dove si sistema."] },
    { id: "menu", bersaglio: "menu", titolo: "Il menu", testo: ["Un gruppo per ogni parte del lavoro; Amazon e GLS hanno ognuno il suo. Sul telefono i primi gruppi sono in basso e gli altri in Menu: ne tocchi uno e si aprono le sue voci, spiegate.", ...(altreHome.length ? [`In Oggi trovi anche: ${elenco(altreHome)}.`] : []), "Ora le guardiamo una per una."] },
    ...sezioni,
    { id: "dato", bersaglio: null, tipo: "dato", titolo: "Il ?, la i e dove finisce il dato", testo: ["Accanto ai pulsanti importanti c'è un ?: dice cosa fa il pulsante, cosa controllare prima e dove finisce il dato.", "Accanto ai numeri e sui titoli delle colonne c'è una i: cosa leggi, come si calcola e da dove viene, con «Vai alla fonte».", "Il sito è collegato: un dato caricato in una pagina vale in tutte le altre, senza ricaricarlo."] },
    { id: "chiedi", bersaglio: "chiedi", facoltativo: true, titolo: "✦ Chiedi: l'assistente", testo: ["Fai una domanda sui dati del sito o su come si fa una cosa: risponde con i numeri delle pagine.", "Puoi allegare un file. Se chiedi una modifica al sito, diventa una richiesta per chi segue il sito."] },
    ...(voci.has("/cruscotto") ? [{ id: "telefono", bersaglio: null, titolo: "Avvisi anche sul telefono", testo: ["Ogni sera alle 20 il sito guarda dove sono i furgoni: se uno è a casa di un lavoratore ti avvisa sul telefono e in alto nel Cruscotto.", "Per riceverli premi «Ricevi gli avvisi su questo telefono» nel Cruscotto, dal cellulare (su iPhone prima aggiungi il sito alla schermata Home)."] } satisfies PassoTour] : []),
    { id: "account", bersaglio: "account", titolo: "Il tuo account", testo: ["Da qui cambi la password che ti è stata data: fallo al primo accesso.", "Il pulsante a fianco serve per uscire."] },
  ];

  return [
    {
      id: "benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, ti do il benvenuto`,
      testo: [
        "Questo è il sito con cui Professional Solutions segue il lavoro per Amazon e GLS: furgoni, persone, fatture e spese.",
        ...(r ? [`${promosso ? "Da oggi hai" : "Hai"} il ruolo ${r.nome}: ${r.cosa}.`] : []),
        "Ti faccio fare un tour di circa 3 minuti. Puoi fermarti quando vuoi e rifarlo dal menu Aiuto.",
      ],
    },
    ...centrali,
    { id: "fine", bersaglio: null, tipo: "fine", titolo: "Fatto: ora tocca a te", testo: ["Tre cose per cominciare bene:"] },
  ];
}
