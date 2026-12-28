/** Le frasi di «Quanto sono giuste le rotte previste» (ordine del sito, P82): nessun conto nuovo, solo numeri che la pagina mostra già. */
import type { RigaServono } from "@/domain/forecast/furgoniAvanti";

const n1 = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" });

/**
 * La risposta in testa: quanto sbagliano le rotte previste due settimane prima (anticipo 2) e quelle della settimana stessa
 * (anticipo 0). Un errore che non si può ancora misurare si dice, senza percentuale.
 */
export function fraseErrore(dueSettimane: number | null, settimanaStessa: number | null, station: string | null): string {
  const dove = station ? ` per ${station}` : "";
  // l'unità si dice qui: con «rotte previste» nel titolo la percentuale sembrava un errore sul numero di rotte
  const unita = " È l'errore in euro, non sul numero di rotte.";
  if (dueSettimane !== null) return `Amazon${dove} sbaglia in media ${n1(dueSettimane)}% due settimane prima${settimanaStessa === null ? "" : ` e ${n1(settimanaStessa)}% nella settimana stessa`}, in più o in meno.${unita}`;
  return settimanaStessa !== null
    ? `Nella settimana stessa Amazon${dove} sbaglia in media ${n1(settimanaStessa)}%, in più o in meno.${unita} Due settimane prima non si può ancora dire: servono più file.`
    : `Di quanto sbaglia Amazon${dove} non si può ancora dire: servono settimane già in fattura con le loro rotte previste.`;
}

/** A cosa si riferiscono i numeri: i filtri stanno sotto. */
export const fraseFiltri = (station: string | null, linea: string, misura: string) => `Hai scelto: ${station ?? "tutte le station"}, ${linea}, ${misura}. Gli errori medi in alto non cambiano: sono in euro, con Next day e Same day insieme.`;

/**
 * Il riassunto dei furgoni: in quali station la settimana più carica ne chiede più di quanti ce ne sono. `max` 0 = nessuna
 * settimana con il forecast delle next: lì non si sa.
 */
export function riassuntoFurgoni(righe: { ds: string; flotta: number; max: number }[], periodo: { settimane: number; ultima: string }): string {
  const note = righe.filter((r) => r.max > 0), corte = note.filter((r) => r.flotta < r.max);
  if (!note.length) return "Mancano le Next previste per le prossime settimane: non so quanti furgoni servono";
  const resto = note.length < righe.length ? ` (di ${righe.length - note.length} non lo so)` : "";
  // il periodo si dice: «Come va» e Cruscotto guardano solo tre settimane e possono rispondere il contrario
  const quando = `Nelle prossime ${periodo.settimane} settimane (fino alla ${periodo.ultima})`; // «sett. 12»
  if (!corte.length) return `${quando} bastano ${note.length === 1 ? `a ${note[0].ds}` : `in tutte le ${note.length} station`} anche nel giorno più pieno${resto}`;
  return `${quando} non bastano in ${corte.length} station su ${note.length}: ${corte.map((r) => `${r.ds} ne mancano ${r.max - r.flotta}`).join(", ")}${resto}`;
}

export type StationAvanti = { ds: string; furgoni: number | null; righe: RigaServono[] };
/**
 * Bastano i furgoni? Prima le settimane con le rotte di Amazon, poi quelle stimate da un anno fa: sono due risposte, perché la
 * seconda è una stima. Una station senza numero non conta come a posto.
 */
export function fraseFurgoniAvanti(station: readonly StationAvanti[], questa: string, sett: (domenica: string) => string): { risposta: string; dopo: string | null } {
  const picco = (s: StationAvanti, da: "amazon" | "storico") => s.righe.filter((r) => r.domenica >= questa && r.da === da).reduce<RigaServono | null>((m, r) => (r.servono! > (m?.servono ?? -1) ? r : m), null);
  const parla = (da: "amazon" | "storico") => {
    const con = station.map((s) => ({ ds: s.ds, furgoni: s.furgoni, p: picco(s, da) })), noti = con.filter((x) => x.p && x.furgoni !== null), ignote = con.length - noti.length;
    const corte = noti.filter((x) => x.p!.servono! > x.furgoni!), fino = noti.length ? station.flatMap((s) => s.righe.filter((r) => r.da === da)).map((r) => r.domenica).sort().at(-1)! : null;
    return { noti, corte, ignote, fino };
  };
  const elenco = (xs: { ds: string; furgoni: number | null; p: RigaServono | null }[]) => xs.map((x) => `${x.ds} ne mancano ${x.p!.servono! - x.furgoni!} (${sett(x.p!.domenica)})`).join(", ");
  const uno = station.length === 1, a = parla("amazon"), b = parla("storico");
  const nonSo = (n: number) => (n && !uno ? ` Di ${n} station non lo so.` : "");
  const risposta = !a.noti.length ? "Non lo so ancora: mancano le rotte previste da Amazon."
    : uno ? `${a.corte.length ? "No" : "Sì"}. Fino alla ${sett(a.fino!)} a ${station[0].ds} servono al massimo ${a.noti[0].p!.servono} furgoni (${sett(a.noti[0].p!.domenica)}) e ne hai ${a.noti[0].furgoni}.`
    : a.corte.length ? `No, non dappertutto. Fino alla ${sett(a.fino!)}: ${elenco(a.corte)}.${nonSo(a.ignote)}`
    : a.ignote ? `Sì, bastano nelle station che conosco, fino alla ${sett(a.fino!)}.${nonSo(a.ignote)}` : `Sì, bastano in tutte le station, fino alla ${sett(a.fino!)}.`;
  const dopo = !b.noti.length ? null
    : uno ? `Più avanti Amazon non ha ancora scritto le rotte. Da un anno fa ne stimo al massimo ${b.noti[0].p!.servono} (${sett(b.noti[0].p!.domenica)}).`
    : `Più avanti Amazon non ha ancora scritto le rotte. Con la stima da un anno fa, fino alla ${sett(b.fino!)} ${b.corte.length ? `non bastano: ${elenco(b.corte)}` : "bastano"}.${nonSo(b.ignote)}`;
  return { risposta, dopo };
}
