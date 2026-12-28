import type { MeseAvanti } from "@/lib/riunione";
import type { TipoRotta } from "@/domain/forecast/previsioneRotte";
import { aMese } from "@/lib/mesi";

export const NOMI_TIPI: readonly [TipoRotta, string][] = [["next", "Next"], ["same", "Same day"], ["mfn", "SWA/Micro"]];
export const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : Math.round(x).toLocaleString("it-IT", { useGrouping: "always" }));
export const pctBreve = (x: number) => `${x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%`;

export function confronto(ora: number | null, allora: number | null): string | null {
  if (ora === null || !allora) return null;
  const d = Math.round(ora) - Math.round(allora);
  return d === 0 ? "uguale" : `${num(Math.abs(d))} in ${d > 0 ? "più" : "meno"} (${pctBreve(Math.abs(d) / allora * 100)})`;
}

/** La risposta in testa: rotte e giorno più pieno del mese prossimo, con il confronto di un anno prima. */
export function fraseMese(m: MeseAvanti, ds: string | null): string {
  const quando = aMese(m.chiave), Q = quando[0].toUpperCase() + quando.slice(1), chi = ds ? `${ds} dovrebbe` : "dovremmo";
  if (m.rotte.ora === null || m.giorniSenza > 1) return `${Q} non lo so ancora: Amazon non ha dato le rotte di ${m.giorniSenza ? `${m.giorniSenza} giorni` : "quel mese"}.`;
  const c = confronto(m.rotte.ora, m.rotte.annoFa), an = Number(m.chiave.slice(0, 4)) - 1;
  const max = m.massime.ora === null ? "" : ` Nel giorno più pieno ${ds ? "servono" : "servono, sommando le station,"} ${num(m.massime.ora)} furgoni.`;
  return `${Q} ${chi} fare circa ${num(m.rotte.ora)} rotte${c ? `: ${c === "uguale" ? "come nel" : `${c} rispetto al`} ${an}` : ""}.${max}`;
}

/** I tipi cominciati dopo un anno fa non si possono ricavare da lì: la stima ne è priva, e si dice. */
export const chiMancaBase = (nuovi: readonly TipoRotta[]): string | null => (nuovi.length ? `Qui mancano ${NOMI_TIPI.filter(([t]) => nuovi.includes(t)).map(([, n]) => n).join(" e ")} di chi un anno fa non ne faceva: il numero è un po' basso.` : null);
