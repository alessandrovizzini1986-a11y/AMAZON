import { aMese, etichettaMese } from "@/lib/mesi";
import type { RigaCruscotto, SettimanaRottaMax } from "@/domain/cruscotto";
import type { Novita } from "@/lib/novita";

/**
 * «Cosa è cambiato» senza le notti che il riquadro «Furgoni a casa di un lavoratore», subito sopra, elenca già (stesso giorno
 * e stessa targa). Restano le notti degli altri giorni e quelle giustificate o confermate. Se il riquadro non si è letto,
 * `mostrate` è vuoto e non si toglie niente. Si filtra prima di tagliare l'elenco e di contare le altre.
 */
export function senzaNottiGiaMostrate(novita: Novita[], mostrate: { giorno: string; targa: string }[]): Novita[] {
  const gia = new Set(mostrate.map((n) => `${n.giorno}|${n.targa}`));
  return novita.filter((n) => !n.targa || !gia.has(`${n.giorno}|${n.targa}`));
}

/**
 * Le sezioni che ripetono i numeri in testa e la riga «Totale» delle station stanno chiuse (titolare 24/12/2026): la riga
 * chiusa dice i loro numeri. Quello che era giallo o rosso dentro la sezione si legge da fuori, in `avviso`. Nessun conto
 * nuovo: un numero che manca è «—», mai zero.
 */
export type Riassunto = { testo: string; avviso?: string; tono?: "warn" | "danger" };

const cifre = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as Intl.NumberFormatOptions);
const n = (x: number | null | undefined) => (x == null ? "—" : cifre(x));
const euro = (x: number | null | undefined, d = 0) => (x == null ? "—" : `${cifre(x, d)} €`);
const perc = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${cifre(Math.abs(x), 1)}%`;
const elenco = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} e ${xs.at(-1)}` : xs[0] ?? "");
const mese = (m: string) => etichettaMese(m).toLowerCase();
const maiuscola = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Da qui in giù le rotte della settimana contro il forecast sono in giallo. */
export const SOTTO_FORECAST_PCT = -5;
export const sottoForecast = (pct: number | null | undefined) => pct != null && pct <= SOTTO_FORECAST_PCT;

export function riassuntoRotte(x: { rotte: number; forecast: number; differenzaPct: number | null }): Riassunto {
  const testo = `${n(x.rotte)} rotte contro ${n(x.forecast)} previste negli stessi giorni, tutti i tipi insieme`;
  return sottoForecast(x.differenzaPct)
    ? { avviso: `Sotto il forecast del ${cifre(Math.abs(x.differenzaPct!), 1)}%.`, tono: "warn", testo: `${testo}.` }
    : { testo: `${testo}${x.differenzaPct === null ? "" : `: ${perc(x.differenzaPct)}`}.` };
}

export function riassuntoCapacita(t: Pick<RigaCruscotto, "flotta" | "rottaMax" | "sic" | "std">): Riassunto {
  const max = t.rottaMax ? `rotta massima ${n(t.rottaMax.valore)} nella settimana ${t.rottaMax.week}${t.rottaMax.parziale ? " (forecast parziale)" : ""}` : "rotta massima —";
  return { testo: `${n(t.flotta.totale)} furgoni, ${max}, ${n(t.sic)} dipendenti e ${n(t.std)} somministrati.` };
}

/** `righe` sono le station, senza la riga Totale. «Bastano» si dice solo se di ogni station c'è tutto, settimana per settimana. */
export function riassuntoRottaMassima(righe: Pick<RigaCruscotto, "ds" | "flotta">[], settimane: Pick<SettimanaRottaMax, "week" | "perDs" | "parziale">[], forecastNonLetto = false): Riassunto {
  if (!settimane.length) return { testo: forecastNonLetto ? "Il forecast in questo momento non si legge." : "Nessun forecast caricato per queste settimane." };
  const corte = righe.map((r) => ({ ds: r.ds, settimane: settimane.filter((w) => r.flotta.totale !== null && (w.perDs[r.ds]?.valore ?? 0) > r.flotta.totale).map((w) => String(w.week)) })).filter((r) => r.settimane.length);
  const senza = righe.filter((r) => r.flotta.totale === null || settimane.some((w) => !w.perDs[r.ds])).map((r) => r.ds);
  const parziali = settimane.filter((w) => w.parziale || righe.some((r) => w.perDs[r.ds]?.parziale)).map((w) => String(w.week));
  const nota = parziali.length ? ` Il forecast ${parziali.length === 1 ? "della settimana" : "delle settimane"} ${elenco(parziali)} è parziale.` : "";
  const nonSo = senza.length === righe.length ? "Non so dire se i furgoni bastano: manca un dato." : senza.length ? `Di ${elenco(senza)} non so dirlo: manca un dato.` : "";
  if (corte.length) return { avviso: `I furgoni non bastano a ${elenco(corte.map((r) => `${r.ds} (${r.settimane.length === 1 ? "settimana" : "settimane"} ${elenco(r.settimane)})`))}.`, tono: "danger", testo: `${nonSo}${nota}`.trim() };
  if (senza.length === righe.length) return { testo: `${nonSo}${nota}` };
  return { testo: `${senza.length ? `Nelle altre station i furgoni bastano. ${nonSo}` : `In ogni station i furgoni bastano, dalla settimana ${settimane[0].week} alla ${settimane.at(-1)!.week}.`}${nota}` };
}

/** `variazione` = mese in corso sugli stessi giorni del mese prima; `controForecast` = rotte del mese contro il forecast. */
export function riassuntoFatturato(x: { mesePrec: string | null; meseCorr: string | null; fattPrec: number | null; fattCorr: number | null; variazione: number | null; controForecast: number | null; nonLette?: boolean }): Riassunto {
  if (x.nonLette) return { testo: "Le fatture in questo momento non si leggono." };
  if (!x.mesePrec && !x.meseCorr) return { testo: "Nessuna fattura caricata." };
  const pezzi = [
    ...(x.meseCorr ? [`${mese(x.meseCorr)} ${euro(x.fattCorr)} finora${x.variazione !== null && x.mesePrec ? ` (${perc(x.variazione)} su ${mese(x.mesePrec)}, stessi giorni)` : ""}`] : []),
    ...(x.mesePrec ? [`${mese(x.mesePrec)} ${euro(x.fattPrec)}`] : []),
  ];
  return { testo: `${maiuscola(pezzi.join(", "))}.${x.meseCorr && x.controForecast !== null ? ` Rotte di ${mese(x.meseCorr)} contro il forecast: ${perc(x.controForecast)}.` : ""}` };
}

export function riassuntoCosti(t: Pick<RigaCruscotto, "mezziRotta" | "carbLordo" | "carbNetto" | "persTotRotta">, mesiSenzaPersonale = 0): Riassunto {
  const netto = t.carbNetto === null ? "" : t.carbNetto > 0 ? `, di cui ${euro(t.carbNetto, 2)} a tuo carico` : ", coperto dal rimborso di Amazon";
  return {
    ...(mesiSenzaPersonale ? { avviso: `Manca il costo del personale di ${mesiSenzaPersonale === 1 ? "un mese" : `${mesiSenzaPersonale} mesi`}.`, tono: "warn" as const } : {}),
    testo: `Per rotta: personale ${euro(t.persTotRotta, 2)}; furgoni ${euro(t.mezziRotta, 2)}; carburante ${euro(t.carbLordo, 2)}${netto}.`,
  };
}

/** `fermiAl` = i dati del portale sono vecchi e arrivano solo a quel giorno (AAAA-MM-GG). */
export function riassuntoPacco(x: { mese: string; costo: number | null | undefined; ricavo: number | null | undefined; margine: number | null | undefined; fermiAl?: string | null }): Riassunto {
  const m = x.margine, perde = m != null && m < 0;
  const avvisi = [...(perde ? [`Ci rimettiamo ${euro(Math.abs(m), 3)} a pacco.`] : []), ...(x.fermiAl ? [`Dati del portale fermi al ${x.fermiAl.split("-").reverse().join("/")}.`] : [])];
  return {
    ...(avvisi.length ? { avviso: avvisi.join(" "), tono: perde ? "danger" as const : "warn" as const } : {}),
    testo: `${maiuscola(aMese(x.mese))} un pacco spedito costa ${euro(x.costo, 3)} e rende ${euro(x.ricavo, 3)}${perde ? "" : `: restano ${euro(m, 3)}`}.`,
  };
}
