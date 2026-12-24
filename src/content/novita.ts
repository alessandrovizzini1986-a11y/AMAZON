/**
 * Tour delle novità (richiesta del titolare, 15/12/2026: «il sito è cambiato molto, al prossimo login io e Sara un nuovo
 * tour con le migliorie»). Parte da solo una volta per il super admin, per chi fa il giro del portale (portale.utenti) e
 * per chi è in AppConfig tour.novita.utenti; tutti lo possono rifare da Aiuto → Tour del sito. Ogni tappa compare solo
 * a chi può aprire la pagina di cui parla. Modulo condiviso server/client: nessuna dipendenza da server.
 */
import { GRUPPI, nomeVoce, percorsoMenu } from "@/components/navModel";
import type { PassoTour } from "@/content/tour";

/** Cambia la versione per riproporre un giro nuovo dopo altre novità. */
export const NOVITA_VERSIONE = "2026-12-24-menu";
export const chiaveNovita = () => `novita-${NOVITA_VERSIONE}`;

type Chi = { nome: string; superAdmin: boolean; pagine: Set<string>; solleciti: boolean };

/** Le pagine tra cui si scelgono i tre esempi di nome cambiato: prima le più usate. Nome vecchio e nuovo si leggono dal menu. */
const ESEMPI = ["/conto-economico", "/portale-amazon", "/fatture-amazon/forecast", "/caricamenti", "/costi/gls/mandati", "/costi/gls", "/presenze", "/archivio", "/vademecum"];
const PRIMA = new Map(GRUPPI.flatMap((g) => g.voci).map((v) => [v.href, v.prima]));

/**
 * Al massimo 12 tappe per chiunque (c'è un test). Dal 24/12/2026 in testa ci sono quelle del menu nuovo; delle novità dei giorni
 * prima restano solo quelle ancora utili, accorciate. Aggiungendone una se ne toglie un'altra: un giro lungo non lo finisce nessuno.
 */
export function passiNovita({ nome, superAdmin, pagine, solleciti }: Chi): PassoTour[] {
  const vede = (h: string) => pagine.has(h);
  const giro = vede("/portale-amazon"), importa = vede("/fatture-amazon/importa");
  const nomi = ESEMPI.filter((h) => vede(h) && PRIMA.get(h)).slice(0, 3).map((h) => `«${PRIMA.get(h)}» adesso è «${nomeVoce(h)}»`);
  // le pagine che si cercavano in un posto e stavano in un altro
  const spostate = [
    vede("/panoramica/mezzi") && `«Bastano i furgoni?» è la prima voce di Mezzi: quanti ne servono e quanti ne abbiamo, station per station.`,
    vede("/costi/ferie") && `«Ferie e permessi» è una voce di Persone: quante ore restano da far fare.`,
    vede("/personale-buste/archivio") && `I cedolini stanno tutti in ${percorsoMenu("/personale-buste/archivio")}, insieme ai costi e ai controlli sulle buste.`,
  ].filter((x): x is string => !!x);

  const p: (PassoTour | false)[] = [
    {
      id: "novita-benvenuto", bersaglio: null, tipo: "benvenuto", titolo: `Ciao ${nome}, il menu è nuovo`,
      testo: [
        "Le voci hanno nomi che si capiscono subito, e sotto ognuna c'è scritto cosa ci trovi.",
        "Le pagine ci sono ancora tutte e gli indirizzi sono gli stessi. Ti mostro cosa cambia, poi ripassiamo in poche tappe le novità dei giorni scorsi.",
      ],
    },
    {
      id: "novita-menu", bersaglio: "menu", titolo: "Un gruppo per riga",
      testo: [
        "Sul telefono tocca «Menu»: ogni riga è un gruppo, la tocchi e si aprono le sue voci, spiegate una per una. Sul computer i gruppi sono in alto.",
        ...(nomi.length ? [`Alcuni nomi sono cambiati: ${nomi.join(", ")}.`] : []),
        "Se cerchi una pagina con il nome vecchio, la ricerca la trova lo stesso: sul telefono è la casella in cima al Menu, sul computer la lente in alto.",
      ],
    },
    spostate.length > 0 && {
      id: "novita-spostate", bersaglio: null, titolo: spostate.length > 1 ? "Adesso stanno dove li cerchi" : "Adesso sta dove lo cerchi",
      testo: spostate,
    },
    vede("/riunione") && {
      id: "novita-riunione", bersaglio: null, titolo: nomeVoce("/riunione"),
      testo: [`In ${percorsoMenu("/riunione")} c'è in una pagina quello che serve per decidere: la settimana scorsa, questa, la prossima e i mesi che vengono.`],
      quando: "Prima della riunione della settimana, e mentre la fai.",
    },
    vede("/caricamenti") && {
      id: "novita-caricare", bersaglio: null, titolo: nomeVoce("/caricamenti"),
      testo: [`In ${percorsoMenu("/caricamenti")} trascini un file qualsiasi: il sito capisce che file è e ti porta nella pagina giusta.`,
        "Se devi confermare, prima vedi il riassunto del file: finché non premi il pulsante che salva, il file non è caricato."],
      quando: "Ogni volta che hai un file in mano e non sai dove va.",
    },
    // da qui le novità dei giorni prima, solo quelle ancora utili
    vede("/panoramica") && {
      id: "novita-azienda", bersaglio: null, titolo: "Tutta l'azienda in una schermata",
      testo: [`In ${percorsoMenu("/cruscotto").split(" → ").slice(0, 2).join(" → ")} ci sono il Cruscotto e una scheda per i soldi, le persone, i mezzi, le rotte e i controlli: pochi numeri, un grafico e, sotto, le pagine per approfondire.`,
        ...(vede("/panoramica/station") ? ["Nella scheda Station ne scegli una e vedi come va. Ci arrivi anche scrivendo DER2 nella ricerca."] : [])],
      quando: "Quando ti chiedono «come va DER2?».",
    },
    superAdmin && vede("/home") && {
      id: "novita-decisioni", bersaglio: null, titolo: "Decisioni di oggi (in Da fare)",
      testo: ["In cima a Da fare ci sono le cose da decidere, prima le più gravi e con più soldi in gioco: chi deve farle, entro quando e cosa succede con ogni scelta.",
        "«Fatto» non nasconde la voce: sparisce quando il dato cambia davvero."],
      quando: "Ogni mattina, prima di tutto il resto.",
    },
    vede("/controlli") && {
      id: "novita-controlli", bersaglio: null, titolo: nomeVoce("/controlli"),
      testo: [`In ${percorsoMenu("/controlli").split(" → ").slice(0, 2).join(" → ")} c'è una riga per ogni controllo, con i casi aperti. «Totali a confronto» spiega perché due pagine danno numeri diversi.`,
        ...(vede("/caricamenti") ? [`Se un numero ti sembra strano, guarda prima se i dati ci sono tutti: lo dice il registro di completezza, in «${nomeVoce("/caricamenti")}».`] : [])],
      quando: "Dopo ogni caricamento.",
    },
    giro && {
      id: "novita-giro", bersaglio: null, titolo: "Il giro delle 14 fa quasi tutto",
      testo: ["Il giro del portale porta da solo rotte, pacchi, km pagati e fatture nuove. Con l'app o con il preferito si fa anche dal telefono.",
        importa
          ? `Se tieni il tuo file delle fatture, le righe nuove le prendi in ${percorsoMenu("/fatture-amazon", "Importa PDF")}: premi «Scarica Excel» o «Copia righe».`
          : `Le fatture nuove le trovi in ${percorsoMenu("/fatture-amazon", "Importa PDF")}, nel riquadro «Arrivate dal giro del portale».`,
        ...(vede("/presenze") ? [`Il CSV dei pacchi per driver lo scarichi quando vuoi, per qualsiasi mese, da ${percorsoMenu("/presenze")} → Archivio file.`] : [])],
      quando: `Ogni giorno alle 14, da ${percorsoMenu("/portale-amazon")}.`,
    },
    !giro && vede("/presenze") && {
      id: "novita-csv-mese", bersaglio: null, titolo: "Il CSV dei driver si scarica quando vuoi",
      testo: [`I pacchi per driver di Amazon arrivano da soli ogni giorno: il CSV non va più caricato a mano. Se ti serve il file, lo scarichi da ${percorsoMenu("/presenze")} → Archivio file, per qualsiasi mese.`,
        "Il nome del file dice fino a che giorno arriva: un giorno non ancora letto manca, non è a zero."],
    },
    {
      id: "novita-cerca", bersaglio: "cerca", facoltativo: true, titolo: "Cerca tutto da qui",
      testo: ["Sul telefono tocca «Menu» e scrivi nella casella in alto; sul computer usa la lente (o Ctrl K).",
        `Trovi pagine, station e targhe${vede("/telefoni") ? ", e anche i numeri delle SIM" : ""}${superAdmin ? ". Le persone dell'archivio buste le trovi solo tu" : ""}. Scrivi come parli: «gasolio», «busta paga», «giacche».`],
      quando: "Quando sai cosa cerchi ma non dove sta.",
    },
    {
      id: "novita-numeri", bersaglio: null, titolo: "Numeri che non si fraintendono",
      testo: ["Accanto ai numeri importanti c'è scritto se sono definitivi, parziali, una stima o se mancano. Un dato che manca non è mai uno zero.",
        "Un numero non ti torna? Tocca la sua «i»: dice cosa conta e da dove viene."],
    },
    // il titolare i promemoria li riceve da sempre e li conosce: per lui la tappa farebbe solo il giro più lungo
    solleciti && !superAdmin && {
      id: "novita-solleciti", bersaglio: null, titolo: "Promemoria del tracking delle presenze",
      testo: ["Dal 1° del mese il sito ti ricorda le presenze del mese prima ancora da salvare, dal 3 anche sul telefono. Conta solo il tracking salvato con Fine mese.",
        "Dal 20 ricorda anche il file di metà mese, che serve alle stime."],
    },
    { id: "novita-fine", bersaglio: null, tipo: "fine", titolo: "Ecco le novità", testo: ["Per cominciare:"] },
  ];
  return p.filter((x): x is PassoTour => !!x);
}
