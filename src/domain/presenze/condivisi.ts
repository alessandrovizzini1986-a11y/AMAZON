/**
 * File Presenze condivisi tra i PC: quanto restano sul sito e come si dividono.
 * Restano finché servono ai controlli: il controllo di un mese legge anche il mese prima
 * (verifica), quindi un file di novembre serve fino ai controlli di inizio gennaio.
 */

/** Dimensione massima di una parte: sotto il limite di 4,5 MB per richiesta di Vercel, con margine. */
export const MAX_PARTE = 3 * 1024 * 1024;
/** Un file condiviso non supera 10 parti (30 MB compressi): oltre è sicuramente un errore. */
export const MAX_PARTI = 10;
/** Giorni minimi sul sito dopo il caricamento, anche per un file di un mese vecchio. */
export const GIORNI_MINIMI = 30;

const giorno = 86_400_000;

/** Il 15 del secondo mese dopo l'ultimo mese coperto (novembre → 15 gennaio), alle 00:00 UTC. Null se non ci sono mesi. */
export function scadenzaMesi(mesi: string[]): Date | null {
  const validi = mesi.filter((m) => /^\d{4}-\d{2}$/.test(m)).sort();
  const ultimo = validi.at(-1);
  if (!ultimo) return null;
  const [a, m] = ultimo.split("-").map(Number);
  return new Date(Date.UTC(a, m + 1, 15)); // mese in base 0: m = mese successivo, m + 1 = il secondo dopo
}

/** Scadenza di un file appena caricato: quella dei mesi, ma mai prima di 30 giorni da oggi. */
export function scadenzaCondiviso(mesi: string[], quando: Date): Date {
  const minima = new Date(quando.getTime() + GIORNI_MINIMI * giorno);
  const s = scadenzaMesi(mesi);
  return s && s > minima ? s : minima;
}

/** Un file già sul PC va mandato al sito solo se i suoi mesi servono ancora. */
export function daCondividere(mesi: string[], ora: Date): boolean {
  const s = scadenzaMesi(mesi);
  return !!s && s > ora;
}

/** Divide i byte in parti da `max` al massimo (almeno una parte, anche vuota). */
export function dividi(b: Uint8Array, max = MAX_PARTE): Uint8Array[] {
  const parti: Uint8Array[] = [];
  for (let i = 0; i < b.length; i += max) parti.push(b.subarray(i, i + max));
  return parti.length ? parti : [b];
}

/** Rimette insieme le parti in ordine. */
export function unisci(parti: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parti.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parti) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * Un file appena trascinato che qualcuno aveva tolto dal sito a mano. Non è un divieto, è un avviso (titolare 29/12/2026): nell'archivio
 * dei tracking c'è «Caricalo lo stesso», nelle altre pagine si dice dove premerlo.
 */
export const FILE_TOLTO = "qualcuno l'aveva tolto dal sito a mano, quindi non l'ho ancora rimesso. Se è quello giusto, caricalo lo stesso.";
export const FILE_RIFIUTATO = "Qualcuno aveva tolto questo file dal sito a mano. Se è quello giusto, trascinalo nell'archivio dei tracking e premi «Caricalo lo stesso».";
