/**
 * Promemoria del venerdì per i forecast Amazon: scaricare il Next Day e il Same Day, salvarli su SharePoint con il nome
 * della settimana a cui si riferiscono (la settimana dopo: venerdì 20/11 → PROF_48) e caricarli in Fatture Soldi → Amazon → Forecast.
 */
import { isoWeek } from "@/domain/orders";

/** Il forecast buono copre 13 settimane: gli altri non servono. */
export const SETTIMANE_FORECAST = 13;
export const CARTELLA_FORECAST = "Adecco › IT_ADECCO-Outsourcing_OPS-AMAZON - General › Admin › Forecast";

export type PromemoriaForecast = { anno: number; settimana: number; next: string; same: string; titolo: string; testo: string };

/** Il promemoria di quel giorno (solo il venerdì, ora di Roma), altrimenti null. */
export function promemoriaForecast(ora: Date): PromemoriaForecast | null {
  const roma = new Date(ora.toLocaleString("en-US", { timeZone: "Europe/Rome" }));
  if (roma.getDay() !== 5) return null;
  const w = isoWeek(new Date(Date.UTC(roma.getFullYear(), roma.getMonth(), roma.getDate() + 7, 12)));
  const n = String(w.week); // come nei file: PROF_9, PROF_49
  const next = `PROF_${n}_next`, same = `PROF_${n}_same`;
  return {
    anno: w.year, settimana: w.week, next, same,
    titolo: `Forecast della settimana ${w.week}: scarica, salva e carica`,
    testo: `1) Nella posta cerca le due mail di Amazon "[DSP Forecast] Next Day WK${w.week}+ PROF" e "[DSP Forecast] Sub Same Day WK${w.week}+ PROF". `
      + `Controlla che nel testo ci sia "forecast per le prossime 13 settimane": se è un altro forecast non serve, non scaricarlo. `
      + `2) Scarica PROF.xlsx dal link "Download" della mail con il passcode scritto nella mail stessa (cambia a ogni mail; il download resta disponibile fino alla data indicata nella mail). `
      + `3) Salvali su SharePoint in ${CARTELLA_FORECAST} › ${w.year}: il Next Day nella cartella "next" come ${next}, il Same Day nella cartella "same" come ${same}. `
      + `4) Caricali tutti e due qui sul sito, in Fatture Soldi → Amazon → Forecast: il sito ti avvisa se un file non copre 13 settimane.`,
  };
}
