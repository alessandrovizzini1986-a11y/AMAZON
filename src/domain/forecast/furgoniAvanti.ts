import { addGiorni } from "./settimane";
import { guardaAvanti, prevedi, provaStorico, type GiornoStorico } from "./previsioneRotte";

/**
 * Quanti furgoni serviranno nelle prossime settimane (titolare 28/12/2026: «non posso andare avanti e verificare quanti furgoni mi
 * serviranno con la rotta massima e la sua eventuale previsione dalle rotte effettive e il forecast dell'anno prima»).
 * Nessun conto nuovo: le massime sono quelle di `storicoMassime`, la stima da un anno fa è quella di «Guarda avanti».
 */
export const SETTIMANE_FURGONI = 26, SETTIMANE_PRIMA_FURGONI = 8;

export type RigaFurgoni = {
  domenica: string;
  /** rotta massima di una settimana già in fattura */ vera: number | null;
  /** stessa settimana di un anno fa: il giorno più pieno fatto, e quello che Amazon aveva previsto allora */ annoFa: number | null; annoFaPreviste: number | null;
  /** fatte un anno fa × andamento delle ultime otto settimane */ storico: number | null;
};
export type FurgoniAvanti = { ds: string; /** rotte massime di adesso ÷ un anno fa */ andamento: number | null; /** quanto sbaglia di solito la stima, in % */ errore: number | null; righe: RigaFurgoni[] };

export function furgoniAvanti(massime: GiornoStorico[], oggi: string, station: readonly string[], n = SETTIMANE_FURGONI, indietro = SETTIMANE_PRIMA_FURGONI): FurgoniAvanti[] {
  return station.map((ds) => {
    const c = prevedi(massime, oggi, "chiusura", [ds], station), d = prevedi(massime, oggi, "dopo", [ds], station);
    const a = guardaAvanti(massime, oggi, [ds], c.settimana, d.settimana, n - 1, indietro), f = a.andamento.fattore;
    return {
      ds, andamento: f, errore: provaStorico(massime, oggi, [ds]).errore,
      righe: a.settimane.map((x, i) => ({ domenica: x.domenica, vera: x.rotte, annoFa: x.annoFaRotte, annoFaPreviste: x.annoFaForecast, storico: i < indietro || x.annoFaRotte === null || f === null ? null : Math.round(x.annoFaRotte * f) })),
    };
  });
}

export type RigaServono = RigaFurgoni & { /** massima prevista adesso da Amazon; null = non c'è ancora */ previste: number | null; /** quanti ne servono: Amazon dove c'è, altrimenti la stima da un anno fa */ servono: number | null; da: "amazon" | "storico" | null };
/** Accanto a ogni settimana la previsione di Amazon in uso. Comanda Amazon; dove non c'è ancora vale la stima da un anno fa. */
export const conPreviste = (righe: readonly RigaFurgoni[], previste: (domenica: string) => number | null): RigaServono[] => righe.map((r) => {
  const p = previste(r.domenica);
  return { ...r, previste: p, servono: p ?? r.storico, da: p !== null ? "amazon" : r.storico !== null ? "storico" : null };
});

const tutti = (xs: (number | null)[]) => (xs.length && xs.every((x) => x !== null) ? xs.reduce<number>((a, x) => a + x!, 0) : null);
/** Più station insieme: si somma il giorno più pieno di ognuna. Se di una station il numero manca, manca anche la somma. */
export function insieme(per: readonly RigaServono[][]): RigaServono[] {
  if (!per.length) return [];
  return per[0].map((r, i) => {
    const xs = per.map((p) => p[i]), s = (k: "vera" | "annoFa" | "annoFaPreviste" | "storico" | "previste" | "servono") => tutti(xs.map((x) => x[k]));
    const servono = s("servono");
    return { domenica: r.domenica, vera: s("vera"), annoFa: s("annoFa"), annoFaPreviste: s("annoFaPreviste"), storico: s("storico"), previste: s("previste"), servono, da: servono === null ? null : xs.every((x) => x.da === "amazon") ? "amazon" : "storico" };
  });
}

/** La settimana in cui ne servono di più, da oggi in avanti. */
export const piuPiena = (righe: readonly RigaServono[], questa: string): RigaServono | null => righe.filter((r) => r.domenica >= questa && r.servono !== null).reduce<RigaServono | null>((m, r) => (r.servono! > (m?.servono ?? -1) ? r : m), null);
/** L'ultima settimana per cui Amazon ha dato le rotte. */
export const ultimaDiAmazon = (righe: readonly RigaServono[]): string | null => righe.filter((r) => r.previste !== null).at(-1)?.domenica ?? null;
export const fineSettimana = (domenica: string) => addGiorni(domenica, 6);
