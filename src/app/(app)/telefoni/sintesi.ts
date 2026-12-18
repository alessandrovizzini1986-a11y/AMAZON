import type { Riepilogo } from "./riepilogo";

/**
 * La sintesi in testa a Telefoni e SIM (titolare 18/12/2026: prima i numeri e un grafico, il resto si apre). Nessun conto
 * nuovo: sono le righe di `riepiloga`, che la pagina ha già, messe in fila per i numeri grandi e per le barre.
 */
export type BarraStation = { station: string; /** assegnati, a rotazione, di scorta, stato non indicato: sommati danno i telefoni attivi */ parti: [number, number, number, number]; sim: number };

export type SintesiTelefoni = {
  /** nessun file caricato: i numeri mancano, non sono zero */
  vuoto: boolean;
  /** telefoni e SIM attivi che nessun file mette in una station */
  senzaStation: { telefoni: number; sim: number };
  /** una barra per station vera (quelle «senza station» stanno nel loro numero) */
  barre: BarraStation[];
  /** i totali della tabella per station, per la riga di riassunto */
  totale: { attivi: number; assegnati: number; rotazione: number; scorta: number; nonIndicato: number; dismessi: number; sim: number };
  simDismesse: number;
};

export function sintesiTelefoni(R: Riepilogo): SintesiTelefoni {
  const senza = R.station.find((r) => r.s === "?");
  const tot = (k: "att" | "ass" | "rot" | "sco" | "nd" | "dis" | "sim") => R.station.reduce((a, r) => a + r[k], 0);
  return {
    vuoto: R.sim === 0 && R.telefoni === 0,
    senzaStation: { telefoni: senza?.att ?? 0, sim: senza?.sim ?? 0 },
    barre: R.station.filter((r) => r.s !== "?").map((r) => ({ station: r.s, parti: [r.ass, r.rot, r.sco, r.nd], sim: r.sim })),
    totale: { attivi: tot("att"), assegnati: tot("ass"), rotazione: tot("rot"), scorta: tot("sco"), nonIndicato: tot("nd"), dismessi: tot("dis"), sim: tot("sim") },
    simDismesse: R.sim - R.simAttive,
  };
}
