import "server-only";
import { unstable_cache } from "next/cache";
import { CACHE_MAX_SECONDI } from "@/lib/versioneDati";

/** Un risultato a metà si tiene pochi minuti: una lettura che fallisce sempre non deve far rifare tutti i conti a ogni clic. */
export const MINUTI_A_META = 3;
class AMeta extends Error { constructor(public dati: unknown) { super("risultato letto a metà"); } }
const aMeta = new Map<string, { chiave: string; fino: number; dati: unknown }>();

/**
 * Conti pesanti in cache (al massimo un'ora), ma solo se si è letto tutto: un risultato con qualche lettura non riuscita
 * resta tre minuti nella memoria del server e poi si riprova. Così un errore passeggero del database non dura un'ora.
 * `chiave[0]` è il nome del conto, le altre parti dicono di quale giorno e di quale versione dei dati è.
 */
export async function tieniSeCompleto<T>(chiave: string[], calcola: () => Promise<T>, completo: (x: T) => boolean, tags: string[]): Promise<T> {
  const nome = chiave[0], k = chiave.join("|"), gia = aMeta.get(nome);
  if (gia && gia.chiave === k && gia.fino > Date.now()) return gia.dati as T;
  try {
    const r = await unstable_cache(async () => { const x = await calcola(); if (!completo(x)) throw new AMeta(x); return x; }, chiave, { revalidate: CACHE_MAX_SECONDI, tags })();
    aMeta.delete(nome);
    return r;
  } catch (e) {
    if (!(e instanceof AMeta)) throw e;
    aMeta.set(nome, { chiave: k, fino: Date.now() + MINUTI_A_META * 60_000, dati: e.dati });
    return e.dati as T;
  }
}
