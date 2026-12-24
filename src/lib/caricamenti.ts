import "server-only";
import { GIORNI_REGISTRO_FRESCO } from "@/domain/personale/certificati";
import { percorsoMenu } from "@/components/navModel";
import { db } from "@/lib/db";
import { oggiRoma } from "@/lib/compliance/dati";
import { statoCaricamento, type Livello, type Spiegazione } from "@/domain/semafori";

export type Caricamento = { id: string; gruppo: string; file: string; ogni: string; finoA: string | null; stato: Livello; chi: "tu" | "sessione" | "da solo"; href: string | null; dove: string; guida: Spiegazione };
const mm = (a: number, m: number) => `${a}-${String(m).padStart(2, "0")}`;
const g = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
const prova = async <T,>(f: () => Promise<T>): Promise<T | null> => { try { return await f(); } catch { return null; } };

/**
 * I file che entrano nel sito ogni mese o ogni settimana, con l'ultimo periodo coperto e dove si caricano.
 * Nessun dato nuovo: si legge l'ultimo periodo dalle tabelle che ogni caricamento riempie già.
 */
export async function caricamenti(): Promise<Caricamento[]> {
  const oggi = oggiRoma();
  const [certificati, busteSic, busteStd, scheda, organico, std, payroll, payrollGls, adit, cons, fatt, fc, fcFile, q8, tp, track, areaC, tele, cdl, mog, oreAdecco, fattNol, presenze, portale, harmony, mandati] = await Promise.all([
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
  ]);
  const r: Caricamento[] = [];
  const metti = (x: Omit<Caricamento, "stato"> & { tolleranza: number }) => { const { tolleranza, ...c } = x; r.push({ ...c, stato: statoCaricamento(c.finoA, oggi, tolleranza) }); };
  const P = "Persone", S = "Soldi", M = "Mezzi";
  metti({ id: "buste-sic", gruppo: P, file: "Buste paga SIC (PDF dei LUL, uno per station)", ogni: "mese", finoA: busteSic?._max.meseBusta ?? null, tolleranza: 45, chi: "sessione", href: "/personale-buste/archivio?vista=persone", dove: "Li dai a Claude in sessione: li legge, li archivia e ti rende i PDF ripuliti",
    guida: { cosa: "L'ultima busta dei dipendenti in archivio.", da: "l'Archivio buste", come: "Mese più recente tra i cedolini SIC.", perche: "Dalle buste vengono costi, ferie, controlli e le case per la telematica." } });
  metti({ id: "buste-std", gruppo: P, file: "Buste paga STD (PDF dell'agenzia)", ogni: "mese", finoA: busteStd?._max.meseBusta ?? null, tolleranza: 45, chi: "sessione", href: "/personale-buste/archivio?vista=persone", dove: "Li dai a Claude in sessione",
    guida: { cosa: "L'ultima busta dei somministrati in archivio.", da: "l'Archivio buste", come: "Mese più recente tra i cedolini STD.", perche: "Servono al costo per rotta degli STD e ai saldi di ferie e permessi." } });
  metti({ id: "leogruppo", gruppo: P, file: "Anagrafica HR \"LeogruppoCompleto\"", ogni: "mese", finoA: scheda?._max.versione ?? null, tolleranza: 45, chi: "tu", href: "/personale-buste/anagrafica", dove: percorsoMenu("/personale-buste/anagrafica"),
    guida: { cosa: "L'ultima versione dell'anagrafica completa del personale.", da: "il file HR che carichi tu", come: "Mese scritto nel nome del file.", perche: "È la scheda di ogni persona, visibile solo a te." } });
  metti({ id: "organico", gruppo: P, file: "Organico HR (attivi e cessati)", ogni: "mese", finoA: organico?._max.versione ?? null, tolleranza: 45, chi: "sessione", href: "/personale-buste?scheda=organico", dove: "Lo dai a Claude in sessione insieme alle buste",
    guida: { cosa: "L'ultima versione dell'organico usata per contare le persone attive.", da: "il file HR dell'organico", come: "Mese del file.", perche: "Lo usano il Cruscotto e i controlli incrociati." } });
  metti({ id: "std", gruppo: P, file: "Somministrati \"Query STD-SL\"", ogni: "mese", finoA: std?._max.versione ?? null, tolleranza: 45, chi: "tu", href: "/personale-buste?scheda=organico", dove: percorsoMenu("/personale-buste", "Somministrati STD"),
    guida: { cosa: "L'ultimo elenco dei contratti dei somministrati.", da: "il file dell'agenzia", come: "Data scritta nel nome del file.", perche: "Dice quanti STD ci sono, i contratti in scadenza e il costo orario." } });
  metti({ id: "certificati-malattia", gruppo: P, file: "Registro dei certificati di malattia", ogni: "settimana", finoA: certificati?._max.rilascioA ?? null, tolleranza: GIORNI_REGISTRO_FRESCO, chi: "tu", href: "/personale-assenze/certificati#carica", dove: percorsoMenu("/personale-assenze", "Certificati di malattia"),
    guida: { cosa: "L'ultimo giorno di rilascio dei certificati che il sito ha.", da: "il file «Malattie …» dell'azienda, di cui si salvano solo le righe delle nostre station", come: "Ultimo giorno di rilascio tra i file caricati.", perche: "Dice chi è assente oggi, cosa non è ancora in busta e rende certo il controllo della carenza." } });
  metti({ id: "presenze", gruppo: P, file: "Presenze (tracking SIC e STD, CSV Amazon, Zucchetti)", ogni: "settimana", finoA: presenze ? (presenze.giorno ? `${mm(presenze.anno, presenze.mese)}-${String(presenze.giorno).padStart(2, "0")}` : mm(presenze.anno, presenze.mese)) : null, tolleranza: 21, chi: "tu", href: "/presenze/archivio", dove: percorsoMenu("/presenze", "Archivio file"),
    guida: { cosa: "L'ultimo periodo coperto da un file di presenze caricato.", da: "i file di presenze caricati in Presenze (gli stessi che il Cruscotto elenca tra le novità)", come: "Mese più recente tra i file salvati; per i CSV Amazon il giorno.", perche: "Senza presenze aggiornate il Fine mese e il confronto con le buste restano indietro." } });
  metti({ id: "cdl", gruppo: P, file: "Anagrafica CDL (costo di ogni dipendente SIC)", ogni: "trimestre", finoA: cdl?._max.meseVersione ?? null, tolleranza: 92, chi: "tu", href: "/costi/parametri#anagrafica", dove: percorsoMenu("/costi/parametri", "Parametri e anagrafica → Anagrafica CDL"),
    guida: { cosa: "Il mese dell'ultima anagrafica CDL caricata.", da: "il file CDL di HR", come: "Mese della versione più recente; in ritardo quando ha più di 3 mesi, come l'avviso di Da fare.", perche: "Senza CDL aggiornata la stima del costo SIC usa costi vecchi." } });
  metti({ id: "fattura-europcar", gruppo: M, file: "Fattura del mese di Europcar (costo vero dei furgoni)", ogni: "mese", finoA: fattNol?._max.mese ?? null, tolleranza: 45, chi: "tu", href: "/vehicles/aggiorna", dove: percorsoMenu("/vehicles/aggiorna"),
    guida: { cosa: "L'ultimo mese con la fattura Europcar caricata come costo vero.", da: "il file \"EUROPCAR <MESE> <ANNO>.xlsx\"", come: "Mese più recente tra le fatture salvate; in ritardo dopo 45 giorni.", perche: "Nei mesi con la fattura, Cruscotto e Conto economico usano il costo fatturato invece dei canoni stimati." } });
  metti({ id: "ore-adecco", gruppo: S, file: "Report ore lavorate di Adecco (ore STD giorno per giorno)", ogni: "mese", finoA: oreAdecco?._max.mese ?? null, tolleranza: 45, chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultimo mese del Report ore lavorate di Adecco caricato.", da: "il file \"Report ore lavorate MM AAAA\" che arriva con l'ADIT", come: "Mese più recente nelle ore salvate; in ritardo dopo 45 giorni.", perche: "Serve al confronto tra ore pagate da Adecco e tracking (Presenze → Fine mese e Buste paga → Tracking)." } });
  metti({ id: "mog", gruppo: P, file: "File MOG dell'agenzia (contratti STD)", ogni: "mese", finoA: mog?._max.versione ?? null, tolleranza: 40, chi: "tu", href: "/costi/parametri#mog", dove: percorsoMenu("/costi/parametri", "Parametri e anagrafica → File MOG"),
    guida: { cosa: "La data dell'ultimo file MOG caricato.", da: "il file MOG dell'agenzia", come: "Data di chiusura del payroll scritta nel file; in ritardo dopo 40 giorni, come l'avviso di Da fare.", perche: "Serve alla stima degli STD e al training atteso in Rimborsi." } });
  metti({ id: "tracking", gruppo: P, file: "Tracking presenze", ogni: "mese", finoA: track?._max.mese ?? null, tolleranza: 45, chi: "da solo", href: "/presenze/fine-mese", dove: "Si salva da solo quando esegui Presenze → Fine mese",
    guida: { cosa: "L'ultimo mese di lavoro con le ore del tracking salvate.", da: "Presenze → Fine mese", come: "Mese più recente salvato.", perche: "Aggiorna i saldi di ferie e permessi prima che arrivi la busta." } });
  metti({ id: "payroll", gruppo: S, file: "Report \"Costi del personale PS\" (payroll Amazon)", ogni: "mese", finoA: payroll?._max.mesePaga ?? null, tolleranza: 60, chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultimo mese di payroll Amazon caricato.", da: "il report payroll", come: "Mese di paga più recente.", perche: "È il costo vero del personale: alimenta consuntivo, costo della malattia e costo per rotta." } });
  metti({ id: "payroll-gls", gruppo: S, file: "Report payroll, parte GLS", ogni: "mese", finoA: payrollGls?._max.mesePaga ?? null, tolleranza: 60, chi: "tu", href: "/costi/gls", dove: "È nello stesso file del payroll Amazon",
    guida: { cosa: "L'ultimo mese di payroll GLS caricato.", da: "lo stesso report payroll", come: "Mese di paga più recente.", perche: "Serve alla pagina Costi GLS." } });
  metti({ id: "adit", gruppo: S, file: "ADIT (fattura dell'agenzia)", ogni: "mese", finoA: adit?._max.meseFattura ?? null, tolleranza: 60, chi: "tu", href: "/costi/consuntivo", dove: percorsoMenu("/costi/consuntivo", "Consuntivo"),
    guida: { cosa: "L'ultima fattura dell'agenzia caricata.", da: "il file ADIT", come: "Mese di fattura più recente.", perche: "Dà le tariffe con cui si stima il costo degli STD." } });
  metti({ id: "consuntivo", gruppo: S, file: "Consuntivo contabile (\"FO PER VALERIO\")", ogni: "mese", finoA: cons ? mm(cons.anno, cons.mese) : null, tolleranza: 75, chi: "tu", href: "/fatture-amazon/rimborsi/consuntivo", dove: percorsoMenu("/fatture-amazon/rimborsi", "Carica consuntivo contabile"),
    guida: { cosa: "L'ultimo mese di contabilità caricato.", da: "il file della contabilità", come: "Mese più recente tra le righe salvate.", perche: "Il Cruscotto usa questi costi per personale e furgoni per rotta; dove manca usa una stima." } });
  metti({ id: "fatture", gruppo: S, file: "Fatture Amazon (PDF)", ogni: "settimana", finoA: g(fatt?._max.periodoA), tolleranza: 21, chi: "tu", href: "/fatture-amazon/importa", dove: percorsoMenu("/fatture-amazon/importa", "Importa PDF"),
    guida: { cosa: "L'ultimo giorno coperto da una fattura Amazon.", da: "i PDF delle fatture", come: "Fine periodo più recente.", perche: "Da qui vengono fatturato, rotte pagate e rimborso carburante." } });
  metti({ id: "forecast", gruppo: S, file: "Forecast Amazon (data dell'ultimo caricamento)", ogni: "settimana", finoA: g(fcFile?._max.caricatoIl), tolleranza: 10, chi: "tu", href: "/fatture-amazon/forecast", dove: `${percorsoMenu("/fatture-amazon/forecast")}${fc?._max.data ? ` (previsioni fino al ${g(fc._max.data)!.split("-").reverse().join("/")})` : ""}`,
    guida: { cosa: "Il giorno dell'ultimo file di forecast caricato.", da: "il file di forecast di Amazon", come: "Data dell'ultimo caricamento.", perche: "Dice le rotte previste e la rotta massima delle prossime settimane." } });
  metti({ id: "portale-amazon", gruppo: S, file: "Portale Amazon: pacchi, DNR, rotte e fatture (giro del portale)", ogni: "giorno", finoA: portale?._max.data ?? null, tolleranza: 14, chi: "tu", href: "/portale-amazon", dove: `${percorsoMenu("/portale-amazon")} (preferito «FleetDSP – Giro portale»)`,
    guida: { cosa: "L'ultimo giorno con i pacchi del portale Amazon.", da: "il giro del portale Amazon", come: "Giorno più recente tra i pacchi per station.", perche: "Dà i pacchi del costo per pacco e i DNR dei driver; il portale tiene le rotte solo 92 giorni, quindi il giro va fatto ogni giorno." } });
  metti({ id: "mandato-gls", gruppo: S, file: "Mandato GLS E3 (E3_AL_ggmmaa.txt): rotte e volumi di GLS", ogni: "mese", finoA: mandati?._max.data ?? null, tolleranza: 45, chi: "tu", href: "/costi/gls/mandati", dove: percorsoMenu("/costi/gls/mandati"),
    guida: { cosa: "L'ultimo giorno dei mandati GLS caricati.", da: "il file di testo del mandato che GLS emette ogni mese (e riemette durante il mese)", come: "Ultimo giorno con una riga del mandato; in ritardo dopo 45 giorni.", perche: "Dai mandati vengono le rotte di GLS: senza, il costo per rotta di GLS non si può dire." } });
  metti({ id: "harmony", gruppo: S, file: "Harmony: rotte e km pagati (dal giro del portale, o ZIP a mano)", ogni: "settimana", finoA: harmony?._max.data ?? null, tolleranza: 10, chi: "tu", href: "/portale-amazon#harmony", dove: percorsoMenu("/portale-amazon", "Rotte e km pagati"),
    guida: { cosa: "L'ultimo giorno con le rotte e i km pagati di Harmony.", da: "lo ZIP dell'«Esportazione settimanale» di Harmony, uno per station: lo scarica il giro del portale (in prova finché il titolare non lo accende), oppure si carica a mano", come: "Giorno più recente salvato, in qualsiasi station.", perche: "Dà rotte e km pagati da Amazon il giorno dopo, prima della fattura; il portale tiene solo le ultime 4-5 settimane." } });
  metti({ id: "q8", gruppo: M, file: "Carburante Q8 (export)", ogni: "mese", finoA: q8?._max.giorno ?? null, tolleranza: 40, chi: "tu", href: "/carburante-telepass/q8", dove: percorsoMenu("/carburante-telepass/q8"),
    guida: { cosa: "L'ultimo giorno con un rifornimento Q8 caricato.", da: "l'export del portale Q8", come: "Giorno più recente tra le transazioni.", perche: "È la spesa di carburante che si confronta con il rimborso di Amazon." } });
  metti({ id: "telepass", gruppo: M, file: "Telepass (file del mese)", ogni: "mese", finoA: tp ? mm(tp.anno, tp.mese) : null, tolleranza: 60, chi: "tu", href: "/carburante-telepass/telepass", dove: percorsoMenu("/carburante-telepass/telepass"),
    guida: { cosa: "L'ultimo mese di Telepass elaborato.", da: "il file Telepass", come: "Mese più recente elaborato.", perche: "Pedaggi e parcheggi per station." } });
  metti({ id: "areac", gruppo: M, file: "Area C (scarico del portale Telepass, data dell'ultimo caricamento)", ogni: "quando serve", finoA: g(areaC?._max.caricatoIl), tolleranza: 90, chi: "tu", href: "/carburante-telepass/area-c", dove: percorsoMenu("/carburante-telepass/area-c"),
    guida: { cosa: "Il giorno dell'ultimo scarico Area C caricato.", da: "il portale Telepass", come: "Data dell'ultimo caricamento.", perche: "Serve al controllo delle targhe con l'Area C attiva." } });
  metti({ id: "telematica", gruppo: M, file: "Telematica dei furgoni", ogni: "giorno", finoA: tele?._max.giorno ?? null, tolleranza: 3, chi: "da solo", href: "/telematica", dove: "Si scarica da sola ogni notte",
    guida: { cosa: "L'ultimo giorno scaricato dalla telematica.", da: "i portali Targa e FlottaWeb", come: "Giorno più recente scaricato.", perche: "Se si ferma, mancano giornate, km e notti a casa." } });
  return r;
}
