import { GRUPPI_MEZZO, giornoDellaSettimana, type GruppoMezzo } from "@/domain/gls/controllo";

/**
 * Giornata tipo dell'autista di GLS (specifica del titolare §7; copia di `giornate_autista` e `giornata_tipo` del suo
 * calcolo di riferimento, `docs/gls/riferimento/calcolo.py`: stessi valori di `docs/gls/dati_2026/giornata_tipo_2026.json`).
 *
 * Per ogni palmare e giorno: gli orari del log (arrivo in magazzino E1, partenza U1, rientro E2, fine giro U2), delle
 * consegne (primo esito, metà, 95%) e dei ritiri (primo e ultimo). La giornata tipo è la **mediana** di ogni orario sulle
 * giornate del periodo: un rientro alle 22 non la sposta. Gli orari sono minuti dalla mezzanotte.
 */
export type RigaLogGiro = { data: string; pda: number; e1: number | null; u1: number | null; e2: number | null; u2: number | null };
export type ConsegnePalmare = { data: string; pda: number; conOra: number; prima: number | null; meta: number | null; fine95: number | null; fasce: Record<string, number> };
export type RitiriDellaZona = { data: string; zona: string; ore: number[] };
export type PannelloRiga = { data: string; pda: number | null; zona: string };

export type GiornataAutista = {
  data: string; pda: number; e1: number | null; u1: number | null; e2: number | null; u2: number | null;
  /** i quattro orari del log ci sono tutti e sono in ordine: solo allora entrano nella giornata tipo */
  orariValidi: boolean;
  nConsegne: number; primaConsegna: number | null; metaConsegne: number | null; fineConsegne: number | null;
  nRitiri: number; primoRitiro: number | null; ultimoRitiro: number | null;
  fasceConsegne: Record<number, number>; fasceRitiri: Record<number, number>;
  /** il gruppo di mezzo della rotta; null = il palmare quel giorno non ha una riga nel mandato */
  gruppo: GruppoMezzo | null;
};

const chiave = (data: string, pda: number) => `${data}|${pda}`;

/**
 * Una riga per palmare e giorno.
 * - Log: se ha fatto due giri, il primo E1 e U1 e gli ultimi E2 e U2.
 * - Consegne: primo esito, metà e 95% arrivano già contati dal caricamento (`consegnePerPda`). **Fine consegne è il 95%,
 *   non l'ultimo esito**: uno o due esiti si chiudono in sede dopo il rientro e farebbero sembrare la giornata più lunga.
 * - Ritiri: il ritiro ha la zona, non il palmare. La zona si lega al palmare con il pannello dello stesso giorno, e solo
 *   se quel giorno la zona è di un palmare solo; gli altri esiti restano fuori (non si indovina di chi sono).
 */
export function giornateAutista(log: readonly RigaLogGiro[], consegne: readonly ConsegnePalmare[], ritiri: readonly RitiriDellaZona[], pannello: readonly PannelloRiga[], gruppoDi: ReadonlyMap<string, GruppoMezzo>): GiornataAutista[] {
  type Bozza = Omit<GiornataAutista, "orariValidi" | "nRitiri" | "primoRitiro" | "ultimoRitiro" | "fasceRitiri" | "gruppo"> & { oreRitiri: number[] };
  const G = new Map<string, Bozza>();
  const rec = (data: string, pda: number) => { const k = chiave(data, pda); let r = G.get(k); if (!r) { r = { data, pda, e1: null, u1: null, e2: null, u2: null, nConsegne: 0, primaConsegna: null, metaConsegne: null, fineConsegne: null, fasceConsegne: {}, oreRitiri: [] }; G.set(k, r); } return r; };
  for (const l of log) {
    const r = rec(l.data, l.pda);
    for (const [k, f] of [["e1", Math.min], ["u1", Math.min], ["e2", Math.max], ["u2", Math.max]] as const) { const v = l[k]; if (v !== null) r[k] = r[k] === null ? v : f(r[k]!, v); }
  }
  for (const c of consegne) {
    if (!c.conOra) continue;
    const r = rec(c.data, c.pda);
    r.nConsegne = c.conOra; r.primaConsegna = c.prima; r.metaConsegne = c.meta; r.fineConsegne = c.fine95;
    r.fasceConsegne = Object.fromEntries(Object.entries(c.fasce).map(([k, v]) => [Number(k), v]));
  }
  const palmariDellaZona = new Map<string, Set<number>>();
  for (const p of pannello) if (p.pda !== null) { const k = `${p.data}|${p.zona}`; palmariDellaZona.set(k, (palmariDellaZona.get(k) ?? new Set()).add(p.pda)); }
  for (const z of ritiri) {
    const pp = palmariDellaZona.get(`${z.data}|${z.zona}`);
    if (!z.ore.length || !pp || pp.size !== 1) continue;
    rec(z.data, [...pp][0]).oreRitiri.push(...z.ore);
  }
  return [...G.values()].sort((a, b) => a.data.localeCompare(b.data) || a.pda - b.pda).map(({ oreRitiri, ...r }) => {
    const ore = [...oreRitiri].sort((a, b) => a - b), fasce: Record<number, number> = {};
    for (const m of ore) { const k = Math.floor(m / 30) * 30; fasce[k] = (fasce[k] ?? 0) + 1; }
    const seq = [r.e1, r.u1, r.e2, r.u2];
    return { ...r, nRitiri: ore.length, primoRitiro: ore[0] ?? null, ultimoRitiro: ore.at(-1) ?? null, fasceRitiri: fasce, gruppo: gruppoDi.get(chiave(r.data, r.pda)) ?? null,
      orariValidi: seq.every((x) => x !== null) && seq.every((x, i) => i === 0 || seq[i - 1]! <= x!) };
  });
}

/** Mediana (la media dei due di mezzo quando sono pari). */
export function mediana(v: readonly number[]): number | null {
  if (!v.length) return null;
  const s = [...v].sort((a, b) => a - b), m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
/** Arrotonda al minuto come il calcolo di riferimento: le mezze vanno al pari (9:30,5 → 9:30, 9:31,5 → 9:32). */
export function alMinuto(x: number): number {
  const giu = Math.floor(x), resto = x - giu;
  return resto > 0.5 ? giu + 1 : resto < 0.5 ? giu : giu % 2 === 0 ? giu : giu + 1;
}
export const hhmm = (m: number | null | undefined) => (m == null ? "—" : `${String(Math.floor(alMinuto(m) / 60)).padStart(2, "0")}:${String(alMinuto(m) % 60).padStart(2, "0")}`);
/** Una durata in parole: «44 minuti», «7 ore e 8 minuti». */
export const durataScritta = (m: number | null | undefined) => (m == null ? "—" : m < 60 ? `${m} minuti` : `${Math.floor(m / 60)} ${Math.floor(m / 60) === 1 ? "ora" : "ore"}${m % 60 ? ` e ${m % 60} ${m % 60 === 1 ? "minuto" : "minuti"}` : ""}`);

export const ORARI = ["e1", "u1", "primaConsegna", "metaConsegne", "fineConsegne", "primoRitiro", "ultimoRitiro", "e2", "u2"] as const;
export type Orario = (typeof ORARI)[number];
export const NOME_ORARIO: Record<Orario, string> = { e1: "Arrivo in magazzino", u1: "Partenza", primaConsegna: "Prima consegna", metaConsegne: "Metà delle consegne", fineConsegne: "Fine consegne", primoRitiro: "Primo ritiro", ultimoRitiro: "Ultimo ritiro", e2: "Rientro", u2: "Fine giro" };
const DEL_LOG: readonly Orario[] = ["e1", "u1", "e2", "u2"];

export type GiornataTipo = {
  gruppo: GruppoMezzo | "TOTALE";
  /** su quante giornate è calcolata, e quante di queste hanno gli orari del log validi, le consegne, i ritiri */
  giornate: number; conLog: number; conConsegne: number; conRitiri: number;
  /** mediana di ogni orario, in minuti dalla mezzanotte (può finire a mezzo minuto: si arrotonda scrivendola) */
  orari: Record<Orario, number | null>;
  /** mediane delle durate, in minuti interi: carico (U1 − E1), in giro (E2 − U1), giornata (U2 − E1) */
  caricoMin: number | null; inGiroMin: number | null; giornataMin: number | null;
  /** quota degli esiti per mezz'ora sul totale del gruppo (chiave = minuti dalla mezzanotte) */
  fasceConsegne: { minuti: number; quota: number }[]; fasceRitiri: { minuti: number; quota: number }[];
};

/**
 * La giornata tipo nel totale e per gruppo di mezzo. Entrano solo le giornate di una rotta abbinata a un gruppo nostro
 * (non «Terzi», e non i palmari senza riga nel mandato), di base da lunedì a venerdì. Gli orari del log entrano solo
 * dalle giornate con i quattro orari completi e in ordine.
 */
export function giornataTipo(giornate: readonly GiornataAutista[], soloFeriali = true): GiornataTipo[] {
  const sel = giornate.filter((g) => g.gruppo && g.gruppo !== "TERZI" && (!soloFeriali || giornoDellaSettimana(g.data) < 5));
  const out: GiornataTipo[] = [];
  for (const nome of ["TOTALE", ...GRUPPI_MEZZO.filter((x) => x !== "TERZI")] as const) {
    const gg = nome === "TOTALE" ? sel : sel.filter((g) => g.gruppo === nome);
    if (!gg.length) continue;
    const validi = gg.filter((g) => g.orariValidi);
    const orari = Object.fromEntries(ORARI.map((k) => [k, mediana((DEL_LOG.includes(k) ? validi : gg).map((g) => g[k]).filter((x): x is number => x !== null))])) as Record<Orario, number | null>;
    const dur = (f: (g: GiornataAutista) => number) => { const m = mediana(validi.map(f)); return m === null ? null : alMinuto(m); };
    const fasce = (campo: "fasceConsegne" | "fasceRitiri") => {
      const c = new Map<number, number>();
      for (const g of gg) for (const [k, v] of Object.entries(g[campo])) c.set(Number(k), (c.get(Number(k)) ?? 0) + v);
      const tot = [...c.values()].reduce((s, x) => s + x, 0);
      return tot ? [...c].sort(([a], [b]) => a - b).map(([minuti, v]) => ({ minuti, quota: v / tot })) : [];
    };
    out.push({
      gruppo: nome, giornate: gg.length, conLog: validi.length, conConsegne: gg.filter((g) => g.nConsegne > 0).length, conRitiri: gg.filter((g) => g.nRitiri > 0).length, orari,
      caricoMin: dur((g) => g.u1! - g.e1!), inGiroMin: dur((g) => g.e2! - g.u1!), giornataMin: dur((g) => g.u2! - g.e1!), fasceConsegne: fasce("fasceConsegne"), fasceRitiri: fasce("fasceRitiri"),
    });
  }
  return out;
}

/** I tratti della giornata per il disegno della fascia oraria, in ordine: da che minuto a che minuto. Un tratto senza i due orari manca. */
export const TRATTI = ["carico", "viaggio", "consegne", "ritiri", "rientro", "chiusura"] as const;
export type Tratto = (typeof TRATTI)[number];
export const NOME_TRATTO: Record<Tratto, string> = { carico: "Carico in magazzino", viaggio: "Viaggio verso la zona", consegne: "Consegne", ritiri: "Ritiri", rientro: "Rientro", chiusura: "Chiusura in magazzino" };
export function trattiDella(t: GiornataTipo): { tratto: Tratto; da: number; a: number }[] {
  const o = t.orari, ultimo = Math.max(o.fineConsegne ?? -1, o.ultimoRitiro ?? -1);
  const coppie: [Tratto, number | null, number | null][] = [["carico", o.e1, o.u1], ["viaggio", o.u1, o.primaConsegna], ["consegne", o.primaConsegna, o.fineConsegne], ["ritiri", o.primoRitiro, o.ultimoRitiro], ["rientro", ultimo >= 0 ? ultimo : null, o.e2], ["chiusura", o.e2, o.u2]];
  return coppie.filter((c): c is [Tratto, number, number] => c[1] !== null && c[2] !== null && c[2] > c[1]).map(([tratto, da, a]) => ({ tratto, da, a }));
}
