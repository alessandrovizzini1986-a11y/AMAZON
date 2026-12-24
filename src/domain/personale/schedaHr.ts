/**
 * Anagrafica completa dei dipendenti dal file HR "LeogruppoCompleto_MMAAAA_….xlsx" (un foglio, una riga per persona).
 * Si tengono tutti i campi così come sono nel file. Le colonne "Descrizione" prendono il nome della colonna prima.
 */
import { inForzaAl } from "./organico";

type Cella = string | number | boolean | Date | null | undefined;
export type SchedaHr = { cf: string; matricola: string; cognome: string; nome: string; station: string; dati: Record<string, string | number> };

const t = (v: Cella) => (v === null || v === undefined ? "" : String(v).replace(/\s+/g, " ").trim());
const giorno = (v: Cella): string | null => {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t(v));
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
};

/** Versione (AAAA-MM) dal nome del file: "…_112026_…" = novembre 2026. */
export function versioneDaNome(nome: string): string | null {
  const m = /(?<!\d)(0[1-9]|1[0-2])(20\d\d)(?!\d)/.exec(nome);
  return m ? `${m[2]}-${m[1]}` : null;
}

/** Nomi delle colonne senza doppioni: "Descrizione" dopo "Mansione" diventa "Mansione: descrizione". */
export function nomiColonne(testa: Cella[]): string[] {
  const out: string[] = [], visti = new Map<string, number>();
  testa.forEach((v, i) => {
    let n = t(v) || `Colonna ${i + 1}`;
    if (n === "Descrizione" && i > 0) n = `${out[i - 1]}: descrizione`;
    const k = visti.get(n) ?? 0; visti.set(n, k + 1);
    out.push(k ? `${n} (${k + 1})` : n);
  });
  return out;
}

export function leggiLeogruppo(m: Cella[][]): { schede: SchedaHr[]; colonne: string[]; scartate: number } {
  const hr = m.findIndex((r) => r.some((v) => t(v) === "Codice Fiscale") && r.some((v) => t(v) === "Cognome"));
  if (hr < 0) throw new Error('non trovo le colonne "Codice Fiscale" e "Cognome": serve il file LeogruppoCompleto');
  const colonne = nomiColonne(m[hr]);
  const i = (n: string) => colonne.indexOf(n);
  const schede: SchedaHr[] = []; let scartate = 0;
  for (const r of m.slice(hr + 1)) {
    const cf = t(r[i("Codice Fiscale")]).toUpperCase();
    if (!cf) { if (r.some((v) => t(v))) scartate++; continue; }
    const dati: Record<string, string | number> = {};
    colonne.forEach((n, k) => {
      const v = r[k];
      if (v === null || v === undefined || t(v) === "") return;
      // le date arrivano come data, come testo o come numero seriale di Excel (letto dal browser)
      const eData = /\bData\b|Scadenza/i.test(n);
      dati[n] = typeof v === "number" ? (eData && v > 10000 && v < 80000 ? new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86400000)).toISOString().slice(0, 10) : v) : giorno(v) ?? t(v);
    });
    const fil = t(r[i("Fil/Dipendenza: descrizione")]);
    schede.push({ cf, matricola: t(r[i("Dipendente")]), cognome: t(r[i("Cognome")]), nome: t(r[i("Nome")]), station: /\b(D[A-Z]{2}\d)\b/.exec(fil)?.[1] ?? (/GLS/i.test(fil) ? "GLS" : ""), dati });
  }
  return { schede, colonne, scartate };
}

/** Età in anni compiuti a una data (AAAA-MM-GG). */
export function eta(nascita: string | null | undefined, al: string): number | null {
  if (!nascita || !/^\d{4}-\d{2}-\d{2}/.test(nascita)) return null;
  const a = Number(al.slice(0, 4)) - Number(nascita.slice(0, 4));
  return al.slice(5, 10) < nascita.slice(5, 10) ? a - 1 : a;
}

/** In forza secondo la scheda HR: la data di cessazione è scritta AAAA-MM-GG. La regola è quella dell'organico, `inForzaAl`. */
export const inForzaScheda = (cessazione: string, al: Date) => inForzaAl({ dataCessazione: /^\d{4}-\d{2}-\d{2}$/.test(cessazione) ? new Date(`${cessazione}T00:00:00Z`) : null }, al);
