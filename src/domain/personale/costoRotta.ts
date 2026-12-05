/**
 * Costo per rotta di ogni driver SIC: quanto ci è costato nel mese di lavoro ÷ rotte fatte davvero.
 * Le assenze non abbassano il costo quanto abbassano le rotte: chi si assenta spesso costa di più a rotta.
 *
 * Costo del mese di lavoro W dal report payroll: la busta di W porta la base del mese (e ratei, TFR, indennità fisse);
 * la busta di W+1 porta le voci variabili di W (trasferte, straordinari, festività, carenza e integrazione, assenze
 * trattenute). Gli oneri di ogni busta si dividono in proporzione tra parte fissa e variabile. Il mese è "completo"
 * solo se ci sono tutte e due le buste.
 * Senza il payroll di un mese si usano le buste: costo = (competenze + quota TFR) × coefficiente tarato sul payroll
 * (COEFF_COSTO_AZIENDA: contributi, INAIL e ratei compresi), con la stessa divisione tra parte fissa e variabile.
 * Rotte = giornate lavorate (più di 4 ore) dal calendario del LUL; se mancano, stimate dalle ore lavorate con il ritmo
 * di chi ha lo stesso part-time. Assenze = malattia, infortunio e tutte le altre (anche quelle tutelate: sono un costo);
 * ferie e ROL no: sono fisiologiche e restano solo dentro il costo per rotta.
 */
import { COEFF_COSTO_AZIENDA } from "./buste";

export const COMPONENTI_FISSE = new Set(["BASE", "RATEI_13_14", "TFR", "RATEI_FERIE", "INDENNITA_FISSE", "ALTRO"]);
/** categorie della busta: fisse (del mese della busta) e variabili (del mese prima); le altre non sono costo del mese */
export const CATEGORIE_FISSE_BUSTA = new Set(["RETRIBUZIONE", "ALTRO"]);
export const CATEGORIE_VARIABILI_BUSTA = new Set(["STRAORDINARI", "MAGGIORAZIONI", "TRASFERTE", "INDENNITA", "PREMI", "FESTIVITA", "MALATTIA_AZIENDA", "ASSENZE_NON_PAGATE"]);
const ESCLUSE = new Set(["RECLASS", "GLS"]);

export const meseDopo = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, "0")}`; };

export type PayrollPersona = { mesePaga: string; matr: string; dipe: string; station: string | null; componente: string; importo: number };
export type LavoroPersona = { meseLavoro: string; codice: string; oreOrdinarie: number; ggFerie: number; oreRol: number; oreExf: number };
export type AssenzaPersona = { mese: string; codice: string; ggLavorati: number; ggMalattia: number; ggInfortunio: number; ggAltre: number };
export type Anagrafica = { matricola: string; mansione: string; pctPt: number };
export type BustaCosto = { meseBusta: string; station: string; codice: string; nome: string; categorie: Record<string, number>; tfr: number };
export type Fonte = "payroll" | "buste";

export type RigaRotta = {
  mese: string; matr: string; nome: string; station: string; mansione: string; pctPt: number;
  /** da dove viene il costo: payroll (vero) o buste (stimato con il coefficiente); "misto" se i due mesi hanno fonti diverse */
  fonte: Fonte | "misto";
  costo: number; rotte: number; rotteStimate: boolean;
  ggMalattia: number; ggInfortunio: number; ggAltre: number; ggAssenze: number; ggFerieRol: number;
  /** costo ÷ rotte fatte (null se nessuna rotta) */
  costoRotta: number | null;
  /** costo ÷ (rotte + giorni di assenza): come se non si fosse assentato (ferie e ROL restano) */
  costoRottaSenzaAssenze: number | null;
  /** euro pagati per le rotte non fatte a causa delle assenze */
  costoAssenze: number;
};

type Busta = { fisso: number; variabile: number; oneri: number; nome: string; station: string };
const r2 = (n: number) => Math.round(n * 100) / 100;

export function busteDaPayroll(righe: PayrollPersona[]) {
  const b = new Map<string, Busta>();
  for (const r of righe) {
    if (ESCLUSE.has(r.componente)) continue;
    const k = `${r.mesePaga}|${r.matr}`, x = b.get(k) ?? { fisso: 0, variabile: 0, oneri: 0, nome: r.dipe, station: r.station ?? "" };
    if (r.componente === "ONERI") x.oneri += r.importo; else if (COMPONENTI_FISSE.has(r.componente)) x.fisso += r.importo; else x.variabile += r.importo;
    if (!x.station && r.station) x.station = r.station;
    b.set(k, x);
  }
  return b;
}
/** dalle buste (mesi senza payroll): fisso = (paga e altre voci fisse + TFR) × coefficiente, variabile = voci variabili × coefficiente */
export function busteDaBuste(righe: BustaCosto[], coeff = COEFF_COSTO_AZIENDA) {
  const b = new Map<string, Busta>();
  for (const r of righe) {
    let fisso = r.tfr, variabile = 0;
    for (const [c, v] of Object.entries(r.categorie)) { if (CATEGORIE_FISSE_BUSTA.has(c)) fisso += v; else if (CATEGORIE_VARIABILI_BUSTA.has(c)) variabile += v; }
    const k = `${r.meseBusta}|${r.codice}`, x = b.get(k) ?? { fisso: 0, variabile: 0, oneri: 0, nome: r.nome, station: r.station };
    x.fisso += fisso * coeff; x.variabile += variabile * coeff;
    b.set(k, x);
  }
  return b;
}
/** oneri della busta attribuiti alla parte fissa o variabile, in proporzione (una parte variabile negativa, come le assenze trattenute, riduce anche gli oneri) */
function oneriDi(b: Busta, parte: "fisso" | "variabile") {
  const tot = b.fisso + b.variabile;
  return tot > 0 ? (b.oneri * b[parte]) / tot : 0;
}

/** mesi di lavoro con le due buste caricate (W e W+1) */
export function mesiCompleti(mesiPayroll: string[]) {
  const s = new Set(mesiPayroll);
  return mesiPayroll.filter((m) => s.has(meseDopo(m))).sort();
}

export function costoPerRotta(o: { payroll: PayrollPersona[]; buste?: BustaCosto[]; coeffBuste?: number; lavoro: LavoroPersona[]; assenze: AssenzaPersona[]; anagrafica: Anagrafica[]; soloDriver?: boolean }) {
  const buste = busteDaPayroll(o.payroll);
  const mesiPay = [...new Set(o.payroll.map((r) => r.mesePaga))].sort();
  // i mesi senza payroll si prendono dalle buste
  const fonteMese = new Map<string, Fonte>(mesiPay.map((m) => [m, "payroll"]));
  const daBuste = (o.buste ?? []).filter((r) => !fonteMese.has(r.meseBusta));
  for (const [k, v] of busteDaBuste(daBuste, o.coeffBuste)) buste.set(k, v);
  for (const r of daBuste) fonteMese.set(r.meseBusta, "buste");
  const mesiCosto = [...fonteMese.keys()].sort();
  const mesi = mesiCompleti(mesiCosto);
  const ana = new Map(o.anagrafica.map((a) => [a.matricola, a]));
  const lav = new Map(o.lavoro.map((l) => [`${l.meseLavoro}|${l.codice}`, l]));
  const ass = new Map(o.assenze.map((a) => [`${a.mese}|${a.codice}`, a]));
  // ore per giornata per part-time e mese: dalle persone di cui si conoscono ore e giornate
  const ritmo = new Map<string, number[]>();
  for (const a of o.assenze) {
    const l = lav.get(`${a.mese}|${a.codice}`), pt = ana.get(a.codice)?.pctPt ?? 0;
    if (l && a.ggLavorati >= 5 && l.oreOrdinarie > 0) { const k = `${a.mese}|${pt}`; ritmo.set(k, [...(ritmo.get(k) ?? []), l.oreOrdinarie / a.ggLavorati]); }
  }
  const mediana = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  const orePerGiorno = (mese: string, pt: number) => mediana(ritmo.get(`${mese}|${pt}`) ?? []) ?? 8.4 * (pt ? pt / 100 : 1);

  const righe: RigaRotta[] = [];
  let esclusi = 0;
  for (const mese of mesi) {
    const matrs = new Set([...buste.keys()].filter((k) => k.startsWith(`${mese}|`)).map((k) => k.slice(mese.length + 1)));
    for (const matr of matrs) {
      const a0 = ana.get(matr), mansione = a0?.mansione ?? "", pctPt = a0?.pctPt ?? 0;
      if (o.soloDriver !== false && mansione && mansione !== "AUTISTA") { esclusi++; continue; }
      const bw = buste.get(`${mese}|${matr}`)!, bn = buste.get(`${meseDopo(mese)}|${matr}`);
      const f1 = fonteMese.get(mese)!, f2 = fonteMese.get(meseDopo(mese))!;
      const costo = bw.fisso + oneriDi(bw, "fisso") + (bn ? bn.variabile + oneriDi(bn, "variabile") : 0);
      const a = ass.get(`${mese}|${matr}`), l = lav.get(`${mese}|${matr}`);
      const opg = orePerGiorno(mese, pctPt);
      const rotte = a ? a.ggLavorati : l ? Math.round(l.oreOrdinarie / opg) : 0;
      const ggMalattia = a?.ggMalattia ?? 0, ggInfortunio = a?.ggInfortunio ?? 0, ggAltre = a?.ggAltre ?? 0, ggAssenze = ggMalattia + ggInfortunio + ggAltre;
      const ggFerieRol = l ? Math.round((l.ggFerie + (l.oreRol + l.oreExf) / opg) * 10) / 10 : 0;
      const costoRottaSenzaAssenze = rotte + ggAssenze > 0 ? costo / (rotte + ggAssenze) : null;
      righe.push({
        mese, matr, nome: bw.nome, station: bw.station, mansione, pctPt, fonte: f1 === f2 ? f1 : "misto", costo: r2(costo), rotte, rotteStimate: !a,
        ggMalattia, ggInfortunio, ggAltre, ggAssenze, ggFerieRol,
        costoRotta: rotte > 0 ? r2(costo / rotte) : null, costoRottaSenzaAssenze: costoRottaSenzaAssenze != null ? r2(costoRottaSenzaAssenze) : null,
        costoAssenze: r2(costoRottaSenzaAssenze != null ? costo - costoRottaSenzaAssenze * rotte : 0),
      });
    }
  }
  return { righe, mesi, mesiPayroll: mesiPay, mesiBuste: mesiCosto.filter((m) => fonteMese.get(m) === "buste"), esclusi };
}

/** più mesi della stessa persona sommati (costo, rotte, giorni), con gli indici ricalcolati */
export function perPersona(righe: RigaRotta[]): RigaRotta[] {
  const m = new Map<string, RigaRotta>();
  for (const r of righe) {
    const x = m.get(r.matr);
    if (!x) { m.set(r.matr, { ...r, mese: r.mese }); continue; }
    Object.assign(x, { mese: `${x.mese.split("…")[0]}…${r.mese}`, fonte: x.fonte === r.fonte ? x.fonte : "misto", costo: x.costo + r.costo, rotte: x.rotte + r.rotte, rotteStimate: x.rotteStimate || r.rotteStimate, ggMalattia: x.ggMalattia + r.ggMalattia, ggInfortunio: x.ggInfortunio + r.ggInfortunio, ggAltre: x.ggAltre + r.ggAltre, ggAssenze: x.ggAssenze + r.ggAssenze, ggFerieRol: x.ggFerieRol + r.ggFerieRol, station: r.station || x.station });
  }
  return [...m.values()].map((x) => {
    const senza = x.rotte + x.ggAssenze > 0 ? x.costo / (x.rotte + x.ggAssenze) : null;
    return { ...x, costo: r2(x.costo), costoRotta: x.rotte > 0 ? r2(x.costo / x.rotte) : null, costoRottaSenzaAssenze: senza != null ? r2(senza) : null, costoAssenze: r2(senza != null ? x.costo - senza * x.rotte : 0) };
  });
}
