import "server-only";
import { contoEconomico, type ContoMese } from "@/lib/conto/dati";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { meseSpostato } from "@/lib/mesi";

/** L'ultima lettura, in corso o riuscita: una sola, quella della versione dei dati di adesso. */
let ultima: { chiave: string; fino: number; dati: Promise<ContoMese[]> } | null = null;

/**
 * Il Conto economico degli ultimi 12 mesi (l'anno in corso c'è sempre tutto), letto una volta sola per Cruscotto e
 * panoramiche. Resta nella memoria del server finché i dati non cambiano (`versioneDati`), al massimo un'ora: chi arriva
 * mentre l'altro legge aspetta la stessa lettura, chi arriva dopo la trova pronta. Non sta in `unstable_cache` perché chi la
 * chiama è già dentro una copia sua, e lì Next la copia interna non la rilegge. Vale per lo stesso server: se il sito ne
 * accende un altro, quello legge per conto suo. Una lettura non riuscita si rilancia e non si tiene; senza la versione
 * dei dati non si sa se sono cambiati, e si divide solo la lettura in corso. Chi la usa non deve modificare le righe.
 */
export async function contoUltimiMesi(oggi: string): Promise<ContoMese[]> {
  const a = oggi.slice(0, 7), v = await versioneDati(), chiave = `${a}|${v}`;
  if (ultima && ultima.chiave === chiave && ultima.fino > Date.now()) return ultima.dati;
  const questa = { chiave, fino: Date.now() + CACHE_MAX_SECONDI * 1000, dati: contoEconomico(meseSpostato(a, -11), a, { rilancia: true }) };
  ultima = questa;
  const togli = () => { if (ultima === questa) ultima = null; };
  questa.dati.then(() => { if (!v) togli(); }, togli);
  return questa.dati;
}
