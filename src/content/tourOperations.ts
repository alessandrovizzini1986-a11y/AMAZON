/**
 * Il giro guidato degli operations (richiesta n. 10 del sito, 21/12/2026): parte da solo al primo accesso e si rifà con
 * «Rivedi il tour». Segue l'ordine del lavoro: scadenze, carica, guarda cosa manca, verifica, correggi, segna, controllo con
 * Zucchetti a fine mese, richieste di modifica.
 * Scritto come lo direbbe un collega: frasi intere, niente sigle non spiegate.
 */
import type { PassoTour } from "./tour";
import { CASA_OPERATIONS, PAGINA_ZUCCHETTI } from "@/domain/presenze/operations";

/** v2 (22/12/2026): controllo con Zucchetti e scadenze. Cambiando la chiave il giro riparte da solo per chi aveva visto quello di prima. */
export const CHIAVE_TOUR_OPERATIONS = "operations-v2";
const VERIFICA = "/presenze/verifica";

const elenco = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} e ${xs[xs.length - 1]}`);

export function passiOperations({ nome, stations }: { nome: string; stations: string[] }): PassoTour[] {
  const mie = stations.length ? elenco(stations) : "della tua station";
  return [
    {
      id: "benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, ti do il benvenuto`,
      testo: [
        `Da qui controlli da solo i tracking di ${mie}, senza aspettare l'ufficio: carichi il file, il sito ti dice cosa non torna, correggi e ricarichi.`,
        "Ti faccio vedere come si fa in due minuti. Puoi fermarti quando vuoi e rifarlo con il pulsante «Rivedi il tour».",
      ],
    },
    {
      id: "scadenze", bersaglio: "ops-scadenze", pagina: CASA_OPERATIONS, titolo: "Le scadenze, e chi te le ricorda",
      testo: [
        "Le scadenze sono due: il terzo lunedì di ogni mese, con i tracking aggiornati, e il primo del mese dopo, con il mese chiuso e controllato.",
        "Il sito te le ricorda tre giorni prima e il giorno stesso. Premi il pulsante con la campanella qui nel riquadro: così il promemoria ti arriva anche come notifica sul telefono o sul computer.",
      ],
      quando: "la prima volta, su ogni telefono o computer da cui vuoi essere avvisato",
    },
    {
      id: "carica", bersaglio: "ops-carica", pagina: CASA_OPERATIONS, titolo: "Qui metti i tracking",
      testo: [
        "Trascina qui i file Excel dei tracking, dei dipendenti e dei somministrati, anche tutti insieme. Il sito capisce da solo di quale station e di quale mese sono.",
        "Quando correggi un file, ricaricalo e basta: quello nuovo prende il posto di quello vecchio della stessa station e dello stesso mese.",
      ],
      quando: "ogni volta che hai un tracking nuovo o corretto",
    },
    {
      id: "file", bersaglio: "ops-file", pagina: CASA_OPERATIONS, titolo: "Cosa c'è e cosa manca",
      testo: [
        "Per ogni tua station vedi se il tracking dei dipendenti e quello dei somministrati ci sono, chi li ha caricati e quando.",
        "Se uno manca è scritto in rosso: senza tutti e due il controllo con Amazon non si può fare.",
      ],
    },
    {
      id: "csv", bersaglio: "ops-csv", pagina: CASA_OPERATIONS, titolo: "I pacchi di Amazon",
      testo: [
        "Per sapere chi ha lavorato davvero il sito usa i pacchi che Amazon registra per ogni driver. Li scarica l'ufficio ogni giorno: qui vedi fino a che giorno ci sono.",
        "Con «Scarica il CSV Amazon» hai lo stesso elenco in un file, da aprire con Excel.",
      ],
      quando: "prima della verifica: i giorni senza pacchi non si possono controllare",
    },
    {
      id: "verifica", bersaglio: "ops-verifica", pagina: VERIFICA, titolo: "Fai la verifica",
      testo: [
        "Scegli il mese e fino a che giorno controllare, poi premi «Fai la verifica». Il sito legge i tuoi file, li confronta con i pacchi di Amazon e controlla le ore.",
        "Ci mette qualche secondo. Il controllo si fa sul tuo computer: il sito tiene l'elenco degli errori.",
      ],
    },
    {
      id: "errori", bersaglio: "ops-errori", pagina: VERIFICA, titolo: "Gli errori da correggere",
      testo: [
        "Ogni riga è una cosa che non torna: chi, in che giorno, cosa c'è scritto nel tracking e cosa risulta ad Amazon.",
        "Correggi sul tuo file Excel, ricaricalo in «Archivio file» e rifai la verifica: le righe sistemate spariscono da sole.",
      ],
    },
    {
      id: "stato", bersaglio: "ops-stato", pagina: VERIFICA, titolo: "La colonna Stato",
      testo: [
        "Mentre lavori segna a che punto sei: «Ci sto lavorando», oppure «Corretto o va bene così» quando la riga è a posto.",
        "Nella nota scrivi il perché, per esempio «era in formazione». L'ufficio vede lo stato e la nota, con il tuo nome.",
      ],
    },
    {
      id: "zucchetti-file", bersaglio: "ops-zucchetti-file", pagina: CASA_OPERATIONS, titolo: "A fine mese: l'export di Zucchetti",
      testo: [
        "Quando il mese è finito, scarica da Zucchetti l'export della tua station e trascinalo in «Archivio file», come un tracking. Lascialo con il nome con cui esce da Zucchetti: è da lì che il sito capisce station e mese.",
        "Qui vedi se c'è, chi l'ha caricato e quando.",
      ],
      quando: "a fine mese, dopo la verifica dei tracking",
    },
    {
      id: "zucchetti", bersaglio: "ops-zucchetti", pagina: PAGINA_ZUCCHETTI, titolo: "Controllo Zucchetti: torna tutto?",
      testo: [
        "Scegli il mese e premi «Fai il controllo». Il sito confronta le ore del tracking dei dipendenti con quelle di Zucchetti, persona per persona e giorno per giorno.",
        "Ti risponde con un sì o con un no per ogni station. Se è no, ti elenca i giorni con le ore diverse: correggi quello sbagliato, ricarica il file e rifai il controllo.",
      ],
      quando: "entro il primo del mese dopo",
    },
    {
      id: "segnala", bersaglio: "ops-segnala", pagina: PAGINA_ZUCCHETTI, titolo: "Qualcosa non va? «Richieste modifica»",
      testo: [
        "Se il sito sbaglia, se una regola non ti torna o se vorresti una cosa diversa, scrivilo qui. Puoi allegare la schermata dell'errore o un file.",
        "Non risponde un assistente automatico: la richiesta arriva al titolare, e la risposta la ritrovi nella stessa pagina.",
      ],
    },
    {
      id: "rivedi", bersaglio: "ops-tour", pagina: PAGINA_ZUCCHETTI, titolo: "Questo giro lo ritrovi qui",
      testo: ["Con «Rivedi il tour» riparte da capo, tutte le volte che vuoi."],
    },
    { id: "fine", bersaglio: null, tipo: "fine", titolo: "Sei pronto", testo: ["In ordine, si fa così:"] },
  ];
}
