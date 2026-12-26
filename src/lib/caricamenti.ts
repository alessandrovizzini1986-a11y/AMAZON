import "server-only";
import { GIORNI_FILE_MOG } from "@/domain/mog/fileMog";
import { percorsoMenu } from "@/components/navModel";
import { db } from "@/lib/db";
import { CASELLE_GLS, scadenzaBreve, statoArrivo, type IdDominio } from "@/domain/completezza";
import type { Registro } from "@/lib/completezza";
import { statoCaricamento, type Livello, type Spiegazione } from "@/domain/semafori";
import { COSA_E, NOME_TIPO, QUANDO_MANDATO, type Casella } from "@/domain/gls/fileGls";
import { ultimaListaTarghe } from "@/lib/flotta/ultimaLista";

export type Caricamento = { id: string; gruppo: string; file: string; ogni: string; finoA: string | null; stato: Livello; chi: "tu" | "sessione" | "da solo"; href: string | null; dove: string; guida: Spiegazione;
  /** entro quando deve arrivare, in parole */
  scadenza?: string;
  /** cosa manca (quale station, quale periodo), o cosa c'è da sapere anche se il file non è indietro */
  nota?: string | null;
  /** nessuno ha deciso entro quando deve arrivare: si dice solo «fino al», mai «indietro» o «mai caricato» nei conti */
  senzaScadenza?: true;
  /** il sito non è riuscito a leggere fino a dove arriva */
  nonLetto?: true;
  /** il registro non ha letto quel dato: se è in ritardo adesso non si sa, e non conta né tra i file indietro né tra quelli a posto */
  nonControllato?: true };
const mm = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}`;
const g = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const prova = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

/**
 * I file che entrano nel sito ogni mese o ogni settimana, con l'ultimo periodo coperto e dove si caricano.
 * Nessun dato nuovo: si legge l'ultimo periodo dalle tabelle che ogni caricamento riempie già.
 *
 * «Indietro» ha una regola sola (titolare 24/12/2026): un file che ha il suo dato nel registro di completezza (`dati`) prende
 * lo stato da lì, con le scadenze confermate dal titolare (`statoArrivo`); gli altri hanno la loro tolleranza in giorni. Il
 * registro lo passa chi chiama: qui non si rilegge.
 */
export async function caricamenti(registro: Pick<Registro, "oggi" | "righe" | "nonLetti">): Promise<Caricamento[]> {
  const oggi = registro.oggi;
  const [certificati, busteSic, busteStd, scheda, organico, std, payroll, payrollGls, adit, cons, fatt, fc, fcFile, q8, tp, track, areaC, tele, cdl, mog, oreAdecco, fattNol, presenze, portale, harmony, mandati, gls] = await Promise.all([
    prova(() => db.certificatiImport.aggregate({ _max: { rilascioA: true } })),
    prova(() => db.bustaCedolino.aggregate({ where: { gruppo: "SIC" }, _max: { meseBusta: true } })), prova(() => db.bustaCedolino.aggregate({ where: { gruppo: "STD" }, _max: { meseBusta: true } })),
    prova(() => db.organicoScheda.aggregate({ _max: { versione: true } })), prova(() => db.organicoPersona.aggregate({ _max: { versione: true } })), prova(() => db.stdContratto.aggregate({ _max: { versione: true } })),
    prova(() => db.payrollRiga.aggregate({ _max: { mesePaga: true } })), prova(() => db.payrollGlsRiga.aggregate({ _max: { mesePaga: true } })), prova(() => db.aditRiga.aggregate({ _max: { meseFattura: true } })),
    prova(() => db.consuntivoRiga.findFirst({ orderBy: [{ anno: "desc" }, { mese: "desc" }], select: { anno: true, mese: true } })),
    prova(() => db.amazonInvoice.aggregate({ _max: { periodoA: true } })), prova(() => db.forecastRoute.aggregate({ _max: { data: true } })), prova(() => db.forecastFile.aggregate({ _max: { caricatoIl: true } })),
    prova(() => db.q8Transazione.aggregate({ _max: { giorno: true } })), prova(() => db.telepassRun.findFirst({ orderBy: [{ anno: "desc" }, { mese: "desc" }], select: { anno: true, mese: true } })),
    prova(() => db.trackingPersonaMese.aggregate({ _max: { mese: true } })), prova(() => db.telepassAreaC.aggregate({ _max: { caricatoIl: true } })), prova(() => db.telematicaScarico.aggregate({ _max: { giorno: true } })),
    prova(() => db.anagraficaCDL.aggregate({ _max: { meseVersione: true } })), prova(() => db.mogContratto.aggregate({ _max: { versione: true } })),
    prova(() => db.adeccoOreGiorno.aggregate({ _max: { mese: true } })),
    prova(() => db.noleggioFatturaRiga.aggregate({ _max: { mese: true } })),
    prova(() => db.presenzeFile.findFirst({ orderBy: [{ anno: "desc" }, { mese: "desc" }, { giorno: "desc" }], select: { anno: true, mese: true, giorno: true } })),
    prova(() => db.volumeStazioneGiorno.aggregate({ _max: { data: true } })),
    prova(() => db.harmonyGiorno.aggregate({ _max: { data: true } })),
    prova(() => db.mandatoRiga.aggregate({ _max: { data: true } })),
    prova(() => db.glsFile.groupBy({ by: ["tipo"], where: { stato: "VALIDO" }, _max: { al: true } })),
  ]);
  const r: Caricamento[] = [];
  const metti = ({ tolleranza, dati, casella, ...c }: Omit<Caricamento, "stato" | "scadenza" | "nota"> & ({ tolleranza: number; dati?: undefined; casella?: undefined } | { dati: IdDominio[]; casella?: Casella; tolleranza?: undefined })) => {
    if (!dati) { r.push({ ...c, stato: statoCaricamento(c.finoA, oggi, tolleranza), scadenza: `uno nuovo entro ${tolleranza} giorni` }); return; }
    const a = statoArrivo(registro.righe, dati, oggi, casella), scadenza = scadenzaBreve(dati[0]);
    // il registro non ha letto quel dato: non si può dire né che è a posto né che è indietro, e nemmeno che non è mai arrivato
    if (dati.some((d) => registro.nonLetti.includes(d)) || (!a && c.finoA !== null)) r.push({ ...c, stato: "ok", nonControllato: true, scadenza, nota: "adesso non riesco a controllare se è in ritardo: riprova tra qualche minuto" });
    else if (c.finoA === null) r.push({ ...c, stato: "nd", scadenza });
    else r.push({ ...c, stato: a!.indietro ? "guarda" : "ok", scadenza, nota: a!.nota });
  };
  const P = "Persone", S = "Soldi", M = "Mezzi";
  metti({ id: "buste-sic", gruppo: P, file: "Buste paga dei dipendenti (PDF dei LUL, uno per station)", ogni: "mese", finoA: busteSic?._max.meseBusta ?? null, dati: ["buste-sic"], chi: "sessione", href: "/personale-buste/archivio?vista=persone", dove: "Li dai a Claude in sessione: li legge, li archivia e ti rende i PDF ripuliti",
    guida: { cosa: "L'ultima busta dei dipendenti in archivio.", da: percorsoMenu("/personale-buste/archivio"), come: "Mese più recente tra i cedolini dei dipendenti.", perche: "Dalle buste vengono costi, ferie, controlli e le case per la telematica." } });
  metti({ id: "buste-std", gruppo: P, file: "Buste paga dei somministrati (PDF dell'agenzia)", ogni: "mese", finoA: busteStd?._max.meseBusta ?? null, dati: ["buste-std"], chi: "sessione", href: "/personale-buste/archivio?vista=persone", dove: "Li dai a Claude in sessione: li archivia e ti rende i PDF ripuliti",
    guida: { cosa: "L'ultima busta dei somministrati in archivio.", da: percorsoMenu("/personale-buste/archivio"), come: "Mese più recente tra i cedolini dei somministrati.", perche: "Servono al costo per rotta dei somministrati e ai saldi di ferie e permessi." } });
  metti({ id: "leogruppo", gruppo: P, file: "Anagrafica HR \"LeogruppoCompleto\"", ogni: "mese", finoA: scheda?._max.versione ?? null, tolleranza: 45, chi: "tu", href: "/personale-buste/anagrafica#carica", dove: percorsoMenu("/personale-buste/anagrafica"),
    guida: { cosa: "L'ultima versione dell'anagrafica completa del personale.", da: "il file HR che carichi tu", come: "Mese scritto nel nome del file.", perche: "È la scheda di ogni persona, la vede solo il titolare." } });
  metti({ id: "organico", gruppo: P, file: "Organico HR (attivi e cessati)", ogni: "mese", finoA: organico?._max.versione ?? null, tolleranza: 45, chi: "sessione", href: "/personale-buste?scheda=organico", dove: "Lo dai a Claude in sessione insieme alle buste: non torna indietro niente",
    guida: { cosa: "L'ultima versione dell'organico usata per contare le persone attive.", da: "il file HR dell'organico", come: "Mese del file.", perche: "Lo usano il Cruscotto e i controlli incrociati." } });
  metti({ id: "std", gruppo: P, file: "Somministrati \"Query STD-SL\"", ogni: "mese", finoA: std?._max.versione ?? null, tolleranza: 45, chi: "tu", href: "/personale-buste?scheda=organico#std-carica", dove: percorsoMenu("/personale-buste", "Organico e somministrati"),
    guida: { cosa: "L'ultimo elenco dei contratti dei somministrati.", da: "il file dell'agenzia", come: "Data scritta nel nome del file.", perche: "Dice quanti somministrati ci sono, i contratti in scadenza e il costo orario." } });
  metti({ id: "certificati-malattia", gruppo: P, file: "Registro dei certificati di malattia", ogni: "settimana", finoA: certificati?._max.rilascioA ?? null, dati: ["certificati"], chi: "tu", href: "/personale-assenze/certificati#carica", dove: percorsoMenu("/personale-assenze", "Certificati di malattia"),
    guida: { cosa: "L'ultimo giorno di rilascio dei certificati che il sito ha.", da: "il file «Malattie …» dell'azienda, di cui si salvano solo le righe delle nostre station", come: "Ultimo giorno di rilascio tra i file caricati.", perche: "Dice chi è assente oggi, cosa non è ancora in busta e rende certo il controllo della carenza." } });
  metti({ id: "presenze", gruppo: P, file: "Presenze (tracking dei dipendenti e dei somministrati, CSV Amazon, Zucchetti)", ogni: "settimana", finoA: presenze ? (presenze.giorno ? `${mm(presenze.anno, presenze.mese)}-${String(presenze.giorno).padStart(2, "0")}` : mm(presenze.anno, presenze.mese)) : null, tolleranza: 21, chi: "tu", href: "/presenze/archivio", dove: percorsoMenu("/presenze", "Archivio file"),
    guida: { cosa: "L'ultimo periodo coperto da un file di presenze caricato.", da: "i file di presenze caricati in Presenze Amazon (gli stessi che il Cruscotto elenca tra le novità)", come: "Mese più recente tra i file salvati; per i CSV Amazon il giorno.", perche: "Senza i file il Fine mese non si può fare. Le ore salvate con Fine mese sono la riga «Tracking presenze»." } });
  metti({ id: "cdl", gruppo: P, file: "File dei costi delle persone (CDL)", ogni: "trimestre", finoA: cdl?._max.meseVersione ?? null, tolleranza: 92, chi: "tu", href: "/costi/parametri#anagrafica", dove: percorsoMenu("/costi/parametri", "Parametri e anagrafica → Anagrafica CDL"),
    guida: { cosa: "Il mese dell'ultimo file CDL caricato.", da: "il file CDL di HR", come: "Mese della versione più recente; in ritardo quando ha più di 3 mesi, come l'avviso di Da fare.", perche: "Se è vecchio, la stima della busta dei dipendenti usa costi vecchi." } });
  metti({ id: "fattura-europcar", gruppo: M, file: "Fattura del mese di Europcar (costo vero dei furgoni)", ogni: "mese", finoA: fattNol?._max.mese ?? null, tolleranza: 45, chi: "tu", href: "/vehicles/aggiorna#fattura-mese", dove: percorsoMenu("/vehicles/aggiorna"),
    guida: { cosa: "L'ultimo mese con la fattura Europcar caricata come costo vero.", da: "il file \"EUROPCAR <MESE> <ANNO>.xlsx\"", come: "Mese più recente tra le fatture salvate; in ritardo dopo 45 giorni.", perche: "Nei mesi con la fattura, il Cruscotto e «Quanto ci resta» usano il costo fatturato invece dei canoni stimati." } });
  metti({ id: "ore-adecco", gruppo: S, file: "Report ore lavorate di Adecco (ore dei somministrati, giorno per giorno)", ogni: "mese", finoA: oreAdecco?._max.mese ?? null, dati: ["ore-adecco"], chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultimo mese del Report ore lavorate di Adecco caricato.", da: "il file \"Report ore lavorate MM AAAA\" che arriva con l'ADIT", come: "Mese più recente nelle ore salvate.", perche: `Serve al confronto tra ore pagate da Adecco e tracking (${percorsoMenu("/presenze", "Fine mese")} e ${percorsoMenu("/personale-buste", "Tracking")}).` } });
  metti({ id: "mog", gruppo: P, file: "File MOG dell'agenzia (contratti dei somministrati)", ogni: "mese", finoA: mog?._max.versione ?? null, tolleranza: GIORNI_FILE_MOG, chi: "tu", href: "/costi/parametri#mog", dove: percorsoMenu("/costi/parametri", "Parametri e anagrafica → File MOG"),
    guida: { cosa: "La data dell'ultimo file MOG caricato.", da: "il file MOG dell'agenzia", come: `Data di chiusura del payroll scritta nel file; in ritardo dopo ${GIORNI_FILE_MOG} giorni, come l'avviso di Da fare.`, perche: "Serve alla stima dei somministrati e al training atteso in Rimborsi." } });
  metti({ id: "tracking", gruppo: P, file: "Tracking presenze (ore salvate con Fine mese)", ogni: "mese", finoA: track?._max.mese ?? null, dati: ["presenze-sic", "presenze-std"], chi: "da solo", href: "/presenze/fine-mese", dove: `Si salva da solo quando esegui ${percorsoMenu("/presenze", "Fine mese")}`,
    guida: { cosa: "L'ultimo mese di lavoro con le ore del tracking salvate.", da: percorsoMenu("/presenze", "Fine mese"), come: "Mese più recente salvato. È indietro se dell'ultimo mese dovuto manca anche una sola station, per i dipendenti o per i somministrati.", perche: "Aggiorna i saldi di ferie e permessi prima che arrivi la busta." } });
  metti({ id: "payroll", gruppo: S, file: "Paghe Amazon (file \"Costi del personale PS\", il payroll)", ogni: "mese", finoA: payroll?._max.mesePaga ?? null, dati: ["payroll"], chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultimo mese delle paghe Amazon caricato.", da: "il report payroll", come: "Mese di paga più recente.", perche: "È il costo vero del personale: alimenta consuntivo, costo della malattia e costo per rotta." } });
  metti({ id: "payroll-gls", gruppo: S, file: "Paghe GLS (lo stesso file \"Costi del personale PS\")", ogni: "mese", finoA: payrollGls?._max.mesePaga ?? null, tolleranza: 60, chi: "tu", href: "/costi/consuntivo", dove: `${percorsoMenu("/costi/consuntivo", "Consuntivo")}, con lo stesso file: si salva insieme alle paghe Amazon`,
    guida: { cosa: "L'ultimo mese delle paghe GLS caricato.", da: "lo stesso report payroll, che si carica una volta sola", come: "Mese di paga più recente.", perche: "Serve al costo del personale GLS." } });
  metti({ id: "adit", gruppo: S, file: "Fattura dell'agenzia (ADIT)", ogni: "mese", finoA: adit?._max.meseFattura ?? null, dati: ["adit"], chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultima fattura dell'agenzia caricata.", da: "il file ADIT", come: "Mese di fattura più recente.", perche: "Dà le tariffe con cui si stima il costo dei somministrati." } });
  metti({ id: "consuntivo", gruppo: S, file: "Dati della contabilità (file \"FO PER VALERIO\")", ogni: "mese", finoA: cons ? mm(cons.anno, cons.mese) : null, dati: ["consuntivo"], chi: "tu", href: "/fatture-amazon/rimborsi/consuntivo", dove: percorsoMenu("/fatture-amazon/rimborsi", "Dati della contabilità"),
    guida: { cosa: "L'ultimo mese di contabilità caricato.", da: "il file della contabilità", come: "Mese più recente tra le righe salvate.", perche: "Il Cruscotto usa questi costi per personale e furgoni per rotta; dove manca usa una stima." } });
  metti({ id: "fatture", gruppo: S, file: "Fatture Amazon (PDF)", ogni: "settimana", finoA: g(fatt?._max.periodoA), dati: ["fatturato"], chi: "tu", href: "/fatture-amazon/importa", dove: percorsoMenu("/fatture-amazon/importa", "Importa PDF"),
    guida: { cosa: "L'ultimo giorno coperto da una fattura Amazon.", da: "i PDF delle fatture", come: "Fine periodo più recente.", perche: "Da qui vengono fatturato, rotte pagate e rimborso carburante." } });
  metti({ id: "forecast", gruppo: S, file: "Rotte previste da Amazon (file forecast, data dell'ultimo caricamento)", ogni: "settimana", finoA: g(fcFile?._max.caricatoIl), tolleranza: 10, chi: "tu", href: "/fatture-amazon/forecast", dove: `${percorsoMenu("/fatture-amazon/forecast")}${fc?._max.data ? ` (previsioni fino al ${g(fc._max.data)!.split("-").reverse().join("/")})` : ""}`,
    guida: { cosa: "Il giorno dell'ultimo file di forecast caricato.", da: "il file di forecast di Amazon", come: "Data dell'ultimo caricamento.", perche: "Dice le rotte previste e il giorno più pieno (rotta massima) delle prossime settimane." } });
  metti({ id: "portale-amazon", gruppo: S, file: "Portale Amazon: pacchi, rotte e fatture (giro del portale)", ogni: "giorno", finoA: portale?._max.data ?? null, dati: ["portale"], chi: "tu", href: "/portale-amazon", dove: `${percorsoMenu("/portale-amazon")} (preferito «FleetDSP – Giro portale»)`,
    guida: { cosa: "L'ultimo giorno con i pacchi del portale Amazon.", da: "il giro del portale Amazon", come: "Giorno più recente tra i pacchi per station.", perche: "Dà i pacchi del costo per pacco e i DNR dei driver; il portale tiene le rotte solo 92 giorni, quindi il giro va fatto ogni giorno." } });
  metti({ id: "mandato-gls", gruppo: S, file: "Mandato GLS E3 (E3_AL_ggmmaa.txt): rotte e volumi di GLS", ogni: "giorno", finoA: mandati?._max.data ?? null, dati: ["mandati-gls"], casella: "MANDATO", chi: "tu", href: "/gls/file#manca", dove: percorsoMenu("/gls/file"),
    guida: { cosa: "L'ultimo giorno dei mandati GLS caricati.", da: `il file di testo del mandato: ${QUANDO_MANDATO}`, come: "Ultimo giorno con una riga del mandato. Quali giorni mancano in mezzo si vede in «Carica i file GLS».", perche: "Dai mandati vengono le rotte di GLS: senza, il costo per rotta di GLS non si può dire." } });
  // i file del giorno di GLS, uno per uno: stesse caselle e stesse regole di «Carica i file GLS» (il mandato ha la sua riga qui sopra)
  for (const t of CASELLE_GLS["file-gls"]) metti({ id: `gls-${t.toLowerCase()}`, gruppo: S, file: `${NOME_TIPO[t]} di GLS`, ogni: "giorno", finoA: gls?.find((x) => x.tipo === t)?._max.al ?? null, dati: ["file-gls"], casella: t, chi: "tu", href: "/gls/file#manca", dove: percorsoMenu("/gls/file"),
    guida: { cosa: `${COSA_E[t][0].toUpperCase()}${COSA_E[t].slice(1)}.`, da: "i file caricati in «Carica i file GLS»", come: "L'ultimo giorno coperto da un file valido. Quali giorni mancano in mezzo si vede in «Carica i file GLS».", perche: "Serve al controllo giornaliero di GLS o alla giornata tipo dell'autista." } });
  metti({ id: "harmony", gruppo: S, file: "Harmony: rotte e km pagati (dal giro del portale, o ZIP a mano)", ogni: "settimana", finoA: harmony?._max.data ?? null, dati: ["harmony"], chi: "tu", href: "/portale-amazon#harmony", dove: percorsoMenu("/portale-amazon", "Rotte e km pagati"),
    guida: { cosa: "L'ultimo giorno con le rotte e i km pagati di Harmony.", da: "lo ZIP dell'«Esportazione settimanale» di Harmony, uno per station: lo scarica il giro del portale (in prova finché il titolare non lo accende), oppure si carica a mano", come: "Giorno più recente salvato, in qualsiasi station.", perche: "Dà rotte e km pagati da Amazon il giorno dopo, prima della fattura; il portale tiene solo le ultime 4-5 settimane." } });
  metti({ id: "q8", gruppo: M, file: "Gasolio Q8", ogni: "mese", finoA: q8?._max.giorno ?? null, dati: ["carburante"], chi: "tu", href: "/carburante-telepass/q8", dove: percorsoMenu("/carburante-telepass/q8"),
    guida: { cosa: "L'ultimo giorno con un rifornimento Q8 caricato.", da: "l'export del portale Q8", come: "Giorno più recente tra le transazioni.", perche: "È la spesa di carburante che si confronta con il rimborso di Amazon." } });
  metti({ id: "telepass", gruppo: M, file: "Telepass (file del mese)", ogni: "mese", finoA: tp ? mm(tp.anno, tp.mese) : null, dati: ["pedaggi"], chi: "tu", href: "/carburante-telepass/telepass", dove: percorsoMenu("/carburante-telepass/telepass"),
    guida: { cosa: "L'ultimo mese di Telepass elaborato.", da: "il file Telepass", come: "Mese più recente elaborato.", perche: "Pedaggi e parcheggi per station." } });
  metti({ id: "areac", gruppo: M, file: "Area C (scarico del portale Telepass, data dell'ultimo caricamento)", ogni: "quando serve", finoA: g(areaC?._max.caricatoIl), tolleranza: 90, chi: "tu", href: "/carburante-telepass/area-c", dove: percorsoMenu("/carburante-telepass/area-c"),
    guida: { cosa: "Il giorno dell'ultimo scarico Area C caricato.", da: "il portale Telepass", come: "Data dell'ultimo caricamento.", perche: "Serve al controllo delle targhe con l'Area C attiva." } });
  metti({ id: "telematica", gruppo: M, file: "Telematica dei furgoni", ogni: "giorno", finoA: tele?._max.giorno ?? null, dati: ["telematica"], chi: "da solo", href: "/telematica/mese#scarico", dove: "Si scarica da sola ogni notte",
    guida: { cosa: "L'ultimo giorno scaricato dalla telematica.", da: "i portali Targa e FlottaWeb", come: "Giorno più recente scaricato.", perche: "Se si ferma, mancano giornate, km e notti a casa." } });
  return r;
}

/**
 * Gli altri file che il sito riceve e che non hanno una scadenza decisa: si dice solo fino a dove arrivano. Stanno a parte da
 * `caricamenti()` perché li legge la sola pagina «Carica un file»: Cruscotto e Controlli non fanno una lettura in più e il loro
 * avviso dei dati mancanti non cambia. Una lettura per file, solo l'ultima data. Il gruppo è tra Persone, Soldi e Mezzi.
 */
export async function caricamentiSenzaScadenza(): Promise<Caricamento[]> {
  const [glsFc, lista, mappa, carte, rmpp, ztl, wind, censimento, dpi, tredicesime, riconsegne] = await Promise.all([
    prova(() => db.glsForecastGiorno.aggregate({ _max: { data: true } })),
    prova(async () => ({ il: await ultimaListaTarghe() })),
    prova(() => db.anagraficaImport.aggregate({ where: { tipo: "TELEPASS" }, _max: { eseguitoIl: true } })),
    prova(() => db.anagraficaImport.aggregate({ where: { tipo: "FUELCARD" }, _max: { eseguitoIl: true } })),
    prova(() => db.rmppRiga.aggregate({ _max: { mese: true } })),
    prova(() => db.ztlPermesso.aggregate({ _max: { caricatoIl: true } })),
    prova(() => db.sim.aggregate({ _max: { aggiornatoIl: true } })),
    // contano solo le righe con una risposta, come nella pagina del censimento (`ultimoCaricamento`)
    prova(() => db.simCensimento.aggregate({ where: { uso: { not: null } }, _max: { caricatoIl: true } })),
    prova(() => db.dpiInventario.aggregate({ _max: { data: true } })),
    prova(() => db.tredicesimaCedolino.aggregate({ _max: { anno: true } })),
    prova(() => db.riconsegnaPrevista.aggregate({ _max: { giorno: true } })),
  ]);
  const roma = (d: Date | null | undefined) => (d ? d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }) : null);
  const r: Caricamento[] = [];
  // `letto`: la risposta del database. null = lettura non riuscita: si dice che non si sa, non «mai caricato»
  const metti = ({ letto, ...x }: Omit<Caricamento, "stato" | "senzaScadenza" | "nonLetto"> & { letto: unknown }) => r.push({ ...x, stato: "ok", senzaScadenza: true, ...(letto === null ? { nonLetto: true as const } : {}) });
  metti({ letto: glsFc, id: "gls-forecast_gls", gruppo: "Soldi", file: NOME_TIPO.FORECAST_GLS, ogni: "quando GLS lo manda", finoA: glsFc?._max.data ?? null, chi: "tu", href: "/gls/file", dove: percorsoMenu("/gls/file"),
    guida: { cosa: `${COSA_E.FORECAST_GLS[0].toUpperCase()}${COSA_E.FORECAST_GLS.slice(1)}.`, da: "i file caricati in «Carica i file GLS»", come: "L'ultimo giorno coperto da un file valido.", perche: "È la previsione dei pacchi con cui si confronta il controllo giornaliero." } });
  metti({ letto: lista, id: "lista-targhe", gruppo: "Mezzi", file: "Lista Targhe (data dell'ultima letta)", ogni: "quando cambia", finoA: roma(lista?.il), chi: "tu", href: "/vehicles/aggiorna", dove: percorsoMenu("/vehicles/aggiorna"),
    guida: { cosa: "Il giorno dell'ultima Lista Targhe applicata al sito.", da: "il registro delle attività: gli aggiornamenti fatti dalla pagina e quelli fatti dalla sessione", come: "L'anteprima da sola non conta.", perche: "Da qui vengono station, contratti e uscite dei furgoni." } });
  metti({ letto: mappa, id: "mappa-telepass", gruppo: "Mezzi", file: "Mappa dei dispositivi Telepass (data dell'ultimo caricamento)", ogni: "quando cambia", finoA: roma(mappa?._max.eseguitoIl), chi: "tu", href: "/carburante-telepass/anagrafiche", dove: percorsoMenu("/carburante-telepass/anagrafiche"),
    guida: { cosa: "Il giorno dell'ultima mappa Telepass caricata.", da: "il file «TBusiness_carica_veicoli»", perche: "Dice in che station è ogni dispositivo: senza, le spese Telepass restano senza station." } });
  metti({ letto: carte, id: "censimento-fuel-card", gruppo: "Mezzi", file: "Censimento delle fuel card (data dell'ultimo caricamento)", ogni: "quando cambia", finoA: roma(carte?._max.eseguitoIl), chi: "tu", href: "/carburante-telepass/anagrafiche", dove: percorsoMenu("/carburante-telepass/anagrafiche"),
    guida: { cosa: "Il giorno dell'ultimo censimento delle carte Q8 caricato.", da: "il file del censimento, foglio Carte Q8 Flotte", perche: "Dice in che station è ogni carta: senza, i rifornimenti restano senza station." } });
  metti({ letto: rmpp, id: "rmpp", gruppo: "Mezzi", file: "RMPP (mancati pagamenti di pedaggio)", ogni: "mese, se ce ne sono", finoA: rmpp?._max.mese ?? null, chi: "tu", href: "/carburante-telepass/telepass", dove: percorsoMenu("/carburante-telepass/telepass"),
    guida: { cosa: "L'ultimo mese con un file RMPP caricato.", da: "il file «RMPP_<MESE>_<AA>»", perche: "I pedaggi non pagati si aggiungono a quelli del mese." } });
  metti({ letto: ztl, id: "ztl", gruppo: "Mezzi", file: "Permessi ZTL di Rimini e Cesena (data dell'ultimo caricamento)", ogni: "quando cambia", finoA: roma(ztl?._max.caricatoIl), chi: "tu", href: "/carburante-telepass/telepass", dove: percorsoMenu("/carburante-telepass/telepass"),
    guida: { cosa: "Il giorno dell'ultimo file dei permessi caricato.", da: "il file «TARGHE_ZTL_RIMINI_CESENA»", perche: "Serve al foglio delle ZTL nell'Excel del Telepass e ai costi di fine mese." } });
  metti({ letto: wind, id: "wind", gruppo: "Mezzi", file: "File Wind e file delle station (data dell'ultimo caricamento)", ogni: "mese", finoA: roma(wind?._max.aggiornatoIl), chi: "tu", href: "/telefoni#carica", dove: percorsoMenu("/telefoni"),
    guida: { cosa: "Il giorno dell'ultimo caricamento di telefoni e SIM.", da: "il file Wind del mese e i file delle station, caricati insieme", perche: "Dice quali SIM e telefoni paghiamo e dove sono." } });
  metti({ letto: censimento, id: "censimento-sim", gruppo: "Mezzi", file: "Censimento SIM compilato (data dell'ultimo caricamento)", ogni: "6 mesi", finoA: roma(censimento?._max.caricatoIl), chi: "tu", href: "/telefoni/censimento", dove: percorsoMenu("/telefoni", "Censimento SIM"),
    guida: { cosa: "Il giorno dell'ultimo file del censimento ricaricato.", da: "il file compilato dalle station su SharePoint", perche: "Dice a chi è ogni SIM. La scadenza del giro è nella pagina del censimento." } });
  metti({ letto: riconsegne, id: "riconsegne", gruppo: "Mezzi", file: "Piano dei furgoni da restituire (ultimo giorno previsto)", ogni: "quando arriva", finoA: riconsegne?._max.giorno ?? null, chi: "sessione", href: "/vehicles/riconsegne", dove: "Lo dai a Claude in sessione: lo mette nel sito e ti dice cosa non torna nei totali",
    guida: { cosa: "L'ultimo giorno del piano dei furgoni da restituire che è nel sito.", da: "il messaggio di chi segue i mezzi", perche: "Dice quanti furgoni tornano ogni giorno a ogni noleggiatore." } });
  metti({ letto: dpi, id: "dpi", gruppo: "Persone", file: "Form di inventario di divise e DPI (data dell'ultimo form)", ogni: "mese", finoA: dpi?._max.data ?? null, chi: "tu", href: "/divise-dpi#carica", dove: percorsoMenu("/divise-dpi"),
    guida: { cosa: "Il giorno dell'ultimo inventario compilato da una station.", da: "l'export di Microsoft Forms", perche: "La giacenza di ogni station è il suo ultimo form." } });
  metti({ letto: tredicesime, id: "tredicesime", gruppo: "Persone", file: "Tredicesime (PDF unico, in uno zip)", ogni: "anno", finoA: tredicesime?._max.anno ? `${tredicesime._max.anno}-12` : null, chi: "sessione", href: "/personale-buste/tredicesime", dove: "Le dai a Claude in sessione: ti rende un PDF per station, senza la tua busta",
    guida: { cosa: "L'ultimo dicembre con le tredicesime nel sito.", da: "il PDF delle tredicesime", perche: "Dice chi l'ha ricevuta e se i mesi pagati tornano." } });
  return r;
}
