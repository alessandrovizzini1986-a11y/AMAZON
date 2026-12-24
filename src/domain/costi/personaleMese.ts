/**
 * Costo del personale Amazon per mese, popolazione (SIC/STD) e station: una regola sola per Conto economico e Cruscotto.
 *
 * Ordine delle fonti, per mese e popolazione (SIC e STD separati):
 * 1. contabilità (consuntivo contabile, gruppi PERSONALE_SIC + PERSONALE_ALTRO per i SIC, PERSONALE_STD per gli STD);
 * 2. consuntivo riconciliato in Costo del personale Amazon → Consuntivo;
 * 3. ultima stima salvata in Costo del personale → Fine mese.
 *
 * Competenza SIC: il costo SIC del mese M è la busta pagata il 27 di M (base di M + istituti di M-1), come la stima
 * SIC salvata con la regola nuova. La riconciliazione SIC salvata sul mese M-1 contiene proprio la paga del 27 di M,
 * quindi vale per M. Le stime salvate con la regola vecchia ("busta del mese dopo") valgono per il mese dopo.
 */
export type PopPersonale = "SIC" | "STD";
export type FontePersonale = "contabilità" | "consuntivo" | "stima";
export type StimaPersonale = { mese: string; pop: PopPersonale; station: string; importo: number; creataIl: number; regolaNuova: boolean };
export type RicPersonale = { mese: string; pop: PopPersonale; station: string; importo: number; creataIl: number };
export type ContabilitaPersonale = { mese: string; ds: string; gruppo: string; importo: number };
export type CostoPersonaleMese = { mese: string; pop: PopPersonale; ds: string; importo: number; fonte: FontePersonale };

const spostaMese = (m: string, d: number) => { const [a, b] = m.split("-").map(Number); const t = a * 12 + (b - 1) + d; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`; };

/** Righe dell'ultima versione salvata (stesso creataIl) tra quelle date. */
function ultima<T extends { creataIl: number }>(xs: T[]): T[] {
  if (!xs.length) return [];
  const t = Math.max(...xs.map((x) => x.creataIl));
  return xs.filter((x) => x.creataIl === t);
}

export function costoPersonaleMesi(
  mesi: string[],
  x: { stime: StimaPersonale[]; ric: RicPersonale[]; contabilita: ContabilitaPersonale[] },
  ds: (station: string) => string = (s) => s,
): CostoPersonaleMese[] {
  const out: CostoPersonaleMese[] = [];
  for (const m of mesi) {
    for (const pop of ["SIC", "STD"] as const) {
      const gruppi = pop === "SIC" ? ["PERSONALE_SIC", "PERSONALE_ALTRO"] : ["PERSONALE_STD"];
      const cont = x.contabilita.filter((c) => c.mese === m && gruppi.includes(c.gruppo));
      // per i SIC la contabilità vale solo se c'è la voce principale (non solo buoni pasto o altro)
      if (cont.length && cont.some((c) => c.gruppo === gruppi[0])) { for (const c of cont) out.push({ mese: m, pop, ds: ds(c.ds), importo: c.importo, fonte: "contabilità" }); continue; }
      const meseRic = pop === "SIC" ? spostaMese(m, -1) : m;
      const rr = ultima(x.ric.filter((r) => r.pop === pop && r.mese === meseRic));
      if (rr.length) { for (const r of rr) out.push({ mese: m, pop, ds: ds(r.station), importo: r.importo, fonte: "consuntivo" }); continue; }
      let ss = ultima(x.stime.filter((s) => s.pop === pop && s.mese === m && (pop === "STD" || s.regolaNuova)));
      if (!ss.length && pop === "SIC") ss = ultima(x.stime.filter((s) => s.pop === "SIC" && s.mese === spostaMese(m, -1) && !s.regolaNuova));
      for (const s of ss) out.push({ mese: m, pop, ds: ds(s.station), importo: s.importo, fonte: "stima" });
    }
  }
  return out;
}
