import "server-only";
import { db } from "@/lib/db";
import { unstable_cache as cacheCpp } from "next/cache";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { contoEconomico } from "@/lib/conto/dati";
import { caricaCostoPerRotta } from "@/lib/personale/costoRotta";
import { costoPerPaccoStazione, type RigaCpp, type Voce, type VolumeDriverGiorno, type VolumeStazioneGiorno } from "@/lib/costo-pacco/calcolo";
import { intervalloPeriodo, settimanaAmazon, type TipoPeriodo } from "@/lib/costo-pacco/periods";
import { contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { apriAnno } from "@/domain/annoDaAprire";
import { controlliQualita } from "@/lib/costo-pacco/qualita";
import { tariffeDaAdit, type VoceAdit } from "@/domain/costi/adit";
import { kmPagatiPerRotta } from "@/domain/fatture/kmRotta";
import { accorpaDriver, accorpaVolumi, costoPerPaccoDriverMesi, costoStdPersone, riepilogoMese, dnrInSalita, driverPerCf, proposteCollegamento, vociCostoDaConto, vociRicavo, type Persona } from "@/domain/costoPacco/voci";

/** Primo e ultimo giorno con dati del portale. */
export async function copertura(): Promise<{ da: string; a: string } | null> {
  const r = await db.volumeStazioneGiorno.aggregate({ _min: { data: true }, _max: { data: true } });
  return r._min.data && r._max.data ? { da: r._min.data, a: r._max.data } : null;
}

export async function ultimoImport() {
  return db.portaleImport.findFirst({ where: { completato: true }, orderBy: { creatoIl: "desc" }, select: { creatoIl: true, periodoDa: true, periodoA: true, nomeFile: true } });
}

/** Volumi per station e giorno dal portale, accorpati per DS (DLZ3 → DLZ2, DVN5/DVN6 → DVN1). */
export async function volumiStazione(da: string, a: string): Promise<VolumeStazioneGiorno[]> {
  const v = await db.volumeStazioneGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, spediti: true, consegnati: true, dnr: true, rotteCompletate: true, rts: true } });
  return accorpaVolumi(v.map((r) => ({ data: r.data, stazione: r.stazione, spediti: r.spediti, consegnati: r.consegnati, dnr: r.dnr, rotte: r.rotteCompletate, rts: r.rts })));
}

export async function volumiDriver(da: string, a: string): Promise<VolumeDriverGiorno[]> {
  const v = await db.volumeDriverGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, transporterId: true, spediti: true, consegnati: true, dnr: true } });
  return accorpaDriver(v);
}

const meseDi = (d: string) => d.slice(0, 7);

/** Voci di costo del periodo: le voci del Conto economico per DS e mese (stessa funzione di Cruscotto e Conto economico). */
export async function caricaVociCosto(da: string, a: string) {
  const conto = await contoEconomico(meseDi(da), meseDi(a));
  return vociCostoDaConto(conto, da, a);
}

/**
 * Voci di ricavo del periodo: imponibile delle righe di fattura Amazon per DS e giorno. Gli incentivi Peak (titolare 16/12/2026)
 * come nel Conto economico: il pagato si sposta dalla domenica ai giorni della settimana servita, il non ancora pagato entra
 * come stima solo nei giorni che hanno già righe di fattura (src/domain/incentivi/vista.ts, correzioniRicavi).
 */
export async function caricaVociRicavo(da: string, a: string): Promise<Voce[]> {
  const [r, inc] = await Promise.all([
    db.amazonInvoiceLine.groupBy({ by: ["ds", "data"], where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T23:59:59Z`) } }, _sum: { avere: true } }),
    import("@/lib/incentivi/ricavi").then((m) => m.correzioniIncentivi()),
  ]);
  const righe = r.map((x) => ({ ds: x.ds, data: x.data.toISOString().slice(0, 10), avere: Number(x._sum.avere ?? 0) }));
  const fatturati = new Set(righe.map((x) => `${dsAmazon(x.ds)}|${x.data}`));
  for (const c of inc) {
    if (c.data < da || c.data > a) continue;
    if (c.tipo === "stima" && !fatturati.has(`${c.ds}|${c.data}`)) continue;
    righe.push({ ds: c.ds, data: c.data, avere: c.importo });
  }
  return vociRicavo(righe);
}

/**
 * Rotte fatturate per DS e giorno (stessa regola di Fatturato: next day tutte, same day A più il maggiore tra B e C) e
 * ultimo giorno con rotte in fattura per DS. Le rotte del costo per pacco sono queste, non quelle del portale (titolare).
 */
export async function rotteFatturateGiorno(da: string, a: string) {
  const righe = await db.amazonInvoiceLine.findMany({ where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T23:59:59Z`) }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }] }, select: { ds: true, data: true, classe: true, quantita: true } });
  const per = new Map<string, { ds: string; classe: string; quantita: number; data: string }[]>();
  const fino: Record<string, string> = {};
  for (const r of righe) {
    const ds = dsAmazon(r.ds), d = r.data.toISOString().slice(0, 10), k = `${ds}|${d}`;
    (per.get(k) ?? per.set(k, []).get(k)!).push({ ds, classe: r.classe, quantita: r.quantita, data: d });
    if (!fino[ds] || d > fino[ds]) fino[ds] = d;
  }
  return { perGiorno: new Map([...per].map(([k, l]) => [k, contaRotte(l)])), fino };
}

export type VistaStazioni = { righe: (RigaCpp & { costiCompleti: boolean; rotteComplete: boolean })[]; copertura: { da: string; a: string }; mesiSenzaPersonale: string[]; /** creatoIl in ISO: la vista sta in cache (JSON) */ ultimo: { creatoIl: string; periodoDa: string; periodoA: string; nomeFile: string } | null; rotteFino: Record<string, string> };

/** Costo, ricavo e margine per pacco per DS e periodo, dal primo all'ultimo giorno coperto dal portale nel range. */
async function vistaStazioniCalcolo(tipo: TipoPeriodo, da: string, a: string): Promise<VistaStazioni | null> {
  const cop = await copertura();
  if (!cop) return null;
  const d1 = da > cop.da ? da : cop.da, d2 = a < cop.a ? a : cop.a;
  const [portale, costi, ricavi, ultimo, rotte] = await Promise.all([volumiStazione(d1, d2), caricaVociCosto(d1, d2), caricaVociRicavo(d1, d2), ultimoImport(), rotteFatturateGiorno(d1, d2)]);
  // rotte = rotte fatturate dello stesso giorno e DS (non quelle del portale)
  const volumi = portale.map((v) => ({ ...v, rotte: rotte.perGiorno.get(`${v.stazione}|${v.data}`) ?? 0 }));
  const righe = costoPerPaccoStazione({ volumi, costi: costi.voci, ricavi, tipo, copertura: cop });
  const senza = new Set(costi.mesiSenzaPersonale);
  const minFino = Object.values(rotte.fino).sort()[0] ?? "";
  return {
    righe: righe.map((r) => {
      const { da: x, a: y } = intervalloPeriodo(r.periodo, tipo);
      const fino = r.stazione === "TOTALE" ? minFino : rotte.fino[r.stazione] ?? "";
      const fatt = !!fino && y <= fino;
      // fatture non ancora arrivate fino alla fine del periodo: rotte e ricavi sarebbero troppo bassi, non si mostrano
      return { ...r, costiCompleti: !senza.has(meseDi(x)) && !senza.has(meseDi(y)), rotteComplete: fatt, pacchiPerRotta: fatt ? r.pacchiPerRotta : null, ricavoPerPacco: fatt ? r.ricavoPerPacco : null, marginePerPacco: fatt ? r.marginePerPacco : null };
    }),
    copertura: cop, mesiSenzaPersonale: costi.mesiSenzaPersonale, ultimo: ultimo ? { ...ultimo, creatoIl: ultimo.creatoIl.toISOString() } : null, rotteFino: rotte.fino,
  };
}

/** Persone del sito a cui collegare i driver Amazon: SIC dalle buste (codice busta), STD dal file dell'agenzia (matricola). */
export async function personeCollegabili(): Promise<Persona[]> {
  const [sic, std] = await Promise.all([
    db.bustaCostoPersona.findMany({ where: { gruppo: "SIC" }, distinct: ["codice"], orderBy: { meseBusta: "desc" }, select: { codice: true, nome: true, station: true } }),
    db.stdContratto.findMany({ distinct: ["matricola"], orderBy: { versione: "desc" }, select: { matricola: true, cognome: true, nome: true, station: true } }),
  ]);
  return [
    ...sic.filter((p) => p.nome).map((p) => ({ chiave: `SIC:${p.codice}`, nome: p.nome, station: p.station })),
    ...std.map((p) => ({ chiave: `STD:${p.matricola}`, nome: `${p.cognome} ${p.nome}`, station: p.station ?? undefined })),
  ];
}

/** Collega in automatico i driver Amazon ancora senza persona (stesso nome, una sola persona). Restituisce quanti ne ha collegati. */
export async function collegaAutomatico(): Promise<number> {
  const [liberi, persone] = await Promise.all([db.transporterAmazon.findMany({ where: { persona: null }, select: { transporterId: true, nomeAmazon: true } }), personeCollegabili()]);
  const prop = proposteCollegamento(liberi.map((t) => ({ transporterId: t.transporterId, nome: t.nomeAmazon })), persone);
  for (const [id, p] of prop) await db.transporterAmazon.update({ where: { transporterId: id }, data: { persona: p.chiave, nomePersona: p.nome, metodo: "auto" } });
  return prop.size;
}

/** Costo per pacco per driver (solo super admin): pacchi, DNR, costo della persona (SIC collegati) e quota di furgoni e spese. */
async function vistaDriverCalcolo(tipo: TipoPeriodo, da: string, a: string) {
  const cop = await copertura();
  if (!cop) return null;
  const d1 = da > cop.da ? da : cop.da, d2 = a < cop.a ? a : cop.a;
  const [volumi, vd, costi, trasp, rotta] = await Promise.all([
    volumiStazione(d1, d2), volumiDriver(d1, d2),
    contoEconomico(meseDi(d1), meseDi(d2)).then((c) => vociCostoDaConto(c, d1, d2, ["mezzi", "carburante", "pedaggi", "parcheggi", "altri"]).voci),
    db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true, persona: true, nomePersona: true } }),
    caricaCostoPerRotta(),
  ]);
  // costo della persona → voce diretta sul suo driver Amazon (una persona con più ID: va sul primo)
  const idPerPersona = new Map<string, string>();
  for (const t of trasp) if (t.persona && !idPerPersona.has(t.persona)) idPerPersona.set(t.persona, t.transporterId);
  const dirette: Voce[] = [];
  for (const r of rotta.righe) {
    const id = idPerPersona.get(`SIC:${r.matr}`);
    if (!id || !r.costo) continue;
    const { da: m1, a: m2 } = intervalloPeriodo(r.mese, "mese");
    if (m2 < d1 || m1 > d2) continue;
    dirette.push({ categoria: "personale", da: m1, a: m2, importo: r.costo, transporterId: id });
  }
  const fonte = new Map<string, string>();
  for (const v of dirette) fonte.set(v.transporterId!, "SIC");
  // STD: costo fatturato da Adecco (ADIT) per persona e mese, o ore del Report Adecco × tariffe (costoStdPersone)
  const std = await costiStdPersone(meseDi(d1), meseDi(d2));
  const idPerCf = driverPerCf(std.map((x) => ({ cf: x.cf, nome: x.nome })), trasp.filter((t) => !t.persona?.startsWith("SIC:")).map((t) => ({ transporterId: t.transporterId, nomi: [t.nomeAmazon, t.nomePersona ?? ""].filter(Boolean) })));
  for (const x of std) {
    const id = idPerCf.get(x.cf);
    if (!id || fonte.get(id) === "SIC") continue;
    const { da: m1, a: m2 } = intervalloPeriodo(x.mese, "mese");
    dirette.push({ categoria: "personale", da: m1, a: m2, importo: x.costo, transporterId: id });
    fonte.set(id, fonte.get(id)?.startsWith("STD") && fonte.get(id) !== `STD ${x.fonte}` ? "STD fattura e ore" : `STD ${x.fonte}`);
  }
  const righe = costoPerPaccoDriverMesi({ volumi, volumiDriver: vd, costi: [...costi, ...dirette], tipo });
  const info = new Map(trasp.map((t) => [t.transporterId, t]));
  return { righe: righe.map((r) => ({ ...r, nome: info.get(r.transporterId)?.nomeAmazon ?? "", persona: info.get(r.transporterId)?.persona ?? null, conCosto: r.costoDiretto > 0, fonteCosto: r.costoDiretto > 0 ? fonte.get(r.transporterId) ?? null : null })), copertura: cop, mesiAdit: std.mesiFattura, mesiOre: std.mesiOre };
}

/** Costo dei somministrati per persona e mese: fattura ADIT dove c'è, altrimenti ore Adecco × tariffe dell'ADIT più recente. */
export async function costiStdPersone(meseDa: string, meseA: string) {
  const [adit, ore, ultimo] = await Promise.all([
    db.aditRiga.findMany({ where: { meseCompetenza: { gte: meseDa, lte: meseA } }, select: { meseCompetenza: true, cf: true, cognome: true, nome: true, costo: true } }),
    db.adeccoOreGiorno.groupBy({ by: ["mese", "cf", "nome"], where: { mese: { gte: meseDa, lte: meseA } }, _sum: { lavoro: true, straord: true, suppl: true } }),
    db.aditRiga.findFirst({ where: { residuo: false }, orderBy: { meseCompetenza: "desc" }, select: { meseCompetenza: true } }),
  ]);
  const righeT = ultimo ? await db.aditRiga.findMany({ where: { meseCompetenza: ultimo.meseCompetenza, residuo: false }, select: { voce: true, quantita: true, costo: true } }) : [];
  const tariffe = righeT.length ? tariffeDaAdit(righeT.map((r) => ({ voce: r.voce as VoceAdit, quantita: Number(r.quantita), costo: Number(r.costo) }))) : null;
  const x = costoStdPersone(
    adit.map((r) => ({ ...r, costo: Number(r.costo) })),
    ore.map((r) => ({ mese: r.mese, cf: r.cf, nome: r.nome, lavoro: r._sum.lavoro ?? 0, straord: r._sum.straord ?? 0, suppl: r._sum.suppl ?? 0 })),
    tariffe,
  );
  return Object.assign(x, { mesiFattura: [...new Set(x.filter((y) => y.fonte === "fattura").map((y) => y.mese))].sort(), mesiOre: [...new Set(x.filter((y) => y.fonte === "ore").map((y) => y.mese))].sort() });
}

/** Controlli di qualità del kit sui dati del portale (codici originali, prima dell'accorpamento). */
async function qualitaCalcolo(da: string, a: string) {
  const [st, dr, collegati] = await Promise.all([
    db.volumeStazioneGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, spediti: true, consegnati: true, dnr: true, rotteCompletate: true, rts: true } }),
    db.volumeDriverGiorno.findMany({ where: { data: { gte: da, lte: a } }, select: { data: true, stazione: true, transporterId: true, spediti: true, consegnati: true, dnr: true } }),
    db.transporterAmazon.findMany({ where: { persona: { not: null } }, select: { transporterId: true } }),
  ]);
  const volumi = st.map((r) => ({ data: r.data, stazione: r.stazione, spediti: r.spediti, consegnati: r.consegnati, dnr: r.dnr, rotte: r.rotteCompletate, rts: r.rts }));
  return { volumi, anomalie: controlliQualita({ volumi, volumiDriver: dr, periodo: { da, a }, driverCollegati: new Set(collegati.map((c) => c.transporterId)) }) };
}

/** Driver con DNR in salita (regola in src/domain/costoPacco/voci.ts), con il nome del portale. Solo super admin. */
export async function driverDnrInSalita() {
  const cop = await copertura();
  if (!cop) return null;
  // le somme per driver e station le fa il database (due finestre: le ultime 4 settimane e le 8 prima): al sito arrivano
  // poche centinaia di totali invece di decine di migliaia di righe giornaliere. Stessa regola, stesso risultato
  // (DLZ3 dentro DLZ2, DVN5 e DVN6 dentro DVN1, come accorpaDriver).
  const g = (n: number) => new Date(Date.parse(`${cop.a}T00:00:00Z`) - n * 864e5).toISOString().slice(0, 10);
  const r2 = g(14), r1 = g(14 + 27), p1 = g(14 + 27 + 56);
  const somme = (da: string, a: string) => db.volumeDriverGiorno.groupBy({ by: ["transporterId", "stazione"], where: { data: { gte: da, lte: a } }, _sum: { consegnati: true, dnr: true } });
  const vicino = new Date(Date.parse(`${r1}T00:00:00Z`) - 864e5).toISOString().slice(0, 10);
  const [rec, pri, trasp] = await Promise.all([somme(r1, r2), somme(p1, vicino), db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true } })]);
  const righe = [
    ...rec.map((x) => ({ data: r1, stazione: dsAmazon(x.stazione), transporterId: x.transporterId, consegnati: x._sum.consegnati ?? 0, dnr: x._sum.dnr ?? 0 })),
    ...pri.map((x) => ({ data: p1, stazione: dsAmazon(x.stazione), transporterId: x.transporterId, consegnati: x._sum.consegnati ?? 0, dnr: x._sum.dnr ?? 0 })),
  ];
  const nomi = new Map(trasp.map((t) => [t.transporterId, t.nomeAmazon]));
  return { fine: cop.a, driver: dnrInSalita(righe, cop.a).map((d) => ({ ...d, nome: nomi.get(d.transporterId) ?? "" })) };
}

/** Rotte in fattura (contaRotte, come in Fatturato) e rotte completate del portale, per DS e settimana Amazon. Solo per confronto. */
export async function rotteFatturaPortale(da: string, a: string) {
  const [fatt, vol] = await Promise.all([
    db.amazonInvoiceLine.findMany({ where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T23:59:59Z`) } }, select: { ds: true, data: true, classe: true, quantita: true } }),
    volumiStazione(da, a),
  ]);
  const per = new Map<string, { fattura: { ds: string; classe: string; quantita: number; data: string }[]; portale: number }>();
  const x = (k: string) => per.get(k) ?? per.set(k, { fattura: [], portale: 0 }).get(k)!;
  for (const r of fatt) { const d = r.data.toISOString().slice(0, 10), ds = dsAmazon(r.ds); x(`${ds}|${settimanaAmazon(d).etichetta}`).fattura.push({ ds, classe: r.classe, quantita: r.quantita, data: d }); }
  for (const v of vol) x(`${v.stazione}|${settimanaAmazon(v.data).etichetta}`).portale += v.rotte;
  return [...per].map(([k, v]) => { const [ds, settimana] = k.split("|"); return { ds, settimana, fattura: contaRotte(v.fattura), portale: v.portale }; }).sort((p, q) => p.settimana.localeCompare(q.settimana) || p.ds.localeCompare(q.ds));
}

/**
 * Per il Cruscotto e le panoramiche: l'ultimo mese completo (pacchi, costi e fatture), totale DS e per DS. Finché l'anno nuovo
 * non ne ha uno vale l'anno prima (`vuoto` = l'anno ancora senza un mese completo: la pagina lo dice).
 */
export async function riassuntoCruscotto(oggi: string) {
  const { anno, dati, vuoto } = await apriAnno({ scelto: null, oggi, leggi: riassuntoAnno, buono: (d) => !!d?.mese });
  return dati && { ...dati, anno, vuoto };
}
/** Ultimo mese completo di un anno. In cache come il Cruscotto. */
async function riassuntoAnno(anno: string) {
  const { unstable_cache } = await import("next/cache");
  return unstable_cache(async () => {
    const v = await vistaStazioni("mese", `${anno}-01-01`, `${anno}-12-31`);
    if (!v) return null;
    const rm = riepilogoMese(v.righe);
    const base = { fineDati: v.copertura.a, ultimoImport: v.ultimo?.creatoIl ?? null };
    if (!rm) return { mese: null, totale: null, perDs: [], ytd: null, ytdPerDs: [], inclusi: [], inArrivo: null, ...base };
    return { mese: rm.mese, totale: rm.riga, perDs: rm.perDs, ytd: rm.ytd, ytdPerDs: rm.ytdPerDs, inclusi: rm.inclusi, inArrivo: rm.inArrivo, ...base };
  }, ["costo-pacco-cruscotto", anno, await versioneDati()], { revalidate: CACHE_MAX_SECONDI, tags: ["cruscotto"] })();
}

/** Km pagati da Amazon per rotta, per DS e mese (o giorno), dalle fatture. Pronta per quando il titolare la chiederà. */
export async function kmPagatiRotta(da: string, a: string, per: "giorno" | "mese" = "mese") {
  const righe = await db.amazonInvoiceLine.findMany({
    where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T23:59:59Z`) }, OR: [{ classe: { startsWith: "ND_" } }, { classe: { startsWith: "SD_" } }, { descrizione: { startsWith: "Fuel", mode: "insensitive" } }] },
    select: { ds: true, data: true, descrizione: true, classe: true, quantita: true, avere: true },
  });
  return kmPagatiPerRotta(righe.map((r) => ({ ...r, data: r.data.toISOString().slice(0, 10), avere: Number(r.avere) })), per === "mese" ? (d) => d.slice(0, 7) : (d) => d);
}

/**
 * Versione dei dati del costo per pacco: ultimo caricamento del portale, collegamenti dei driver, fatture e archivio
 * buste. Le viste si tengono in cache finché non cambia (e al massimo 10 minuti, per i costi del Conto economico che
 * dipendono da molte fonti). docs/ux-guida/PROMPT_velocita.md.
 */
async function versioneCpp(): Promise<string> {
  const [i, t, f] = await Promise.all([
    db.portaleImport.aggregate({ _count: { _all: true }, _max: { creatoIl: true } }),
    db.transporterAmazon.aggregate({ _max: { aggiornatoIl: true } }),
    db.amazonInvoiceLine.aggregate({ _count: { _all: true } }),
  ]);
  return `${i._count._all}|${i._max.creatoIl?.toISOString() ?? ""}|${t._max.aggiornatoIl?.toISOString() ?? ""}|${f._count._all}`;
}
const tenuta = <A extends unknown[], T>(nome: string, f: (...a: A) => Promise<T>) => async (...a: A): Promise<T> => {
  const v = await versioneCpp();
  return cacheCpp(() => f(...a), ["costo-pacco", nome, JSON.stringify(a), v, await versioneDati()], { revalidate: CACHE_MAX_SECONDI, tags: ["cruscotto", "costo-pacco"] })();
};
export const vistaStazioni = tenuta("stazioni", vistaStazioniCalcolo);
export const vistaDriver = tenuta("driver", vistaDriverCalcolo);
export const qualita = tenuta("qualita", qualitaCalcolo);
