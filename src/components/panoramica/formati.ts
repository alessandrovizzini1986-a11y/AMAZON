/**
 * Come si scrive un numero nei grafici delle panoramiche. File a parte (non «use client») perché lo usano anche le pagine
 * dal server: una funzione di un file «use client» dal server non si può chiamare.
 */
export type Formato = "euro" | "euro2" | "euro3" | "numero" | "numero1" | "pct";
export function fmt(x: number | null | undefined, f: Formato): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const n = (d: number) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions);
  return f === "euro" ? `${n(0)} €` : f === "euro2" ? `${n(2)} €` : f === "euro3" ? `${n(3)} €` : f === "pct" ? `${n(1)}%` : f === "numero1" ? n(1) : n(0);
}
