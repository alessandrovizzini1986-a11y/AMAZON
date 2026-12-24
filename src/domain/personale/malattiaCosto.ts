/**
 * Costo della malattia a carico dell'azienda, per persona (SIC), dal report payroll "Costi del personale PS".
 *
 * Regola (INPS + CCNL Logistica): i primi 3 giorni di ogni evento (carenza) l'INPS non li paga e li paga l'azienda al 100%;
 * dal 4° giorno l'INPS paga il 50% (66,66% dal 21°) e l'azienda integra la differenza. La quota INPS l'azienda la anticipa
 * e la recupera: non è costo. Per questo chi ha tanti eventi brevi costa più di chi ha una malattia lunga.
 * CCNL art. 54 bis: la riduzione della carenza (75%, 50%, 25%, poi 0) non scatta da sola, vale solo nelle sedi dove l'ufficio
 * paghe la applica; quali casi verificare lo dice `carenza.ts` (Buste paga → Controlli → Carenza). Qui si contano soltanto le
 * persone che in busta hanno una voce "Carenza malattia 75% / 50% / 25%"; quella al 50% di solito è un'altra cosa (la metà paga
 * dopo i mesi a paga intera, art. 63).
 */
export type VoceMalattia = "CARENZA" | "CARENZA_RIDOTTA" | "INTEGRAZIONE" | "INFORTUNIO";

/** da descrizione e componente della riga del payroll; null = non è una voce di malattia a carico azienda */
export function tipoVoce(descrizione: string, componente: string): VoceMalattia | null {
  const d = descrizione.trim().toLowerCase();
  if (/^integr\.?\s*(azione\s*)?ricovero/.test(d)) return "INTEGRAZIONE";
  if (componente !== "CARENZA_INTEGR") return null;
  if (/infortun/.test(d)) return "INFORTUNIO";
  if (/^carenza malattia\s*(75|50|25)\s*%/.test(d)) return "CARENZA_RIDOTTA";
  if (/^carenza/.test(d)) return "CARENZA";
  if (/^integr/.test(d)) return "INTEGRAZIONE";
  return null;
}
/** la riga "Assenza per malattia" toglie la paga dei giorni di malattia: serve a stimare la paga di un giorno */
export const eAssenzaMalattia = (descrizione: string) => /^assenza (per )?malattia$/i.test(descrizione.trim());

/** il payroll del mese M (busta del 27) porta la malattia del mese di lavoro prima */
export function meseLavoroDi(mesePaga: string) {
  const [a, m] = mesePaga.split("-").map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, "0")}`;
}

export type RigaPayroll = { mesePaga: string; matr: string; dipe: string; station: string | null; descrizione: string; componente: string; importo: number };
export type RigaAssenza = { mese: string; codice: string; ggMalattia: number; eventiMalattia: number | null };

export type PersonaMalattia = {
  matr: string; nome: string; station: string;
  carenza: number; ridotta: number; integrazione: number; infortunio: number;
  /** carenza + ridotta + integrazione (senza infortunio), lordo */
  malattia: number;
  /** malattia + infortunio con oneri e TFR stimati */
  totaleConOneri: number;
  giorni: number;
  /** giorni pagati come carenza (stima: euro di carenza ÷ paga di un giorno) */
  ggCarenza: number | null;
  /** eventi contati dal calendario del LUL, se ci sono per tutti i mesi; altrimenti null */
  eventi: number | null;
  /** almeno questi eventi: ogni evento ha al massimo 3 giorni di carenza */
  eventiMin: number | null;
  euroGiorno: number | null;
  /** ha in busta una voce di carenza ridotta (75%, 50% o 25%): non dice perché, né se la riduzione era dovuta */
  ripetitore: boolean;
  mesi: { mesePaga: string; malattia: number; infortunio: number; giorni: number }[];
};
export type MeseMalattia = { mesePaga: string; meseLavoro: string; carenza: number; ridotta: number; integrazione: number; infortunio: number; persone: number; giorni: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function costoMalattia(righe: RigaPayroll[], assenze: RigaAssenza[], moltOneri: number) {
  const giorni = new Map<string, RigaAssenza>();
  for (const a of assenze) giorni.set(`${a.mese}|${a.codice}`, a);
  type Acc = PersonaMalattia & { assenzaEuro: number; giorniAssenza: number; mesiSenzaEventi: number };
  const per = new Map<string, Acc>(), mesi = new Map<string, MeseMalattia & { chi: Set<string> }>();
  const meseDi = (mp: string) => { let m = mesi.get(mp); if (!m) { m = { mesePaga: mp, meseLavoro: meseLavoroDi(mp), carenza: 0, ridotta: 0, integrazione: 0, infortunio: 0, persone: 0, giorni: 0, chi: new Set() }; mesi.set(mp, m); } return m; };
  const persona = (r: RigaPayroll) => {
    let p = per.get(r.matr);
    if (!p) { p = { matr: r.matr, nome: r.dipe, station: r.station ?? "", carenza: 0, ridotta: 0, integrazione: 0, infortunio: 0, malattia: 0, totaleConOneri: 0, giorni: 0, ggCarenza: null, eventi: null, eventiMin: null, euroGiorno: null, ripetitore: false, mesi: [], assenzaEuro: 0, giorniAssenza: 0, mesiSenzaEventi: 0 }; per.set(r.matr, p); }
    if (r.station && !p.station) p.station = r.station;
    return p;
  };
  const voceMese = new Map<string, { malattia: number; infortunio: number }>();
  for (const r of righe) {
    const t = tipoVoce(r.descrizione, r.componente);
    if (!t && !eAssenzaMalattia(r.descrizione)) continue;
    const p = persona(r);
    if (!t) { p.assenzaEuro += -r.importo; continue; }
    const m = meseDi(r.mesePaga);
    const k = `${r.matr}|${r.mesePaga}`, vm = voceMese.get(k) ?? { malattia: 0, infortunio: 0 };
    if (t === "CARENZA") { p.carenza += r.importo; m.carenza += r.importo; vm.malattia += r.importo; }
    else if (t === "CARENZA_RIDOTTA") { p.ridotta += r.importo; m.ridotta += r.importo; vm.malattia += r.importo; }
    else if (t === "INTEGRAZIONE") { p.integrazione += r.importo; m.integrazione += r.importo; vm.malattia += r.importo; }
    else { p.infortunio += r.importo; m.infortunio += r.importo; vm.infortunio += r.importo; }
    voceMese.set(k, vm); m.chi.add(r.matr);
  }
  // giorni ed eventi del mese di lavoro corrispondente (dalle buste)
  const mesiPayroll = [...mesi.keys()].sort();
  for (const p of per.values()) {
    for (const mp of mesiPayroll) {
      const a = giorni.get(`${meseLavoroDi(mp)}|${p.matr}`);
      const vm = voceMese.get(`${p.matr}|${mp}`);
      const g = a?.ggMalattia ?? 0;
      p.giorni += g;
      if (g > 0 || vm) {
        if (a?.eventiMalattia != null) p.eventi = (p.eventi ?? 0) + a.eventiMalattia; else if (g > 0) p.mesiSenzaEventi++;
        p.mesi.push({ mesePaga: mp, malattia: r2(vm?.malattia ?? 0), infortunio: r2(vm?.infortunio ?? 0), giorni: g });
        if (g > 0) { p.giorniAssenza += g; meseDi(mp).giorni += g; }
      }
    }
  }
  // paga di un giorno: dalla riga "Assenza per malattia" della persona, altrimenti la mediana di tutti
  const paghe = [...per.values()].filter((p) => p.assenzaEuro > 0 && p.giorniAssenza > 0).map((p) => p.assenzaEuro / p.giorniAssenza).sort((a, b) => a - b);
  const pagaMediana = paghe.length ? paghe[Math.floor(paghe.length / 2)] : null;
  const persone: PersonaMalattia[] = [...per.values()].filter((p) => p.carenza + p.ridotta + p.integrazione + p.infortunio !== 0).map((p) => {
    const malattia = p.carenza + p.ridotta + p.integrazione;
    const paga = p.assenzaEuro > 0 && p.giorniAssenza > 0 ? p.assenzaEuro / p.giorniAssenza : pagaMediana;
    // la carenza ridotta vale in media la metà: i suoi giorni contano doppio rispetto agli euro
    const ggCarenza = paga ? Math.round((p.carenza + p.ridotta * 2) / paga) : null;
    const { assenzaEuro: _a, giorniAssenza: _g, mesiSenzaEventi, ...resto } = p;
    return {
      ...resto, carenza: r2(p.carenza), ridotta: r2(p.ridotta), integrazione: r2(p.integrazione), infortunio: r2(p.infortunio), malattia: r2(malattia),
      totaleConOneri: r2((malattia + p.infortunio) * moltOneri), ggCarenza, eventi: mesiSenzaEventi ? null : p.eventi,
      eventiMin: ggCarenza != null ? Math.ceil(ggCarenza / 3) : null, euroGiorno: p.giorni ? r2(malattia / p.giorni) : null, ripetitore: p.ridotta > 0,
    };
  }).sort((a, b) => b.totaleConOneri - a.totaleConOneri);
  const perMese: MeseMalattia[] = [...mesi.values()].map(({ chi, ...m }) => ({ ...m, carenza: r2(m.carenza), ridotta: r2(m.ridotta), integrazione: r2(m.integrazione), infortunio: r2(m.infortunio), persone: chi.size })).sort((a, b) => a.mesePaga.localeCompare(b.mesePaga));
  return { persone, perMese, pagaMediana };
}

/** quanto pesa la parte di persone più costosa (es. 0,2 = il 20%) sul costo totale */
export function quotaTop(persone: { totaleConOneri: number }[], frazione: number) {
  const ord = [...persone].sort((a, b) => b.totaleConOneri - a.totaleConOneri), tot = ord.reduce((s, p) => s + p.totaleConOneri, 0);
  if (!tot) return 0;
  return ord.slice(0, Math.ceil(ord.length * frazione)).reduce((s, p) => s + p.totaleConOneri, 0) / tot;
}
