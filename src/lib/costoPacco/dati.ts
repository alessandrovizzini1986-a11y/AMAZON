import "server-only";
import { db } from "@/lib/db";
import { contoEconomico } from "@/lib/conto/dati";
import { caricaCostoPerRotta } from "@/lib/personale/costoRotta";
import { costoPerPaccoStazione, type RigaCpp, type Voce, type VolumeDriverGiorno, type VolumeStazioneGiorno } from "@/lib/costo-pacco/calcolo";
import { intervalloPeriodo, settimanaAmazon, type TipoPeriodo } from "@/lib/costo-pacco/periods";
import { contaRotte, dsAmazon } from "@/domain/fatture/fatturato";
import { controlliQualita } from "@/lib/costo-pacco/qualita";
import { accorpaDriver, accorpaVolumi, costoPerPaccoDriverMesi, dnrInSalita, proposteCollegamento, vociCostoDaConto, vociRicavo, type Persona } from "@/domain/costoPacco/voci";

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

/** Voci di ricavo del periodo: imponibile delle righe di fattura Amazon per DS e giorno. */
export async function caricaVociRicavo(da: string, a: string): Promise<Voce[]> {
  const r = await db.amazonInvoiceLine.groupBy({ by: ["ds", "data"], where: { data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T23:59:59Z`) } }, _sum: { avere: true } });
  return vociRicavo(r.map((x) => ({ ds: x.ds, data: x.data.toISOString().slice(0, 10), avere: Number(x._sum.avere ?? 0) })));
}

export type VistaStazioni = { righe: (RigaCpp & { costiCompleti: boolean })[]; copertura: { da: string; a: string }; mesiSenzaPersonale: string[]; ultimo: Awaited<ReturnType<typeof ultimoImport>> };

/** Costo, ricavo e margine per pacco per DS e periodo, dal primo all'ultimo giorno coperto dal portale nel range. */
export async function vistaStazioni(tipo: TipoPeriodo, da: string, a: string): Promise<VistaStazioni | null> {
  const cop = await copertura();
  if (!cop) return null;
  const d1 = da > cop.da ? da : cop.da, d2 = a < cop.a ? a : cop.a;
  const [volumi, costi, ricavi, ultimo] = await Promise.all([volumiStazione(d1, d2), caricaVociCosto(d1, d2), caricaVociRicavo(d1, d2), ultimoImport()]);
  const righe = costoPerPaccoStazione({ volumi, costi: costi.voci, ricavi, tipo, copertura: cop });
  const senza = new Set(costi.mesiSenzaPersonale);
  return {
    righe: righe.map((r) => { const { da: x, a: y } = intervalloPeriodo(r.periodo, tipo); return { ...r, costiCompleti: !senza.has(meseDi(x)) && !senza.has(meseDi(y)) }; }),
    copertura: cop, mesiSenzaPersonale: costi.mesiSenzaPersonale, ultimo,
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
export async function vistaDriver(tipo: TipoPeriodo, da: string, a: string) {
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
  const righe = costoPerPaccoDriverMesi({ volumi, volumiDriver: vd, costi: [...costi, ...dirette], tipo });
  const info = new Map(trasp.map((t) => [t.transporterId, t]));
  const conCosto = new Set(dirette.map((v) => v.transporterId));
  return { righe: righe.map((r) => ({ ...r, nome: info.get(r.transporterId)?.nomeAmazon ?? "", persona: info.get(r.transporterId)?.persona ?? null, conCosto: conCosto.has(r.transporterId) })), copertura: cop };
}

/** Controlli di qualità del kit sui dati del portale (codici originali, prima dell'accorpamento). */
export async function qualita(da: string, a: string) {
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
  const da = new Date(Date.parse(`${cop.a}T00:00:00Z`) - 100 * 864e5).toISOString().slice(0, 10);
  const [righe, trasp] = await Promise.all([volumiDriver(da, cop.a), db.transporterAmazon.findMany({ select: { transporterId: true, nomeAmazon: true } })]);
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

/** Per il Cruscotto: ultimo mese completo (pacchi e costi) dell'anno, totale DS e per DS. In cache come il Cruscotto. */
export async function riassuntoCruscotto(anno: string) {
  const { unstable_cache } = await import("next/cache");
  return unstable_cache(async () => {
    const v = await vistaStazioni("mese", `${anno}-01-01`, `${anno}-12-31`);
    if (!v) return null;
    const buone = v.righe.filter((r) => r.completo && r.costiCompleti);
    const tot = buone.filter((r) => r.stazione === "TOTALE").at(-1);
    if (!tot) return { mese: null, totale: null, perDs: [], fineDati: v.copertura.a, ultimoImport: v.ultimo?.creatoIl.toISOString() ?? null };
    const anno$ = buone.filter((r) => r.stazione === "TOTALE").reduce((a, r) => ({ costo: a.costo + r.costo, ricavo: a.ricavo + r.ricavo, spediti: a.spediti + r.spediti }), { costo: 0, ricavo: 0, spediti: 0 });
    return {
      mese: tot.periodo, totale: tot, perDs: buone.filter((r) => r.periodo === tot.periodo && r.stazione !== "TOTALE" && r.stazione !== "NON_ALLOCATO"),
      anno: { cpp: anno$.spediti ? anno$.costo / anno$.spediti : null, ricavo: anno$.spediti ? anno$.ricavo / anno$.spediti : null },
      fineDati: v.copertura.a, ultimoImport: v.ultimo?.creatoIl.toISOString() ?? null,
    };
  }, ["costo-pacco-cruscotto", anno], { revalidate: 600, tags: ["cruscotto"] })();
}
