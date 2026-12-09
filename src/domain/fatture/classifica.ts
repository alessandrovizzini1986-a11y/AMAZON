/**
 * Classe di una riga di fattura dalla descrizione (SPEC §5.3): regole in ordine,
 * la prima che combacia con l'inizio della descrizione vince.
 */
export const CLASSI = [
  "SD_A", "SD_B", "SD_C", "SD_ALTRO", "ND_ORDT", "ND_SWA", "ND_CARGOBIKE", "ND_MICRO", "ND_STANDARD",
  "EXTRA_CARBURANTE", "EXTRA_BONUS", "EXTRA_ABORT", "EXTRA_TRAINING", "EXTRA_PDR", "EXTRA_INCENTIVI", "EXTRA_ALTRO",
] as const;
export type Classe = (typeof CLASSI)[number];

const REGOLE: [Classe, string[]][] = [
  // le 5 ore (e 5 ore e 30) sono giro A, "Block of Hours 4" è giro B (indicazione del titolare, 9/12/2026)
  ["SD_A", ["Sameday Parcel - Block of 6", "Sameday Parcel - Block of 5"]],
  // "Block of Hours 3" (DVN1) è SAME B nella MACROAREA del foglio del titolare
  ["SD_B", ["Multi-Use", "Sameday Parcel - Block of 4", "Sameday Parcel - Block of Hours 3", "Sameday Parcel - Block of Hours 4"]],
  ["SD_C", ["Sameday Parcel - Block of 3"]],
  ["SD_ALTRO", ["Sameday"]],
  ["ND_ORDT", ["ORDT"]],
  ["ND_SWA", ["MFN Pickup"]],
  ["ND_CARGOBIKE", ["Cargo Electric"]],
  ["ND_MICRO", ["Micro Oversize"]],
  ["ND_STANDARD", ["Standard Parcel", "Nursery Route", "Rescue", "Box Truck"]],
  ["EXTRA_CARBURANTE", ["FuelAllowance", "Fuel Allowance"]],
  ["EXTRA_BONUS", ["DSP Bonus Coverage"]],
  ["EXTRA_ABORT", ["AMZL Late Cancel"]],
  ["EXTRA_TRAINING", ["Training"]],
  // PDR = Premio di Risultato: categoria a sé, va prima di "Incentiv" (la descrizione è "Incentives - Premio di Risultato")
  ["EXTRA_PDR", ["Incentives - Premio di Risultato", "Premio di Risultato", "PDR"]],
  ["EXTRA_INCENTIVI", ["OTR", "Incentiv", "Pedaggi", "Parcheggi", "Modifiche - Pedaggi"]],
];

/** Varianti di scrittura di Amazon riportate alla forma solita: "Sameday Parcel Block of 3 Hours" senza trattino, "Minuti". */
export const normalizzaVoce = (descrizione: string) => descrizione.trim()
  .replace(/^Sameday Parcel Block/i, "Sameday Parcel - Block")
  .replace(/\bMinuti\b/g, "Minutes");

export function classifica(descrizione: string): Classe {
  const d = normalizzaVoce(descrizione);
  for (const [classe, prefissi] of REGOLE) if (prefissi.some((p) => d.startsWith(p))) return classe;
  return "EXTRA_ALTRO";
}

/** Rotta = classe ND_* o SD_* (conta nelle rotte e nella tariffa). */
export const isRotta = (c: string) => c.startsWith("ND_") || c.startsWith("SD_");

/**
 * Classe e quantità da salvare per una riga di fattura. Le "Modifiche" delle rotte (indicazione del titolare, 9/12/2026):
 * - "Modifiche - <rotta> - AMZL Late Cancel…" = la rotta è stata pagata come cancellazione tardiva → EXTRA_ABORT;
 * - "Modifiche - <rotta> - <stessa rotta>" = correzione del prezzo di una rotta già fatturata → classe della rotta (i soldi
 *   vanno nel suo fatturato) ma quantità 0: le rotte sono già contate nella fattura originale.
 * Le altre righe: `classifica` e la quantità della fattura.
 */
export function classificaRiga(descrizione: string, quantita: number): { classe: Classe; quantita: number } {
  const d = normalizzaVoce(descrizione);
  const m = /^modifiche - (.+)$/i.exec(d);
  if (m) {
    const resto = m[1].trim();
    if (/ - AMZL Late Cancel/i.test(resto)) return { classe: "EXTRA_ABORT", quantita };
    const n = (resto.length - 3) / 2;
    if (Number.isInteger(n) && n > 0 && resto.slice(n, n + 3) === " - " && resto.slice(0, n) === resto.slice(n + 3)) {
      const c = classifica(resto.slice(0, n));
      if (isRotta(c)) return { classe: c, quantita: 0 };
    }
  }
  return { classe: classifica(d), quantita };
}
