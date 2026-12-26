/** Mesi AAAA-MM: etichette in italiano, spostamenti, elenchi. Puro (server e client). */
export const MESI_NOMI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
export const COOKIE_MESE = "fleetdsp_mese";

export const etichettaMese = (m: string) => `${MESI_NOMI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** Il mese come si dice, dentro una frase: «novembre 2026». Mai 11/2026. */
export const meseScritto = (m: string) => etichettaMese(m).toLowerCase();
/** Con la preposizione: «a novembre 2026», «ad aprile 2026». */
export const aMese = (m: string) => { const n = meseScritto(m); return `${n.startsWith("a") ? "ad" : "a"} ${n}`; };

/**
 * Una settimana «AAAA-Wnn» come si dice: «sett. 52». Con il suo primo e ultimo giorno (AAAA-MM-GG) anche le date: «sett. 52, dal 20
 * al 26 dicembre». Il numero lo sa chi chiama: la settimana di Amazon (domenica–sabato) e quella ISO sono due conti diversi.
 */
export function settimanaScritta(sett: string, dal?: string, al?: string): string {
  const n = `sett. ${Number(sett.split("W").at(-1))}`;
  if (!dal || !al) return n;
  const giorno = (d: string) => Number(d.slice(8, 10)), nome = (d: string) => MESI_NOMI[Number(d.slice(5, 7)) - 1].toLowerCase();
  const da = (g: number) => (g === 8 || g === 11 ? `dall'${g}` : `dal ${g}`), a = (g: number) => (g === 8 || g === 11 ? `all'${g}` : `al ${g}`);
  return `${n}, ${da(giorno(dal))}${dal.slice(0, 7) === al.slice(0, 7) ? "" : ` ${nome(dal)}`} ${a(giorno(al))} ${nome(al)}`;
}

/** I mesi contati davvero, in parole: «gennaio–novembre»; con un mese saltato «gennaio–settembre e novembre». `corto`: «gen–nov». */
export function periodoMesi(mesi: readonly string[], corto = false): string {
  const tratti: string[][] = [];
  for (const m of [...mesi].sort()) { const t = tratti.at(-1); if (t && meseSpostato(t.at(-1)!, 1) === m) t.push(m); else tratti.push([m]); }
  const nome = (m: string) => { const n = MESI_NOMI[Number(m.slice(5, 7)) - 1].toLowerCase(); return corto && mesi.length > 1 ? n.slice(0, 3) : n; };
  const pezzi = tratti.map((t) => (t.length === 1 ? nome(t[0]) : `${nome(t[0])}–${nome(t.at(-1)!)}`));
  return pezzi.length > 1 ? `${pezzi.slice(0, -1).join(", ")} e ${pezzi.at(-1)}` : pezzi[0] ?? "";
}

export function meseSpostato(m: string, n: number): string {
  const [a, b] = m.split("-").map(Number);
  const t = a * 12 + (b - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}

export function mesiTra(da: string, a: string): string[] {
  const out: string[] = [];
  for (let m = da; m <= a && out.length < 600; m = meseSpostato(m, 1)) out.push(m);
  return out;
}

export const isMese = (m: string | undefined | null): m is string => !!m && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

/** Mese della pagina: quello nell'indirizzo, poi quello ricordato (cookie), poi il predefinito. */
export const meseDaUsare = (q: string | undefined, ricordato: string | undefined, predefinito: string) => (isMese(q) ? q : isMese(ricordato) ? ricordato : predefinito);
