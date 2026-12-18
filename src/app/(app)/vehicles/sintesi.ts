import { giorniA, type TipoScadenza } from "@/domain/flotta/scadenze";

/**
 * Sintesi in testa a Mezzi → Elenco (titolare 18/12/2026: «prima la sintesi, il resto si apre»).
 * Nessun conto nuovo: si lavora sui mezzi che la pagina ha già letto per l'elenco.
 */

export type MezzoConDate = {
  id: string; targa: string; station: string; stato: string; proprieta: boolean;
  /** date AAAA-MM-GG, null = non scritta nella scheda */
  scadenzaBollo: string | null; prossimaRevisione: string | null; scadenzaAssicurazione: string | null;
};
export type ScadenzaElenco = { vehicleId: string; targa: string; station: string; tipo: TipoScadenza; scadenza: string; /** giorni da oggi: negativo = già scaduta */ giorni: number };

/** Entro quanti giorni una scadenza è «vicina»: la stessa soglia del semaforo dei Controlli e del primo avviso. */
export const GIORNI_VICINA = 30;

/**
 * Bollo, revisione e assicurazione dei mezzi in elenco, dalla più vicina. Stessa regola di `scadenzeMezzi`
 * (src/lib/flotta/scadenze.ts): solo i non dismessi; bollo e assicurazione di chi ha la data; la revisione solo dei mezzi
 * di proprietà (quella dei mezzi a noleggio la segue il noleggiatore). Un mezzo senza date non compare: manca, non è «a posto».
 */
export function scadenzeElenco(mezzi: MezzoConDate[], oggi: string): { tutte: ScadenzaElenco[]; vicine: ScadenzaElenco[]; scadute: number } {
  const tutte = mezzi.filter((m) => m.stato !== "DISMESSO").flatMap((m) =>
    ([["BOLLO", m.scadenzaBollo], ["REVISIONE", m.proprieta ? m.prossimaRevisione : null], ["ASSICURAZIONE", m.scadenzaAssicurazione]] as [TipoScadenza, string | null][])
      .filter((x): x is [TipoScadenza, string] => !!x[1])
      .map(([tipo, d]) => ({ vehicleId: m.id, targa: m.targa, station: m.station, tipo, scadenza: d.slice(0, 10), giorni: giorniA(oggi, d) })))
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
export const pl = (n: number, uno: string, tanti: string) => `${n.toLocaleString("it-IT")} ${n === 1 ? uno : tanti}`;
