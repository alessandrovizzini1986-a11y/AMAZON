// Lettura dello ZIP dell'«Esportazione settimanale» di Harmony nel browser: la stessa per il file trascinato in Dati Amazon
// e per quello scaricato dal giro. I nomi dei driver servono solo a contare i driver della rotta e non lasciano il PC.
import { eServiceDetails, eWeeklyReport, leggiFileHarmony, type FileHarmony } from "@/domain/harmony";

export type ZipHarmony = { nome: string; estrattoIl: string; f: FileHarmony };

export async function leggiZipHarmony(dati: ArrayBuffer, nome: string): Promise<ZipHarmony> {
  const { default: JSZip } = await import("jszip");
  const z = await JSZip.loadAsync(dati);
  const nomi = Object.keys(z.files).filter((x) => !z.files[x].dir);
  const sd = nomi.find(eServiceDetails);
  if (!sd) throw new Error(`${nome}: non c'è il «Service Details Report». È lo ZIP dell'«Esportazione settimanale» di Harmony?`);
  const wr = nomi.find(eWeeklyReport);
  const f = leggiFileHarmony(await z.files[sd].async("string"), wr ? await z.files[wr].async("string") : null);
  if (!wr) f.avvisi.push("Nello ZIP non c'è il «Weekly Report»: i km non si possono controllare con il riepilogo di Amazon.");
  // l'ora dei file dentro lo ZIP è in UTC (verificato il 16/12/2026): JSZip la legge già così
  return { nome, estrattoIl: z.files[sd].date.toISOString(), f };
}

/** Per salvare: i km del riepilogo di Amazon per station e giorno. */
/** Le rotte annullate in ritardo da Amazon, per «DS|giorno», da passare al salvataggio insieme ai km di controllo. */
export const annullateDi = (f: FileHarmony) => Object.fromEntries(f.giorni.filter((g) => g.annullateAmzl !== null).map((g) => [`${g.stazione}|${g.data}`, g.annullateAmzl!]));
/** Le stesse annullate divise per tipo di rotta (next, same, swa, altro), per «DS|giorno»: solo i giorni in cui tornano con il totale. */
export const annullateTipiDi = (f: FileHarmony) => Object.fromEntries(f.giorni.filter((g) => g.annullateTipi).map((g) => [`${g.stazione}|${g.data}`, g.annullateTipi!]));
export const kmControlloDi = (f: FileHarmony) => Object.fromEntries(f.giorni.filter((g) => g.kmControllo !== null).map((g) => [`${g.stazione}|${g.data}`, g.kmControllo!]));
