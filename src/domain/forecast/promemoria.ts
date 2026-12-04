/**
 * Promemoria del venerdì per i forecast Amazon: scaricare il Next Day e il Same Day, salvarli su SharePoint con il nome
 * della settimana a cui si riferiscono (la settimana dopo: venerdì 20/11 → PROF_48) e caricarli in Fatture Amazon → Forecast.
 */
import { isoWeek } from "@/domain/orders";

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
    testo: `Scarica i due forecast Amazon (Next Day e Same Day). Salvali su SharePoint in ${CARTELLA_FORECAST} › ${w.year}: il Next Day nella cartella "next" come ${next}, il Same Day nella cartella "same" come ${same}. Poi caricali tutti e due qui sul sito, in Fatture Amazon → Forecast.`,
  };
}
