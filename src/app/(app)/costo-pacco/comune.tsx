import type { TipoPeriodo } from "@/lib/costo-pacco/periods";

export const VISTE: { id: TipoPeriodo; label: string }[] = [
  { id: "mese", label: "Mese per mese" }, { id: "settimana_amazon", label: "Settimane di Amazon (da domenica)" }, { id: "settimana_iso", label: "Settimane da lunedì" },
];
export const vistaValida = (v?: string): TipoPeriodo => (VISTE.some((x) => x.id === v) ? (v as TipoPeriodo) : "mese");

export const eur = (n: number | null | undefined, dec = 0) => (n == null ? "—" : n.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: "always" }));
export const cpp = (n: number | null | undefined) => (n == null ? "—" : `${n.toLocaleString("it-IT", { minimumFractionDigits: 3, maximumFractionDigits: 3, useGrouping: "always" })} €`);
export const int = (n: number) => n.toLocaleString("it-IT", { useGrouping: "always" });
export const dataIt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** Etichetta del periodo con le date accanto (settimane ISO e Amazon hanno lo stesso numero ma un giorno diverso). */
export const etichettaPeriodo = (p: string, tipo: TipoPeriodo, da: string, a: string) =>
  tipo === "mese" ? new Date(`${p}-15T12:00:00Z`).toLocaleDateString("it-IT", { timeZone: "Europe/Rome", month: "short", year: "numeric" }) : `${p.slice(5)} (${dataIt(da)}–${dataIt(a)})`;
