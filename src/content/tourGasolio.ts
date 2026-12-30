/**
 * Il giro guidato delle tessere del gasolio (titolare 30/12/2026: «facendogli un mini tour e spiegando come funziona il
 * tutto»). Si apre dall'avviso o con «Rivedi il giro» (?tour=gasolio); non parte mai da solo. Sta tutto su una pagina: le tappe
 * il cui elemento non c'è (per esempio nessuna tessera da guardare) si saltano.
 */
import type { PassoTour } from "./tour";

export const CHIAVE_TOUR_GASOLIO = "gasolio-v1";

export const passiGasolio = (nome: string): PassoTour[] => [
  {
    id: "gas-benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, ci serve il tuo occhio`,
    testo: [
      "Questa pagina cerca le tessere del gasolio usate in modo strano, in tutte le station.",
      "Ti mostro come funziona in due minuti. Poi provala tu e scrivici cosa non torna.",
    ],
  },
  {
    id: "gas-risposta", bersaglio: "gas-risposta", titolo: "Prima la risposta",
    testo: [
      "Qui leggi quante tessere guardare e da quale cominciare. Sotto c'è fino a che giorno arrivano i rifornimenti di Q8 e i fogli dei giri.",
      "È un segnale, non una prova: una tessera può essere qui per un motivo normale.",
    ],
  },
  {
    id: "gas-filtri", bersaglio: "gas-filtri", facoltativo: true, titolo: "Scegli la station o il problema",
    testo: ["Vedi tutte le station insieme. Tocca una station, o un problema come «Di notte», per vedere solo quelle tessere."],
  },
  {
    id: "gas-scheda", bersaglio: "gas-scheda", facoltativo: true, titolo: "Una scheda per ogni tessera",
    testo: [
      "In alto c'è il nome della tessera con il suo PAN, il numero stampato sulla carta. Sotto, i rifornimenti strani e il perché.",
      "«Tessera non uscita» vuol dire che ha fatto gasolio, ma quel giorno nel foglio dei giri non c'erano né lei né il suo furgone.",
    ],
  },
  {
    id: "gas-dettaglio", bersaglio: "gas-dettaglio", facoltativo: true, titolo: "Da qui controlli davvero",
    testo: [
      "Si apre il mese intero: tutti i rifornimenti con il totale e, sotto, il giornale di bordo.",
      "La prova sono i km scritti alla pompa. Se stanno tra la partenza e l'arrivo di un furgone, l'ha fatto quel furgone.",
    ],
  },
  {
    id: "gas-furgoni", bersaglio: "gas-furgoni", facoltativo: true, titolo: "I furgoni che bevono troppo",
    testo: ["Se una tessera fa gasolio anche per altri mezzi, il suo furgone sembra fare pochi km con un litro. Apri l'elenco e tocca una targa per vedere il suo mese."],
  },
  {
    id: "gas-giri", bersaglio: "gas-giri", titolo: "Carica i fogli dei giri",
    testo: [
      "Trascina qui il file dei giri di una station, uno alla volta. Puoi caricare tutte e sette le station Amazon: il sito capisce da solo di quale si tratta.",
      "Guarda l'anteprima e premi «Conferma e salva»: finché non lo fai, il sito non ha salvato niente. Il file resta sul tuo computer, con i nomi e i PIN.",
      "Se carichi di nuovo gli stessi giorni, quelli nuovi prendono il posto dei vecchi. Usa solo file completi.",
    ],
  },
  {
    id: "gas-come", bersaglio: "gas-come", titolo: "Le regole, una per una",
    testo: ["Se non capisci perché una tessera è in elenco, apri «Come le trovo». Se una regola ti sembra sbagliata, è proprio quello che vogliamo sapere."],
  },
  {
    id: "gas-segnala", bersaglio: "gas-segnala", titolo: "Scrivi qui cosa non torna",
    testo: ["Un errore, un dubbio, un'idea: una richiesta per ogni cosa. Scrivi la tessera e il mese, e allega la schermata. La risposta la trovi nella stessa pagina."],
  },
  { id: "gas-fine", bersaglio: null, tipo: "fine", titolo: "Adesso prova tu", testo: ["Ci aiuta di più se guardi queste cose:"] },
];
