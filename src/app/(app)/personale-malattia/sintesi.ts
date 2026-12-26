import { etichettaMese, meseSpostato } from "@/lib/mesi";

const eur = (n: number) => `${Math.round(n).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const nome = (m: string) => etichettaMese(m).toLowerCase();

/** I mesi in una frase: «nelle paghe di novembre 2026», «nelle paghe da gennaio a novembre 2026»; se in mezzo ne manca uno, l'elenco. */
export function nelPayroll(mesi: string[]): string {
  const m = [...new Set(mesi)].sort();
  if (!m.length) return "";
  if (m.length === 1) return `nelle paghe di ${nome(m[0])}`;
  const corto = (x: string) => (x.slice(0, 4) === m.at(-1)!.slice(0, 4) ? nome(x).split(" ")[0] : nome(x));
  if (m.length > 2 && m.every((x, i) => !i || meseSpostato(m[i - 1], 1) === x)) return `nelle paghe da ${corto(m[0])} a ${nome(m.at(-1)!)}`;
  return `nelle paghe di ${m.slice(0, -1).map(corto).join(", ")} e ${nome(m.at(-1)!)}`;
}

/**
 * La frase in testa a «Costo della malattia»: il primo numero della pagina, detto per intero (infortuni e oneri compresi, solo i
 * payroll caricati). I filtri cambiano il numero: la frase dice di chi parla.
 */
export function fraseMalattia(x: { costo: number; carenza: number; lordo: number; mesi: string[]; station: string; /** persone rimaste con la ricerca o con il filtro della carenza ridotta; null = nessun filtro */ filtrate: number | null }): string {
  const di = x.station ? ` di ${x.station}` : "";
  if (x.filtrate === 0) return `Con questi filtri non c'è nessuna persona${di}.`;
  const chi = x.filtrate === null ? `dei dipendenti${di}` : x.filtrate === 1 ? `della persona in elenco${di}` : `delle ${x.filtrate} persone in elenco${di}`;
  return `La malattia e gli infortuni ${chi} sono costati ${eur(x.costo)}, con oneri, ${nelPayroll(x.mesi)}.${x.lordo > 0 && x.carenza / x.lordo > 0.5 ? ` Più della metà${Math.round((x.carenza / x.lordo) * 100) > 50 ? ` (${Math.round((x.carenza / x.lordo) * 100)}%, al lordo)` : ""} viene dai primi tre giorni di ogni malattia, che paga l'azienda.` : ""}`;
}
