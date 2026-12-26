/**
 * Carburante, km e fatturato per station in un mese, allineati al giorno delle fatture
 * (docs/fatture/PROMPT_carburante_km.md).
 *
 * Le fatture Amazon arrivano a settimane (domenica–sabato): a mese aperto si fermano, per esempio, al 21.
 * La spesa Q8 va confrontata fino allo stesso giorno, station per station, non fino a fine mese.
 * Importi IVA esclusa.
 */
import { amazonWeek } from "./parser";
import { contaRotte, dsAmazon, DS_FATTURATO } from "./fatturato";
import { isRotta } from "./classifica";

export type RigaFattura = { ds: string; data: string; classe: string; descrizione: string; quantita: number; avere: number };
export type Rifornimento = { ds: string; giorno: string; litri: number; euro: number };
export type GiornoTelematica = { ds: string; targa: string; giorno: string; km: number; litri: number; fermoSec: number };

const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r1 = (x: number) => Math.round(x * 10) / 10;
const div = (a: number, b: number) => (b ? a / b : null);
const D = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Riga di km riconosciuti (FuelAllowance): la quantità sono i km. Le "Modifiche - Carburante" contano nel rimborso ma non nei km. */
export const eKmPagati = (descrizione: string) => /^fuel ?allowance/i.test(descrizione.trim());
export const eRimborsoCarburante = (descrizione: string) => eKmPagati(descrizione) || /^modifiche - carburante/i.test(descrizione.trim());

/** Come mostrare il consumo: litri ogni 100 km o km con un litro. */
export type Unita = "l100" | "kml";
/** L/100 km → km/litro (e viceversa: la formula è la stessa). */
export const kmLitro = (l100: number | null) => (l100 ? r1(100 / l100) : null);

export const fineMese = (mese: string) => { const [a, m] = mese.split("-").map(Number); return iso(new Date(Date.UTC(a, m, 0))); };

/**
 * Giorno fino a cui il mese è fatturato per ogni DS: il sabato della settimana Amazon dell'ultima riga FuelAllowance
 * del mese (le fatture coprono settimane intere), al massimo l'ultimo del mese. null = nessuna fattura di carburante nel mese.
 */
export function taglioPerDs(righe: RigaFattura[], mese: string, dsList: string[] = DS_FATTURATO): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  const fine = fineMese(mese);
  for (const ds of dsList) {
    const ultimo = righe.filter((r) => dsAmazon(r.ds) === ds && r.data.startsWith(mese) && eKmPagati(r.descrizione)).reduce<string | null>((m, r) => (!m || r.data > m ? r.data : m), null);
    if (!ultimo) { out[ds] = null; continue; }
    const d = D(ultimo);
    d.setUTCDate(d.getUTCDate() + (6 - d.getUTCDay()));
    const sab = iso(d);
    out[ds] = sab < fine ? sab : fine;
  }
  return out;
}

export type Fatturato = { totale: number; rotte: number; nRotte: number; carburante: number; premi: number; rimborsi: number; cancellazioni: number; altro: number };

/** Gruppo della riga nel fatturato (dalla classe di classifica.ts). */
export function gruppoFatturato(classe: string): keyof Omit<Fatturato, "totale" | "nRotte"> {
  if (isRotta(classe)) return "rotte";
  if (classe === "EXTRA_CARBURANTE") return "carburante";
  if (classe === "EXTRA_PDR" || classe === "EXTRA_BONUS") return "premi";
  if (classe === "EXTRA_INCENTIVI") return "rimborsi"; // pedaggi, parcheggi, OTR e gli altri incentivi (non PDR)
  if (classe === "EXTRA_ABORT") return "cancellazioni";
  return "altro";
}

export type RigaStation = {
  ds: string;
  /** ultimo giorno fatturato (AAAA-MM-GG); null = fatture del mese non arrivate */
  taglio: string | null;
  kmPagati: number;
  rimborso: number;
  /** € riconosciuti per km pagato */
  euroKmPagato: number | null;
  q8Euro: number;
  q8Litri: number;
  euroLitro: number | null;
  /** rimborso − Q8: negativa = il carburante costa più di quanto Amazon riconosce */
  differenza: number;
  /** spesa Q8 per km pagato */
  q8EuroKm: number | null;
  /** litri Q8 ogni 100 km pagati */
  litri100: number | null;
  /** consumo a cui il rimborso pareggia la spesa (L/100 km) */
  pareggio100: number | null;
  /** km pagati per ogni litro Q8 */
  kmLitro: number | null;
  /** km per litro a cui il rimborso pareggia la spesa (sotto = perdita) */
  pareggioKmLitro: number | null;
  /** telematica dei furgoni della DS (solo quelli che la hanno) */
  tel: { furgoni: number; flotta: number; km: number; kmConLitri: number; litri: number; consumo100: number | null; kmLitro: number | null; oreFermo: number; kmFurgoneGiorno: number | null };
  fatturato: Fatturato;
  fatturatoKm: number | null;
  euroRotta: number | null;
  kmRotta: number | null;
  carburanteRotta: number | null;
  /** quota della spesa Q8 sul fatturato (%) */
  q8SuFatturato: number | null;
  motivi: string[];
};

export type SettimanaKm = { week: number; dal: string; al: string; perDs: Record<string, { km: number; rimborso: number; q8: number; diff: number }>; km: number; rimborso: number; q8: number; diff: number };

export type CarburanteKm = { mese: string; righe: RigaStation[]; totale: RigaStation; settimane: SettimanaKm[]; taglioMin: string | null; taglioMax: string | null };

const vuotoFatt = (): Fatturato => ({ totale: 0, rotte: 0, nRotte: 0, carburante: 0, premi: 0, rimborsi: 0, cancellazioni: 0, altro: 0 });
const ggmm = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}`;
const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });
const n3 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: "always" });

function metriche(ds: string, taglio: string | null, kmPagati: number, rimborso: number, q8Euro: number, q8Litri: number, tel: RigaStation["tel"], f: Fatturato): Omit<RigaStation, "motivi"> {
  const euroKmPagato = div(rimborso, kmPagati), euroLitro = div(q8Euro, q8Litri);
  const litri100 = div(q8Litri * 100, kmPagati);
  const pareggio100 = euroKmPagato !== null && euroLitro ? (euroKmPagato / euroLitro) * 100 : null;
  return {
    ds, taglio, kmPagati, rimborso: r2(rimborso), euroKmPagato: euroKmPagato === null ? null : r3(euroKmPagato),
    q8Euro: r2(q8Euro), q8Litri: r1(q8Litri), euroLitro: euroLitro === null ? null : r3(euroLitro), differenza: r2(rimborso - q8Euro),
    q8EuroKm: kmPagati ? r3(q8Euro / kmPagati) : null, litri100: litri100 === null ? null : r1(litri100), pareggio100: pareggio100 === null ? null : r1(pareggio100),
    kmLitro: q8Litri && kmPagati ? r1(kmPagati / q8Litri) : null, pareggioKmLitro: pareggio100 ? r1(100 / pareggio100) : null,
    tel, fatturato: { ...f, totale: r2(f.totale), rotte: r2(f.rotte), carburante: r2(f.carburante), premi: r2(f.premi), rimborsi: r2(f.rimborsi), cancellazioni: r2(f.cancellazioni), altro: r2(f.altro) },
    fatturatoKm: kmPagati ? r2(f.totale / kmPagati) : null, euroRotta: f.nRotte ? r2(f.rotte / f.nRotte) : null, kmRotta: f.nRotte ? r1(kmPagati / f.nRotte) : null,
    carburanteRotta: f.nRotte ? r2(q8Euro / f.nRotte) : null, q8SuFatturato: f.totale ? r1((q8Euro / f.totale) * 100) : null,
  };
}

/** Motivi in parole semplici della differenza di una station. `prezzoMedio`: €/litro di tutte le DS. */
export function motiviStation(r: Omit<RigaStation, "motivi">, prezzoMedio: number | null, unita: Unita = "l100"): string[] {
  const kml = unita === "kml";
  const m: string[] = [];
  if (!r.taglio) return ["Fatture di carburante del mese non ancora arrivate: nessun confronto."];
  if (!r.q8Litri) return ["Nessun rifornimento Q8 registrato fino all'ultimo giorno fatturato."];
  if (r.litri100 !== null && r.pareggio100 !== null) {
    const scarto = r.litri100 - r.pareggio100;
    const kl = r.kmLitro ?? 0, pk = r.pareggioKmLitro ?? 0;
    if (scarto > 0.2) m.push(kml ? `Con un litro si fanno ${n1(kl)} km pagati, sotto il pareggio di ${n1(pk)} km/litro: il rimborso non copre la spesa.` : `Si consumano ${n1(r.litri100)} litri ogni 100 km pagati, sopra il pareggio di ${n1(r.pareggio100)}: il rimborso non copre la spesa.`);
    else if (scarto > -0.3) m.push(kml ? `Km pagati per litro (${n1(kl)}) quasi uguali al pareggio (${n1(pk)} km/litro): margine minimo.` : `Consumo per km pagato (${n1(r.litri100)} L/100) quasi uguale al pareggio (${n1(r.pareggio100)}): margine minimo.`);
    else m.push(kml ? `Km pagati per litro (${n1(kl)}) sopra il pareggio (${n1(pk)} km/litro): il rimborso copre la spesa.` : `Consumo per km pagato (${n1(r.litri100)} L/100) sotto il pareggio (${n1(r.pareggio100)}): il rimborso copre la spesa.`);
  }
  if (prezzoMedio && r.euroLitro !== null && r.euroLitro - prezzoMedio > 0.015) m.push(`Prezzo medio al litro più alto delle altre DS (${n3(r.euroLitro)} € contro ${n3(prezzoMedio)} €).`);
  const t = r.tel;
  if (t.consumo100 !== null && r.litri100 !== null) {
    const extra = r.litri100 - t.consumo100;
    const cop = `${t.furgoni} furgoni su ${t.flotta}`;
    const reale = kml ? `${n1(t.kmLitro ?? 0)} km con un litro` : `${n1(t.consumo100)} L/100 km`;
    if (extra > 0.8) m.push(kml ? `I furgoni con telematica (${cop}) fanno davvero ${reale}, più dei ${n1(r.kmLitro ?? 0)} km pagati per litro: o si fanno km che Amazon non paga, o c'è carburante usato fuori dai furgoni con telematica.` : `I furgoni con telematica (${cop}) consumano ${reale} fatti, meno dei ${n1(r.litri100)} per km pagato: o si fanno km che Amazon non paga, o c'è carburante usato fuori dai furgoni con telematica.`);
    else m.push(kml ? `I furgoni con telematica (${cop}) fanno davvero ${reale}: la differenza viene dal consumo dei mezzi, non da km non pagati.` : `I furgoni con telematica (${cop}) consumano davvero ${reale}: la differenza viene dal consumo dei mezzi, non da km non pagati.`);
  } else if (t.furgoni) {
    m.push(`Telematica su ${t.furgoni} furgoni su ${t.flotta}, senza litri: il consumo reale non si può misurare.`);
  } else {
    m.push("Nessun furgone con telematica: non si può verificare se i km fatti sono più di quelli pagati.");
  }
  return m;
}

/**
 * Calcolo del mese. `righe`: righe di fattura (tutte le classi) con data nel mese; `q8`: rifornimenti del mese;
 * `tel`: giorni di telematica del mese; `flotta`: furgoni per DS.
 */
export function carburanteKm(mese: string, righe: RigaFattura[], q8: Rifornimento[], tel: GiornoTelematica[], flotta: Record<string, number>, dsList: string[] = DS_FATTURATO, unita: Unita = "l100"): CarburanteKm {
  const taglio = taglioPerDs(righe, mese, dsList);
  const entro = (ds: string, giorno: string) => { const t = taglio[ds]; return !!t && giorno.startsWith(mese) && giorno <= t; };
  const base = dsList.map((ds) => {
    const fr = righe.filter((r) => dsAmazon(r.ds) === ds && entro(ds, r.data));
    const f = vuotoFatt();
    let kmPagati = 0, rimborso = 0;
    for (const r of fr) {
      // le "Modifiche - Carburante" sono rimborso di carburante anche se la classe salvata è EXTRA_ALTRO: stessa regola del riquadro Rimborso
      const g = eRimborsoCarburante(r.descrizione) ? "carburante" : gruppoFatturato(r.classe);
      f[g] += r.avere; f.totale += r.avere;
      if (eKmPagati(r.descrizione)) kmPagati += r.quantita;
      if (eRimborsoCarburante(r.descrizione)) rimborso += r.avere;
    }
    f.nRotte = contaRotte(fr.map((r) => ({ ...r, ds: dsAmazon(r.ds) }))); // stessa regola di Fatturato: same day = A + max(B, C)
    const q = q8.filter((x) => dsAmazon(x.ds) === ds && entro(ds, x.giorno));
    const q8Euro = q.reduce((s, x) => s + x.euro, 0), q8Litri = q.reduce((s, x) => s + x.litri, 0);
    const tg = tel.filter((x) => dsAmazon(x.ds) === ds && entro(ds, x.giorno));
    const conLitri = new Set(tg.filter((x) => x.litri > 0).map((x) => x.targa));
    const kmConLitri = tg.filter((x) => conLitri.has(x.targa)).reduce((s, x) => s + x.km, 0);
    const litri = tg.reduce((s, x) => s + x.litri, 0);
    const giorniAttivi = tg.filter((x) => x.km > 0).length;
    const kmTel = tg.reduce((s, x) => s + x.km, 0);
    const t: RigaStation["tel"] = {
      furgoni: new Set(tg.map((x) => x.targa)).size, flotta: flotta[ds] ?? 0, km: Math.round(kmTel), kmConLitri: Math.round(kmConLitri), litri: r1(litri),
      consumo100: kmConLitri > 500 && litri > 0 ? r1((litri / kmConLitri) * 100) : null, kmLitro: kmConLitri > 500 && litri > 0 ? r1(kmConLitri / litri) : null, oreFermo: Math.round(tg.reduce((s, x) => s + x.fermoSec, 0) / 3600), kmFurgoneGiorno: giorniAttivi ? Math.round(kmTel / giorniAttivi) : null,
    };
    return metriche(ds, taglio[ds], kmPagati, rimborso, q8Euro, q8Litri, t, f);
  });
  const conLitri = base.filter((r) => r.q8Litri > 0);
  const prezzoMedio = div(conLitri.reduce((s, r) => s + r.q8Euro, 0), conLitri.reduce((s, r) => s + r.q8Litri, 0));
  const righeOut: RigaStation[] = base.map((r) => ({ ...r, motivi: motiviStation(r, prezzoMedio, unita) }));

  const somma = <K extends keyof Fatturato>(k: K) => base.reduce((s, r) => s + r.fatturato[k], 0);
  const fTot = Object.fromEntries((Object.keys(vuotoFatt()) as (keyof Fatturato)[]).map((k) => [k, somma(k)])) as Fatturato;
  const sum = (f: (r: Omit<RigaStation, "motivi">) => number) => base.reduce((s, r) => s + f(r), 0);
  const kmConLitri = sum((r) => r.tel.kmConLitri), litriTel = sum((r) => r.tel.litri);
  const tTot: RigaStation["tel"] = {
    furgoni: sum((r) => r.tel.furgoni), flotta: sum((r) => r.tel.flotta), km: sum((r) => r.tel.km), kmConLitri, litri: r1(litriTel),
    consumo100: kmConLitri > 500 && litriTel > 0 ? r1((litriTel / kmConLitri) * 100) : null, kmLitro: kmConLitri > 500 && litriTel > 0 ? r1(kmConLitri / litriTel) : null, oreFermo: sum((r) => r.tel.oreFermo), kmFurgoneGiorno: null,
  };
  const tagli = dsList.map((d) => taglio[d]).filter((x): x is string => !!x).sort();
  const totale: RigaStation = { ...metriche("Totale", tagli.at(-1) ?? null, sum((r) => r.kmPagati), sum((r) => r.rimborso), sum((r) => r.q8Euro), sum((r) => r.q8Litri), tTot, fTot), motivi: [] };

  // settimane Amazon del mese, fino al taglio di ogni DS
  const cella: Record<string, { km: number; rimborso: number; q8: number }> = {};
  const add = (ds: string, w: number, k: "km" | "rimborso" | "q8", v: number) => { const c = (cella[`${ds}|${w}`] ??= { km: 0, rimborso: 0, q8: 0 }); c[k] += v; };
  const giorniWeek: Record<number, string[]> = {};
  for (const ds of dsList) {
    for (const r of righe) if (dsAmazon(r.ds) === ds && entro(ds, r.data) && eRimborsoCarburante(r.descrizione)) { const w = amazonWeek(D(r.data)); add(ds, w, "rimborso", r.avere); if (eKmPagati(r.descrizione)) add(ds, w, "km", r.quantita); }
    for (const x of q8) if (dsAmazon(x.ds) === ds && entro(ds, x.giorno)) add(ds, amazonWeek(D(x.giorno)), "q8", x.euro);
  }
  for (let d = D(`${mese}-01`); iso(d) <= fineMese(mese); d.setUTCDate(d.getUTCDate() + 1)) (giorniWeek[amazonWeek(d)] ??= []).push(iso(d));
  const settimane: SettimanaKm[] = Object.keys(giorniWeek).map(Number).sort((a, b) => a - b)
    .filter((w) => dsList.some((ds) => cella[`${ds}|${w}`]))
    .map((week) => {
      const perDs: SettimanaKm["perDs"] = {};
      for (const ds of dsList) { const c = cella[`${ds}|${week}`] ?? { km: 0, rimborso: 0, q8: 0 }; perDs[ds] = { km: c.km, rimborso: r2(c.rimborso), q8: r2(c.q8), diff: r2(c.rimborso - c.q8) }; }
      const v = Object.values(perDs);
      const g = giorniWeek[week];
      return { week, dal: g[0], al: g.at(-1)!, perDs, km: v.reduce((s, x) => s + x.km, 0), rimborso: r2(v.reduce((s, x) => s + x.rimborso, 0)), q8: r2(v.reduce((s, x) => s + x.q8, 0)), diff: r2(v.reduce((s, x) => s + x.diff, 0)) };
    });
  return { mese, righe: righeOut, totale, settimane, taglioMin: tagli[0] ?? null, taglioMax: tagli.at(-1) ?? null };
}

/** Spesa Q8 per DS fino al taglio di ciascuna (per il riepilogo dei Rimborsi). DS senza taglio = null. */
export function q8FinoAlTaglio(q8: Rifornimento[], taglio: Record<string, string | null>, mese: string): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const [ds, t] of Object.entries(taglio)) out[ds] = t ? r2(q8.filter((x) => dsAmazon(x.ds) === ds && x.giorno.startsWith(mese) && x.giorno <= t).reduce((s, x) => s + x.euro, 0)) : null;
  return out;
}

export const etichettaTaglio = (t: string | null) => (t ? ggmm(t) : "—");
