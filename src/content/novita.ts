/**
 * Tour delle novità (richiesta del titolare, 15/12/2026: «il sito è cambiato molto, al prossimo login io e Sara un nuovo
 * tour con le migliorie»). Parte da solo una volta per il super admin, per chi fa il giro del portale (portale.utenti) e
 * per chi è in AppConfig tour.novita.utenti; tutti lo possono rifare da Aiuto → Novità del sito. Ogni tappa compare solo
 * a chi può aprire la pagina di cui parla. Modulo condiviso server/client: nessuna dipendenza da server.
 */
import type { PassoTour } from "@/content/tour";

/** Cambia la versione per riproporre un giro nuovo dopo altre novità. */
export const NOVITA_VERSIONE = "2026-12-17";
export const chiaveNovita = () => `novita-${NOVITA_VERSIONE}`;

type Chi = { nome: string; superAdmin: boolean; pagine: Set<string>; solleciti: boolean };

export function passiNovita({ nome, superAdmin, pagine, solleciti }: Chi): PassoTour[] {
  const vede = (h: string) => pagine.has(h);
  // Il giro di Amazon che fa di più (titolare 16/12/2026: «poi ci rispieghi bene nel tutorial»): le tappe nuove stanno per prime,
  // quelle del 15/12 restano dopo per chi le vuole ripassare.
  const giro = vede("/portale-amazon");
  const p: (PassoTour | false)[] = [
    {
      id: "novita-benvenuto", bersaglio: null, tipo: "benvenuto", titolo: giro ? `Ciao ${nome}, il giro di Amazon ora fa di più` : `Ciao ${nome}, il sito è cambiato`,
      testo: giro ? [
        "Da oggi il giro del portale Amazon prende anche le rotte e i km pagati di Harmony, mette da parte i PDF delle fatture e ti lascia scaricare il CSV dei driver di qualsiasi mese.",
        "Tu fai sempre una cosa sola: premi il preferito. Ti spiego in 4 tappe cosa cambia; dopo, se vuoi, ripassiamo le novità dei giorni scorsi.",
      ] : [
        "In questi giorni il sito è diventato più furbo: dice cosa non sa, mette a confronto i totali, prevede con un margine d'errore dichiarato e ti aiuta a caricare i file.",
        "Ti mostro le novità in 2 minuti. Puoi fermarti quando vuoi e rifare il giro dal menu Aiuto → Novità del sito.",
      ],
    },
    // panoramiche per area (titolare 16/12/2026): la tappa sta subito dopo il benvenuto, per chi le vede (solo il super admin)
    vede("/panoramica") && {
      id: "novita-panoramica", bersaglio: null, titolo: "Nuovo: una schermata per area",
      testo: ["In Oggi → Panoramica per area trovi sei schermate: Azienda, Soldi, Persone, Mezzi, Rotte e qualità, Controlli e dati. Ognuna risponde a una domanda con pochi numeri grandi e un grafico; sotto ci sono le porte verso le pagine di sempre, in ordine di domanda.",
        "Nei Soldi puoi scegliere una station e toccare un mese nel grafico: tutta la pagina segue. Sotto ogni grafico «Vedi i numeri» apre la stessa cosa in tabella.",
        "Nei menu Persone, Mezzi e Soldi la prima riga «In una schermata» apre la panoramica di quel gruppo. Non è stato tolto né spostato niente: i numeri sono quelli di Cruscotto, Conto economico e Controlli."],
      quando: "Quando vuoi capire come va in dieci secondi, prima di entrare nelle tabelle.",
    },
    giro && {
      id: "novita-preferito", bersaglio: null, titolo: "1. Rifai il preferito, una volta sola",
      testo: ["Vai in Soldi → Amazon → Dati Amazon e trascina di nuovo il pulsante «FleetDSP – Giro portale» nella barra dei preferiti. Poi cancella quello vecchio (tasto destro → Elimina). Ci vuole un minuto.",
        "Se ti dimentichi non succede niente di male: con il preferito vecchio il giro si fa lo stesso, solo senza Harmony, e il sito te lo ricorda alla fine del giro e in Dati Amazon finché non lo rifai.",
        "Il preferito resta uno solo e si usa come prima: entri in logistics.amazon.it, lo premi e aspetti «Giro finito»."],
      quando: "Adesso, prima del prossimo giro delle 14.",
    },
    giro && {
      id: "novita-harmony", bersaglio: null, titolo: "2. Rotte e km pagati: li prende il giro",
      testo: ["Il giro scarica da solo, per ultimo, lo stesso file del pulsante «Esportazione settimanale» di Harmony, per ogni station: non serve più scaricare e trascinare gli ZIP uno per uno.",
        "Il sito controlla da solo che station e settimana siano quelle giuste e che i km tornino con il riepilogo di Amazon: un file sbagliato non si salva. Se Amazon ferma Harmony, il resto del giro è già salvo.",
        superAdmin
          ? "All'inizio è in prova: il giro legge e ti mostra i numeri in Dati Amazon → Rotte e km pagati, senza salvarli. Quando vedi che tornano premi «I numeri tornano: accendi il salvataggio», e da lì fa tutto da solo."
          : "All'inizio è in prova: il giro legge e mostra i numeri in Dati Amazon → Rotte e km pagati, senza salvarli. Quando il titolare lo accende, fa tutto da solo."],
      quando: "Ogni giorno, con il giro: tu non devi fare niente in più.",
    },
    giro && {
      id: "novita-fatture-giro", bersaglio: null, titolo: "3. Fatture: cosa succede quando arrivano",
      testo: ["Quando Amazon emette fatture nuove, il giro se ne accorge, scarica solo i PDF che il sito non ha (mai quelle ancora «in revisione»), li legge e registra le righe. Il PDF finisce anche nell'archivio del sito, come se lo avessi trascinato tu.",
        vede("/fatture-amazon/importa")
          ? "A te resta un passo solo: in Fatture → Importa, nel riquadro «Arrivate dal giro del portale», premi «Scarica Excel» o «Copia righe» per incollarle in fatt_2026. Fatto questo il riquadro si svuota."
          : "Le righe da incollare in fatt_2026 aspettano in Fatture → Importa, nel riquadro «Arrivate dal giro del portale».",
        "Se un PDF non si legge, il giro lo dice in rosso: lo ritrovi in Fatture → Importa → «Dall'archivio» e lo carichi da lì, senza riscaricarlo dal portale. Rotte pagate meno, tariffe cambiate, incentivi e fatturato si aggiornano da soli."],
      quando: "Quando la fine del giro dice «Fatture nuove: …».",
    },
    (giro || vede("/presenze")) && {
      id: "novita-csv-mese", bersaglio: null, titolo: `${giro ? "4. " : ""}Il CSV dei driver si scarica quando vuoi`,
      testo: ["I pacchi per driver di Amazon arrivano con il giro: il CSV «Addetti alla consegna» non va più scaricato e caricato a mano. Nella griglia di Presenze → Archivio file i giorni letti dal giro sono blu: non sono CSV mancanti.",
        "Ti serve il file? In Presenze → Archivio file → «CSV Amazon del mese, da scaricare» scegli il mese e lo scarichi: tutte le DS in un file, o una DS sola. È nello stesso formato di Amazon.",
        "Il mese in corso arriva fino all'ultimo giorno letto dal giro, e il nome del file lo dice («fino_al_15-12»); un mese chiuso dice «completo». Un giorno non letto manca, non è a zero."],
      quando: "Quando serve il file per un controllo fuori dal sito, per qualsiasi mese.",
    },
    giro && {
      id: "novita-prima", bersaglio: null, titolo: "Fin qui le novità di oggi",
      testo: ["Le tappe che seguono sono le novità dei giorni scorsi, che forse hai già visto: vai avanti per ripassarle, oppure chiudi qui."],
    },
    superAdmin && {
      id: "novita-decisioni", bersaglio: null, titolo: "Decisioni di oggi (in Da fare)",
      testo: ["In cima a Da fare ci sono poche cose da decidere, prima le più gravi e con più soldi in gioco: ognuna dice chi, entro quando e cosa succede con ogni scelta.",
        "«Fatto» non nasconde la voce: sparisce solo quando il dato cambia davvero. «Rimanda» e «Non serve» chiedono il motivo, e il sito impara cosa conta per te."],
      quando: "Ogni mattina, prima di tutto il resto: menu Oggi → Da fare.",
    },
    {
      id: "novita-cerca", bersaglio: "cerca", facoltativo: true, titolo: "Cerca tutto da qui",
      testo: [`Con la lente (o Ctrl K) trovi pagine, station e targhe${vede("/telefoni") ? ", e anche i numeri delle SIM: scrivi un pezzo del numero" : ""}${superAdmin ? ". Le persone dell'archivio buste le trovi solo tu" : ""}.`],
      quando: "Quando sai cosa cerchi ma non dove sta.",
    },
    vede("/caricamenti") && {
      id: "novita-caricare", bersaglio: null, titolo: "Caricare i file senza pensarci",
      testo: ["In Archivio → Caricamenti c'è «Non sai dove va un file? Trascinalo qui»: il sito riconosce il file dal contenuto, ti dice cos'è e con «Portalo lì e caricalo» apre la pagina giusta, dove il file si carica da solo.",
        "Se trascini un file nella pagina sbagliata, il sito si ferma e ti propone di portarlo dove va.",
        "Prima di salvare vedi il confronto con il caricamento di prima: le station che cambiano più del 10% sono evidenziate, così un file sbagliato si vede subito."],
      quando: "Ogni volta che arriva un file da un fornitore o dall'ufficio.",
    },
    vede("/caricamenti") && {
      id: "novita-registro", bersaglio: null, titolo: "Il sito dice cosa non sa",
      testo: ["Nel Registro di completezza (Archivio → Caricamenti) per ogni dato, station e mese vedi se c'è, se è atteso o se manca: il rosso è un «punto cieco», un dato che doveva già esserci.",
        "Quando un mese non è completo, Cruscotto e Conto economico lo dicono in testa, con cosa manca e chi lo deve dare."],
      quando: "Quando un numero ti sembra strano: prima guarda se i dati ci sono tutti.",
    },
    {
      id: "novita-numeri", bersaglio: null, titolo: "Numeri che non si fraintendono",
      testo: ["Accanto ai numeri importanti c'è lo stato: definitivo, parziale, stima o manca. Un dato che manca non è mai uno zero, e un margine provvisorio ha la ≈.",
        "Le percentuali dicono su cosa sono calcolate. Nella «i» di ogni riquadro e colonna, in fondo, ci sono le sigle spiegate, anche sul telefono.",
        "Nelle tabelle lunghe il totale resta in basso mentre scorri: toccalo per andare alla riga. Tutti gli orari sono quelli di Roma."],
    },
    vede("/controlli") && {
      id: "novita-controlli", bersaglio: null, titolo: "Controlli: totali a confronto e anomalie",
      testo: [
        ...(vede("/controlli/totali") ? ["Totali a confronto: quando due pagine danno numeri diversi (persone, STD, mezzi) il sito spiega la differenza pezzo per pezzo e segnala le eccezioni e i doppioni. Propone, non corregge mai da solo."] : []),
        ...(vede("/controlli/anomalie") ? ["Anomalie per rotta: ricavo, personale, furgoni e carburante per rotta fuori dal solito della DS e delle altre DS, con il perché in una riga."] : []),
        "Il «tutto a posto» si dice solo quando non mancano dati.",
      ],
      quando: "Dopo ogni caricamento.",
    },
    (vede("/conto-economico") || vede("/fatture-amazon/forecast")) && {
      id: "novita-soldi", bersaglio: null, titolo: "Soldi: margini spiegati e previsioni oneste",
      testo: [
        ...(vede("/conto-economico") ? ["Conto economico: per ogni DS una frase dice perché il margine è salito o sceso rispetto al mese prima (rotte, prezzo o un costo), con il conto che si rifà a mano."] : []),
        ...(vede("/fatture-amazon/forecast") ? ["Forecast: la stima del mese ha un intervallo e l'affidabilità, misurata sui mesi passati. Prima di salvare un forecast nuovo vedi le rotte di ogni station contro quello in uso."] : []),
      ],
    },
    vede("/personale-fabbisogno") && {
      id: "novita-persone", bersaglio: null, titolo: "Persone per le rotte",
      testo: ["Persone → Persone per le rotte: quante persone servono nelle prossime settimane per le rotte previste, chi esce e quanti rinnovi STD servono come minimo.",
        "In Da fare c'è anche il carico delle scadenze delle prossime 8 settimane, con le settimane troppo piene."],
      quando: "Prima di decidere i rinnovi dei somministrati.",
    },
    vede("/portale-amazon") && {
      id: "novita-amazon", bersaglio: null, titolo: "Dati Amazon: il giro delle 14",
      testo: ["Un solo preferito, «FleetDSP – Giro portale»: ogni giorno alle 14 arriva il promemoria, e chi è loggato ad Amazon lo preme. Il sito scarica pacchi, rotte, fatture nuove e le rotte e i km pagati di Harmony.",
        "In Dati Amazon vedi le rotte della settimana contro il forecast, contate come le paga Amazon."],
      quando: "Ogni giorno alle 14.",
    },
    solleciti && {
      id: "novita-solleciti", bersaglio: null, titolo: "Promemoria del tracking delle presenze",
      testo: ["Dal 1° del mese il sito ricorda le presenze del mese prima ancora da salvare: prima con garbo, dal 3 anche sul telefono, dal 6 dice chiaro cosa resta bloccato. Conta solo il tracking salvato con Fine mese.",
        "Dal 20 ricorda anche il file di metà mese, che serve alle stime."],
    },
    superAdmin && vede("/config") && {
      id: "novita-config", bersaglio: null, titolo: "Impostazioni più sicure",
      testo: ["In Configurazione, mentre scrivi un valore nuovo, vedi cosa cambierebbe (nomi degli utenti, station, effetto sui dati) e un valore sbagliato non si salva.",
        "Il Registro attività è scritto in parole: chi ha fatto cosa, senza codici."],
    },
    { id: "novita-fine", bersaglio: null, tipo: "fine", titolo: "Ecco le novità", testo: ["Per cominciare:"] },
  ];
  return p.filter((x): x is PassoTour => !!x);
}
