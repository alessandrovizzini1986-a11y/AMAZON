/**
 * Il giro guidato degli operations (richiesta n. 10 del sito, 21/12/2026): parte da solo al primo accesso e si rifà con
 * «Rivedi il tour». Segue l'ordine del lavoro: carica, guarda cosa manca, verifica, correggi, segna, scrivi all'ufficio.
 * Scritto come lo direbbe un collega: frasi intere, niente sigle non spiegate.
 */
import type { PassoTour } from "./tour";
import { CASA_OPERATIONS } from "@/domain/presenze/operations";

export const CHIAVE_TOUR_OPERATIONS = "operations-v1";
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
        "Ci mette qualche secondo. I file restano sul tuo computer: al sito arriva solo l'elenco degli errori.",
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
      id: "segnala", bersaglio: "ops-segnala", pagina: VERIFICA, titolo: "Qualcosa non va? Scrivi all'ufficio",
      testo: [
        "Se il sito sbaglia, se una regola non ti torna o se vorresti una cosa diversa, scrivilo qui. Puoi allegare la schermata dell'errore o un file.",
        "Non risponde un assistente automatico: il messaggio arriva al titolare, e la risposta la ritrovi nella stessa pagina.",
      ],
    },
    {
      id: "rivedi", bersaglio: "ops-tour", pagina: VERIFICA, titolo: "Questo giro lo ritrovi qui",
      testo: ["Con «Rivedi il tour» riparte da capo, tutte le volte che vuoi."],
    },
    { id: "fine", bersaglio: null, tipo: "fine", titolo: "Sei pronto", testo: ["In ordine, si fa così:"] },
  ];
}
