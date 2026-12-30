import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { FOGLI, eOfferta, leggiOfferta, type Fogli, type Offerta } from "@/domain/gls/offerta";
import { FOGLI_PERSONE, leggiPersone } from "@/domain/gls/simulatorePersone";
import { FOGLI_PROPOSTA, eProposta, leggiProposta, type Proposta } from "@/domain/gls/proposta";

/** Apre un file e, se è l'offerta della tariffa GLS, ne legge i numeri. null = è un altro file. Non tocca il database: lo usa anche lo script. */
export async function offertaDaFile(bytes: Uint8Array): Promise<{ offerta: Offerta } | { manca: string[] } | null> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return null;
  const nomi = await fogliDelFile(bytes).catch(() => [] as string[]);
  if (!eOfferta(nomi)) return null;
  const fogli: Fogli = {};
  for (const n of [...FOGLI, ...FOGLI_PERSONE]) if (nomi.includes(n)) fogli[n] = await matriceFoglio(bytes, n);
  const r = leggiOfferta(fogli);
  return "offerta" in r ? { offerta: { ...r.offerta, persone: leggiPersone(fogli) } } : r;
}
/** Lo stesso per la proposta finale (domain/gls/proposta.ts): un altro file, con altri fogli. null = è un altro file. */
export async function propostaDaFile(bytes: Uint8Array): Promise<{ proposta: Proposta } | { manca: string[] } | null> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return null;
  const nomi = await fogliDelFile(bytes).catch(() => [] as string[]);
  if (!eProposta(nomi)) return null;
  const fogli: Fogli = {};
  for (const n of FOGLI_PROPOSTA) if (nomi.includes(n)) fogli[n] = await matriceFoglio(bytes, n);
  return leggiProposta(fogli);
}
/** I numeri da tenere accanto al file, se è uno dei due che la pagina sa mostrare. */
export async function letturaDaFile(bytes: Uint8Array): Promise<{ cosa: "offerta" | "proposta"; lettura: Offerta | Proposta } | { cosa: "offerta" | "proposta"; manca: string[] } | null> {
  const p = await propostaDaFile(bytes);
  if (p) return "proposta" in p ? { cosa: "proposta", lettura: p.proposta } : { cosa: "proposta", manca: p.manca };
  const o = await offertaDaFile(bytes);
  return o && ("offerta" in o ? { cosa: "offerta", lettura: o.offerta } : { cosa: "offerta", manca: o.manca });
}
