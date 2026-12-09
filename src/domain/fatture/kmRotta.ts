/**
 * Km pagati da Amazon per rotta (richiesta del titolare, 9/12/2026: "tieniti il dato, verrà il giorno che lo richiamo").
 * Km pagati = quantità delle righe FuelAllowance della fattura (rimborso al km); rotte = rotte fatturate con la regola di
 * Fatturato (contaRotte). Per DS e giorno, e sommati per DS e periodo. Nessuna pagina li mostra ancora: la funzione
 * di caricamento è kmPagatiPerRotta in src/lib/costoPacco/dati.ts.
 */
import { contaRotte, dsAmazon } from "./fatturato";
import { eKmPagati } from "./carburanteKm";

export type RigaKm = { ds: string; data: string; descrizione: string; classe: string; quantita: number; avere: number };
export type KmRotta = { ds: string; chiave: string; km: number; euroKm: number; rotte: number; kmPerRotta: number | null; euroPerKm: number | null };

/** Km e rotte pagati per DS e chiave di periodo (chiave(data) = giorno, mese, settimana…). Solo i periodi con rotte e km. */
export function kmPagatiPerRotta(righe: RigaKm[], chiave: (data: string) => string = (d) => d): KmRotta[] {
  const per = new Map<string, { ds: string; chiave: string; km: number; euro: number; rotte: { ds: string; classe: string; quantita: number; data: string }[] }>();
  for (const r of righe) {
    const ds = dsAmazon(r.ds), k = `${ds}|${chiave(r.data)}`;
    const x = per.get(k) ?? { ds, chiave: chiave(r.data), km: 0, euro: 0, rotte: [] };
    if (eKmPagati(r.descrizione)) { x.km += r.quantita; x.euro += r.avere; }
    else if (r.classe.startsWith("ND_") || r.classe.startsWith("SD_")) x.rotte.push({ ds, classe: r.classe, quantita: r.quantita, data: r.data });
    per.set(k, x);
  }
  return [...per.values()]
    .map((x) => { const rotte = contaRotte(x.rotte); return { ds: x.ds, chiave: x.chiave, km: x.km, euroKm: Math.round(x.euro * 100) / 100, rotte, kmPerRotta: rotte ? x.km / rotte : null, euroPerKm: x.km ? x.euro / x.km : null }; })
    .filter((x) => x.km > 0 && x.rotte > 0)
    .sort((a, b) => a.chiave.localeCompare(b.chiave) || a.ds.localeCompare(b.ds));
}
