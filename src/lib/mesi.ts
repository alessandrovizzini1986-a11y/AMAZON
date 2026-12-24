/** Mesi AAAA-MM: etichette in italiano, spostamenti, elenchi. Puro (server e client). */
export const MESI_NOMI = ["Gennaio", "Febbraio", "Marzo", "Aprile", "Maggio", "Giugno", "Luglio", "Agosto", "Settembre", "Ottobre", "Novembre", "Dicembre"];
export const COOKIE_MESE = "fleetdsp_mese";

export const etichettaMese = (m: string) => `${MESI_NOMI[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
/** Il mese dentro una frase: «a novembre 2026», «ad aprile 2026». */
export const aMese = (m: string) => { const n = etichettaMese(m).toLowerCase(); return `${n.startsWith("a") ? "ad" : "a"} ${n}`; };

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
