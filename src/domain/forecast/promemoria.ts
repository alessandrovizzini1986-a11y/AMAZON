/**
 * Promemoria del venerdì per i forecast Amazon: scaricare il Next Day e il Same Day, salvarli su SharePoint con il nome
 * della settimana a cui si riferiscono (la settimana dopo: venerdì 20/11 → PROF_48) e caricarli in Amazon → Rotte previste.
 */
import { isoWeek } from "@/domain/orders";

/** Il forecast buono copre 13 settimane: gli altri non servono. */
export const SETTIMANE_FORECAST = 13;
export const CARTELLA_FORECAST = "Adecco › IT_ADECCO-Outsourcing_OPS-AMAZON - General › Admin › Forecast";

export type PromemoriaForecast = { anno: number; settimana: number; next: string; same: string; titolo: string; testo: string };

/** I passi per intero: stanno in Rotte previste, «Come si fa». Nell'avviso c'è solo cosa fare. */
export const PASSI_FORECAST = [
  `Nella posta cerca le due mail di Amazon «[DSP Forecast] Next Day WK…+ PROF» e «[DSP Forecast] Sub Same Day WK…+ PROF». Vanno bene solo se dentro c'è scritto «forecast per le prossime ${SETTIMANE_FORECAST} settimane».`,
  "Tocca «Download» e scrivi il codice (passcode) che trovi nella mail: cambia ogni volta.",
  `Salva i file su SharePoint, in ${CARTELLA_FORECAST} › anno: il Next Day nella cartella «next» come PROF_<settimana>_next, il Same Day nella cartella «same» come PROF_<settimana>_same.`,
  "Trascinali qui tutti e due, guarda cosa cambia e premi «Conferma e salva».",
];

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
    testo: `Nella posta ci sono due file di Amazon, Next e Same day della settimana ${w.week}. Scaricali, salvali come ${next} e ${same} e trascinali in Rotte previste.`,
  };
}
