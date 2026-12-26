import { giorniA, scadenzeDeiMezzi, type MezzoConDate, type ScadenzaMezzo } from "@/domain/flotta/scadenze";

/**
 * Sintesi in testa a Mezzi → Elenco dei furgoni (titolare 18/12/2026: «prima la sintesi, il resto si apre»).
 * Nessun conto nuovo: si lavora sui mezzi che la pagina ha già letto per l'elenco.
 */

export type { MezzoConDate };
export type ScadenzaElenco = ScadenzaMezzo & { /** giorni da oggi: negativo = già scaduta */ giorni: number };

/** Entro quanti giorni una scadenza è «vicina»: la stessa soglia del semaforo dei Controlli e del primo avviso. */
export const GIORNI_VICINA = 30;

/**
 * Bollo, revisione e assicurazione dei mezzi in elenco, dalla più vicina. Quali contano lo dice `scadenzeDeiMezzi`
 * (src/domain/flotta/scadenze.ts), la stessa regola del semaforo e degli avvisi.
 */
export function scadenzeElenco(mezzi: MezzoConDate[], oggi: string): { tutte: ScadenzaElenco[]; vicine: ScadenzaElenco[]; scadute: number } {
  const tutte = scadenzeDeiMezzi(mezzi).map((s) => ({ ...s, giorni: giorniA(oggi, s.scadenza) }))
    .sort((a, b) => a.giorni - b.giorni || a.targa.localeCompare(b.targa));
  const vicine = tutte.filter((s) => s.giorni <= GIORNI_VICINA);
  return { tutte, vicine, scadute: vicine.filter((s) => s.giorni < 0).length };
}

/** «scaduta da 3 giorni», «oggi», «domani», «tra 12 giorni». */
export const quando = (giorni: number) => (giorni < -1 ? `scaduta da ${-giorni} giorni` : giorni === -1 ? "scaduta ieri" : giorni === 0 ? "oggi" : giorni === 1 ? "domani" : `tra ${giorni} giorni`);

/**
 * Un collegamento che porta a un punto di questa stessa pagina, con gli stessi filtri, diventa solo l'ancora («#elenco»):
 * così il browser avvisa del cambio di ancora e la sezione chiusa si apre da sola. Con filtri diversi resta l'indirizzo intero.
 */
export function ancoraSeQui(href: string, pagina: string, parametri: Record<string, string | undefined>): string {
  const i = href.indexOf("#");
  if (i < 0) return href;
  const [percorso, query = ""] = href.slice(0, i).split("?");
  if (percorso !== pagina) return href;
  const ordina = (p: URLSearchParams) => [...p.entries()].filter(([, v]) => v !== "").map(([k, v]) => `${k}=${v}`).sort().join("&");
  const qui = new URLSearchParams(Object.entries(parametri).filter((x): x is [string, string] => !!x[1]));
  return ordina(new URLSearchParams(query)) === ordina(qui) ? href.slice(i) : href;
}

/** «1 mezzo», «3 mezzi». */
export const pl = (n: number, uno: string, tanti: string) => `${n.toLocaleString("it-IT", { useGrouping: "always" })} ${n === 1 ? uno : tanti}`;
