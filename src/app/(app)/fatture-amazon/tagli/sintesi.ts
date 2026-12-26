import type { GruppoTagli } from "@/domain/fatture/tagli";

const num = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions);
const pct = (p: number) => `${(p * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%`;
const conArticolo = (giorno: string) => `${giorno === "domenica" ? "la" : "il"} ${giorno}`;

/**
 * La risposta in testa a Tagli della mattina. La percentuale è tagliate ÷ (fatturate + tagliate): si dice «delle rotte», mai
 * «delle previste», che nel resto del sito è il forecast. `anno` null = tutti gli anni. Senza tagli la frase è `fraseSenzaTagli`.
 */
export function fraseTagli(x: { anno: number | null; tot: GruppoTagli; giorno: GruppoTagli | null; station: string | null }): string {
  const { tot } = x, quando = x.anno === null ? "In tutti gli anni" : `Nel ${x.anno}`;
  const quante = tot.tagliate === 1 ? "1 rotta" : `${num(tot.tagliate)} rotte`;
  return `${quando} Amazon ha tagliato la mattina ${quante}${x.station ? ` a ${x.station}` : ""}${tot.pct === null ? "" : ` (${pct(tot.pct)} delle rotte)`}.${x.giorno ? ` Taglia di più ${conArticolo(x.giorno.nome)}.` : ""}`;
}
