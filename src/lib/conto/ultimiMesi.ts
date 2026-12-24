import "server-only";
import { unstable_cache } from "next/cache";
import { contoEconomico, type ContoMese } from "@/lib/conto/dati";
import { CACHE_MAX_SECONDI, versioneDati } from "@/lib/versioneDati";
import { meseSpostato } from "@/lib/mesi";

const inCorso = new Map<string, Promise<ContoMese[]>>();

/**
 * Il Conto economico degli ultimi 12 mesi (l'anno in corso c'è sempre tutto), letto una volta sola per Cruscotto e
 * panoramiche: partono insieme e senza questa copia farebbero due volte le stesse letture. Chi arriva mentre l'altro sta
 * leggendo aspetta la stessa lettura; dopo, si tiene finché i dati non cambiano (al massimo un'ora). Una lettura non
 * riuscita si rilancia e non si tiene: il numero manca, non lascia il posto a una stima.
 */
export async function contoUltimiMesi(oggi: string): Promise<ContoMese[]> {
  const a = oggi.slice(0, 7), chiave = `${a}|${await versioneDati()}`, gia = inCorso.get(chiave);
  if (gia) return gia;
  // il «1» cambia se cambia la forma di ContoMese o la regola dei conti: la copia in cache sopravvive alle pubblicazioni
  const p = unstable_cache(() => contoEconomico(meseSpostato(a, -11), a, { rilancia: true }), ["conto-ultimi-mesi", "1", chiave], { revalidate: CACHE_MAX_SECONDI, tags: ["cruscotto"] })().finally(() => inCorso.delete(chiave));
  inCorso.set(chiave, p);
  return p;
}
