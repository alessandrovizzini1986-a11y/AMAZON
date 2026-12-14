/**
 * Chiamata diretta dal sito (Portali fornitori): link tel: con il numero e i tasti da premere dopo la risposta.
 * Ogni gruppo di tasti (separati da spazio: "2 9918#" = opzione 2, poi il PIN) parte dopo una pausa di circa 6 secondi
 * (tre virgole: ogni virgola è una pausa di circa 2 secondi su iPhone e Android). Il # va scritto %23 nel link.
 */
export const PAUSA = ",,,";

/** Solo cifre, con il + davanti se c'è: "800 426 426" → "800426426", "+39 06 65192085" → "+390665192085". */
export function numeroPulito(numero: string): string {
  const t = numero.trim();
  const cifre = t.replace(/[^\d]/g, "");
  return (t.startsWith("+") ? "+" : "") + cifre;
}

/** Gruppi di tasti validi (cifre, * e #), nell'ordine in cui vanno premuti. */
export function gruppiToni(toni: string | null | undefined): string[] {
  return (toni ?? "").split(/[\s,;]+/).map((g) => g.replace(/[^\d*#]/g, "")).filter(Boolean);
}

/** Link tel: da aprire con un tocco. Null se il numero non ha cifre. */
export function linkChiamata(numero: string | null | undefined, toni?: string | null): string | null {
  const n = numeroPulito(numero ?? "");
  if (!/\d{3,}/.test(n)) return null;
  const extra = gruppiToni(toni).map((g) => PAUSA + g).join("");
  return `tel:${n}${extra}`.replace(/#/g, "%23");
}

/** Testo per chi compone a mano: "poi premi 2, poi 9918#". */
export function istruzioniToni(toni: string | null | undefined): string {
  const g = gruppiToni(toni);
  return g.length ? `poi premi ${g.join(", poi ")}` : "";
}
