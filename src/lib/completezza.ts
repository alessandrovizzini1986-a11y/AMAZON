import "server-only";
import { db } from "@/lib/db";
import { getConfigStringArray } from "@/lib/config";
import { oggiRoma } from "@/lib/compliance/dati";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { STATION_ORDINE } from "@/lib/costi/stimaPersonale";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { versioneDati } from "@/lib/versioneDati";
import {
  CASELLE_GLS, DOMINI, DOMINIO, cellaFileGls, cellaGiorni, cellaMese, giornoSpostato, meseDi, meseSpostato, responsabili, ultimoGiorno,
  type Cella, type IdDominio, type RigaRegistro,
} from "@/domain/completezza";

const prova = async <T,>(f: () => Promise<T>, vuoto: T): Promise<T> => { try { return await f(); } catch { return vuoto; } };
const pad = (n: number) => String(n).padStart(2, "0");
const DS = STATION_ORDINE, DS_GLS = [...STATION_ORDINE, "GLS"];

export type Registro = {
  oggi: string; mesi: string[]; mostrati: string[]; righe: RigaRegistro[];
  responsabili: Partial<Record<IdDominio, string>>;
  /** station senza dispositivi Telepass in nessuna elaborazione dell'anno: lì il pedaggio è zero vero, non un buco */
  senzaTelepass: string[];
  /** i dati che in questo momento non si sono letti: le loro righe non ci sono, e «ci sono tutti» non si può dire */
  nonLetti: IdDominio[];
};

/**
 * Registro di completezza: per ogni dato del sito, station e mese dell'anno, se c'è, se è atteso o se manca (regole in
 * src/domain/completezza.ts). Solo somme e massimi fatti dal database: al sito arrivano poche centinaia di righe.
 * Si tiene in cache finché non cambiano i dati (versioneDati), al massimo un'ora; letto a metà, solo tre minuti
 * (`tieniSeCompleto`): un errore passeggero non deve restare un'ora in tutte le pagine.
 */
export async function registroCompletezza(oggi = oggiRoma()): Promise<Registro> {
  const v = await versioneDati();
  return tieniSeCompleto(["completezza", "3", oggi, v], () => calcola(oggi), (r) => !r.nonLetti.length, ["completezza"]);
}

async function calcola(oggi: string): Promise<Registro> {
  const anno = Number(oggi.slice(0, 4)), meseOggi = meseDi(oggi);
  // tutto l'anno (per «manca dal …») più dicembre dell'anno prima, perché a gennaio servono i mesi dell'anno prima
  const primo = `${anno - 1}-12`;
  const mesi: string[] = [];
  // una lettura che non riesce non è un dato che manca: quei dati escono dal registro e lo si dice
  const nonLetti = new Set<IdDominio>();
  const leggi = async <T,>(domini: IdDominio[], f: () => Promise<T>, vuoto: T): Promise<T> => { try { return await f(); } catch { for (const d of domini) nonLetti.add(d); return vuoto; } };
  for (let m = primo; m <= meseOggi; m = meseSpostato(m, 1)) mesi.push(m);
  const [track, fileTrack, gls, buste, fatt, portale, q8, tp, tele, cons, adit, pay, resp, utentiPortale, harmony, incentivi, stagione, certificati, oreAdecco, fileGls] = await Promise.all([
    leggi(["presenze-sic", "presenze-std"], () => db.trackingPersonaMese.groupBy({ by: ["mese", "station", "gruppo"], where: { mese: { gte: primo } } }), []),
    leggi(["presenze-sic", "presenze-std"], () => db.presenzeFile.groupBy({ by: ["tipo", "station"], where: { anno, mese: Number(meseOggi.slice(5)), tipo: { in: ["TRACKING_SIC", "TRACKING_STD"] } } }), []),
    leggi(["presenze-gls"], () => db.stimaCosti.groupBy({ by: ["mese"], where: { popolazione: "GLS", mese: { gte: primo } } }), []),
    leggi(["buste-sic", "buste-std"], () => db.bustaCedolino.groupBy({ by: ["gruppo", "station", "meseBusta"], where: { meseBusta: { gte: primo } } }), []),
    leggi(["fatturato"], () => db.amazonInvoiceLine.groupBy({ by: ["anno", "mese", "ds"], where: { anno: { gte: anno - 1 } }, _max: { data: true } }), []),
    leggi(["portale"], () => db.$queryRaw<{ st: string; m: string; fino: string }[]>`select stazione as st, left(data, 7) as m, max(data) as fino from "VolumeStazioneGiorno" where data >= ${`${primo}-01`} group by 1, 2`, []),
    leggi(["carburante"], () => db.$queryRaw<{ st: string | null; m: string; fino: string }[]>`select station as st, left(giorno, 7) as m, max(giorno) as fino from "Q8Transazione" where giorno >= ${`${primo}-01`} group by 1, 2`, []),
    leggi(["pedaggi"], () => db.telepassRun.findMany({ where: { anno: { gte: anno - 1 } }, select: { anno: true, mese: true, totaliJson: true } }), []),
    leggi(["telematica"], () => db.telematicaScarico.findMany({ where: { giorno: { gte: `${primo}-01` } }, select: { giorno: true } }), []),
    leggi(["consuntivo"], () => db.consuntivoRiga.groupBy({ by: ["anno", "mese", "ds", "cdc"], where: { anno: { gte: anno - 1 } } }), []),
    leggi(["adit"], () => db.aditRiga.groupBy({ by: ["meseCompetenza"], where: { meseCompetenza: { gte: primo } } }), []),
    leggi(["payroll"], () => db.payrollRiga.groupBy({ by: ["mesePaga"], where: { mesePaga: { gte: primo } } }), []),
    prova(() => getConfigStringArray("completezza.responsabili"), [] as string[]),
    prova(() => getConfigStringArray("portale.utenti"), [] as string[]),
    leggi(["harmony"], () => db.$queryRaw<{ st: string; m: string; fino: string; da: string }[]>`select stazione as st, left(data, 7) as m, max(data) as fino, (select min(data) from "HarmonyGiorno" h where h.stazione = g.stazione) as da from "HarmonyGiorno" g where data >= ${`${primo}-01`} group by 1, 2`, []),
    // fatture «Incentivo stagionale»: la riga porta la domenica della settimana servita, che arriva fino al sabato dopo
    leggi(["incentivi"], () => db.$queryRaw<{ st: string; m: string; fino: Date }[]>`select l.ds as st, to_char(l.data + interval '6 day', 'YYYY-MM') as m, max(l.data + interval '6 day') as fino from "AmazonInvoiceLine" l where l.descrizione = 'Incentivo stagionale' and l.data >= ${new Date(`${primo}-01T00:00:00Z`)} group by 1, 2`, []),
    leggi(["incentivi"], async () => (await import("@/lib/incentivi/dati")).parametriStagione(), null),
    leggi(["certificati"], () => db.certificatiImport.findMany({ select: { rilascioDa: true, rilascioA: true } }), []),
    leggi(["ore-adecco"], () => db.adeccoOreGiorno.groupBy({ by: ["mese"], where: { mese: { gte: primo } } }), []),
    // le stesse caselle di «Carica i file GLS»
    leggi(["mandati-gls", "file-gls"], async () => (await import("@/lib/gls/file")).fileGlsDal(`${primo}-01`, oggi), null),
  ]);
  // primo mese con dati di ogni tipo (in assoluto): prima il sito non li raccoglieva
  const inizi = await leggi(DOMINI.map((d) => d.id), () => db.$queryRaw<{ k: string; m: string | null }[]>`
    select 'presenze-sic' as k, min(mese) as m from "TrackingPersonaMese" where gruppo = 'SIC'
    union all select 'presenze-std', min(mese) from "TrackingPersonaMese" where gruppo = 'STD'
    union all select 'presenze-gls', min(mese) from "StimaCosti" where popolazione = 'GLS'
    union all select 'buste-sic', min("meseBusta") from "BustaCedolino" where gruppo = 'SIC'
    union all select 'buste-std', min("meseBusta") from "BustaCedolino" where gruppo = 'STD'
    union all select 'portale', min(data) from "VolumeStazioneGiorno"
    union all select 'carburante', min(giorno) from "Q8Transazione"
    union all select 'pedaggi', min(anno * 100 + mese)::text from "TelepassRun"
    union all select 'telematica', min(giorno) from "TelematicaScarico"
    union all select 'consuntivo', min(anno * 100 + mese)::text from "ConsuntivoRiga"
    union all select 'adit', min("meseCompetenza") from "AditRiga"
    union all select 'ore-adecco', min(mese) from "AdeccoOreGiorno"
    union all select 'mandati-gls', min(data) from "MandatoRiga"
    union all select 'file-gls', min(dal) from "GlsFile" where stato = 'VALIDO' and tipo <> 'FORECAST_GLS'
    union all select 'payroll', min("mesePaga") from "PayrollRiga"
    union all select 'fatturato', min(anno * 100 + mese)::text from "AmazonInvoiceLine"
    union all select 'harmony', min(data) from "HarmonyGiorno"
    union all select 'certificati', min("rilascioDa") from "CertificatiImport"
    union all select 'incentivi', to_char(min(data), 'YYYY-MM-DD') from "AmazonInvoiceLine" where descrizione = 'Incentivo stagionale' and data >= '2026-10-01'`, []);
  const inizio = new Map(inizi.map((r) => [r.k, !r.m ? null : /^\d{6}$/.test(r.m) ? `${r.m.slice(0, 4)}-${r.m.slice(4)}` : r.m.slice(0, 7)]));

  const righe: RigaRegistro[] = [];
  const riga = (dominio: IdDominio, station: string, cella: (m: string) => Cella) => {
    const celle = Object.fromEntries(mesi.map((m) => [m, cella(m)]));
    const manca = mesi.filter((m) => celle[m].stato === "mancante");
    righe.push({ dominio, station, celle, mancaDal: manca[0] ?? null, mai: !inizio.get(dominio) });
  };
  const mese = (id: IdDominio, presenti: Set<string>, stations: string[], extra: (st: string, m: string) => { fileCaricato?: boolean } = () => ({})) => {
    for (const st of stations) riga(id, st, (m) => cellaMese(DOMINIO[id], m, oggi, presenti.has(`${st}|${m}`), { inizio: inizio.get(id), ...extra(st, m) }));
  };
  const giorni = (id: IdDominio, fino: Map<string, string>, stations: string[]) => {
    for (const st of stations) {
      // ultimo giorno con dati della station in assoluto: se è dopo il mese, il mese è chiuso
      const ultimo = [...fino].filter(([k]) => k.startsWith(`${st}|`)).map(([, d]) => d).sort().at(-1) ?? "";
      riga(id, st, (m) => cellaGiorni(DOMINIO[id], m, oggi, fino.get(`${st}|${m}`) ?? null, { inizio: inizio.get(id) ? `${inizio.get(id)}-01` : null, dopo: ultimo > ultimoGiorno(m) }));
    }
  };
  const massimo = (mappa: Map<string, string>, k: string, d: string) => { if (d > (mappa.get(k) ?? "")) mappa.set(k, d); };

  // presenze: il tracking del mese salvato con Fine mese; dal 20 del mese in corso conta anche il file già caricato in Presenze
  const tr = new Set(track.map((t) => `${t.station}|${t.mese}|${t.gruppo}`));
  const caricati = new Set(fileTrack.map((f) => `${f.station}|${f.tipo === "TRACKING_SIC" ? "SIC" : "STD"}`));
  for (const g of ["SIC", "STD"] as const) {
    const presenti = new Set([...tr].filter((k) => k.endsWith(`|${g}`)).map((k) => k.split("|").slice(0, 2).join("|")));
    mese(g === "SIC" ? "presenze-sic" : "presenze-std", presenti, DS, (st, m) => ({ fileCaricato: m === meseOggi && caricati.has(`${st}|${g}`) }));
  }
  // presenze GLS: si vedono dai costi GLS salvati nel mese dopo (la busta GLS si stima dalle presenze del mese prima)
  const ini = inizio.get("presenze-gls"); if (ini) inizio.set("presenze-gls", meseSpostato(ini, -1));
  mese("presenze-gls", new Set(gls.map((x) => `GLS|${meseSpostato(x.mese, -1)}`)), ["GLS"]);
  mese("buste-sic", new Set(buste.filter((b) => b.gruppo === "SIC").map((b) => `${b.station}|${b.meseBusta}`)), DS_GLS);
  mese("buste-std", new Set(buste.filter((b) => b.gruppo === "STD").map((b) => `${b.station}|${b.meseBusta}`)), DS);

  const fFatt = new Map<string, string>();
  for (const r of fatt) if (r._max.data) massimo(fFatt, `${dsAmazon(r.ds)}|${r.anno}-${pad(r.mese)}`, r._max.data.toISOString().slice(0, 10));
  giorni("fatturato", fFatt, DS);
  const fPort = new Map<string, string>();
  for (const r of portale) massimo(fPort, `${dsAmazon(r.st)}|${r.m}`, r.fino);
  giorni("portale", fPort, DS);
  // Harmony: solo le station con almeno un file, ognuna dal suo primo giorno (prima il sito non raccoglieva il dato)
  const fHar = new Map<string, string>(), daHar = new Map<string, string>();
  for (const r of harmony) { const st = dsAmazon(r.st); massimo(fHar, `${st}|${r.m}`, r.fino); if (!daHar.has(st) || r.da < daHar.get(st)!) daHar.set(st, r.da); }
  for (const st of DS.filter((x) => daHar.has(x))) {
    const ultimo = [...fHar].filter(([k]) => k.startsWith(`${st}|`)).map(([, d]) => d).sort().at(-1) ?? "";
    riga("harmony", st, (m) => cellaGiorni(DOMINIO.harmony, m, oggi, fHar.get(`${st}|${m}`) ?? null, { inizio: daHar.get(st)!, dopo: ultimo > ultimoGiorno(m) }));
  }
  // Incentivi Peak: solo i mesi del P2 e le DS con baseline; dopo la fine del P2 non si aspetta niente
  if (stagione) {
    const p2 = stagione.parametri.p2, dsBase = [...new Set(Object.keys(stagione.parametri.baseline).map((k) => k.split(" ")[0]))].filter((d) => DS.includes(d));
    const fInc = new Map<string, string>();
    for (const r of incentivi) massimo(fInc, `${dsAmazon(r.st)}|${r.m}`, r.fino.toISOString().slice(0, 10));
    for (const st of dsBase) {
      const ultimo = [...fInc].filter(([k]) => k.startsWith(`${st}|`)).map(([, d]) => d).sort().at(-1) ?? "";
      riga("incentivi", st, (m) => {
        if (`${m}-31` < p2.da || `${m}-01` > p2.a) return { stato: "prima", finoAl: null, scadenza: "", nota: "fuori dal periodo del Peak" };
        if (ultimo >= p2.a) return { stato: "ok", finoAl: ultimo, scadenza: "", nota: "c'è fino alla fine del P2" };
        return cellaGiorni(DOMINIO.incentivi, m, oggi, fInc.get(`${st}|${m}`) ?? null, { inizio: p2.da, dopo: ultimo > ultimoGiorno(m) });
      });
    }
  }
  const fQ8 = new Map<string, string>();
  // le carte GLS si chiamavano «GLS - CASTELMAGGIORE» a febbraio 2026: è sempre GLS
  for (const r of q8) if (r.st) massimo(fQ8, `${r.st.startsWith("GLS") ? "GLS" : r.st}|${r.m}`, r.fino);
  giorni("carburante", fQ8, DS_GLS);

  // Telepass: una station è nel mese se compare nell'elaborazione; chi non compare in nessuna elaborazione dell'anno non ha dispositivi
  const tpStation = new Set<string>(), tpMesi = new Set<string>();
  for (const r of tp) {
    const m = `${r.anno}-${pad(r.mese)}`;
    for (const st of Object.keys((r.totaliJson ?? {}) as Record<string, unknown>)) { tpStation.add(`${st}|${m}`); if (r.anno === anno) tpMesi.add(st); }
  }
  const senzaTelepass = DS_GLS.filter((st) => tp.some((r) => r.anno === anno) && !tpMesi.has(st));
  mese("pedaggi", tpStation, DS_GLS.filter((st) => !senzaTelepass.includes(st)));

  // telematica: fino all'ultimo giorno scaricato senza buchi dal 1° del mese
  const scaricati = new Set(tele.map((t) => t.giorno));
  const fTele = new Map<string, string>();
  for (const m of mesi) {
    let fino: string | null = null;
    for (let d = `${m}-01`; d <= ultimoGiorno(m) && scaricati.has(d); d = giornoSpostato(d, 1)) fino = d;
    if (fino) fTele.set(`tutte|${m}`, fino);
  }
  // un buco in mezzo non è una telematica ferma: `ha` dice se l'ultimo giorno dovuto c'è
  const ultimoTele = [...fTele.values()].sort().at(-1) ?? "", inizioTele = inizio.get("telematica");
  riga("telematica", "tutte", (m) => cellaGiorni(DOMINIO.telematica, m, oggi, fTele.get(`tutte|${m}`) ?? null, { inizio: inizioTele ? `${inizioTele}-01` : null, dopo: ultimoTele > ultimoGiorno(m), ha: scaricati }));

  // certificati di malattia: ogni file copre i certificati rilasciati tra il suo primo e il suo ultimo giorno
  const fCert = new Map<string, string>();
  for (const m of mesi) for (const f of certificati) if (f.rilascioDa <= ultimoGiorno(m) && f.rilascioA >= `${m}-01`) massimo(fCert, `tutte|${m}`, f.rilascioA > ultimoGiorno(m) ? ultimoGiorno(m) : f.rilascioA);
  if (certificati.length) giorni("certificati", fCert, ["tutte"]);

  mese("consuntivo", new Set(cons.map((c) => `${c.cdc === "5565" ? "GLS" : dsAmazon(c.ds)}|${c.anno}-${pad(c.mese)}`)), DS_GLS);
  mese("adit", new Set(adit.map((a) => `tutte|${a.meseCompetenza}`)), ["tutte"]);
  mese("ore-adecco", new Set(oreAdecco.map((a) => `tutte|${a.mese}`)), ["tutte"]);
  if (fileGls) for (const id of ["mandati-gls", "file-gls"] as const) riga(id, "GLS", (m) => cellaFileGls(m, oggi, fileGls.giorni, CASELLE_GLS[id], fileGls.festivi));
  mese("payroll", new Set(pay.map((p) => `tutte|${p.mesePaga}`)), ["tutte"]);

  // responsabili: nomi dalla configurazione; il giro del portale, se manca, è di chi è in portale.utenti (titolare: Sara)
  const nomi = responsabili(resp);
  if (!nomi.portale && utentiPortale.length) {
    const u = await prova(() => db.user.findMany({ where: { id: { in: utentiPortale } }, select: { firstName: true, lastName: true } }), []);
    if (u.length) nomi.portale = u.map((x) => `${x.firstName} ${x.lastName}`.trim()).join(", ");
  }
  righe.sort((a, b) => DOMINI.findIndex((d) => d.id === a.dominio) - DOMINI.findIndex((d) => d.id === b.dominio));
  return { oggi, mesi, mostrati: mesi.slice(-4), righe: righe.filter((x) => !nonLetti.has(x.dominio)), responsabili: nomi, senzaTelepass: nonLetti.has("pedaggi") ? [] : senzaTelepass, nonLetti: [...nonLetti] };
}
