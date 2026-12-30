import { fogliDelFile, matriceFoglio } from "@/lib/fatture/xlsxStream";
import { FOGLI, eOfferta, leggiOfferta, type Fogli, type Offerta } from "@/domain/gls/offerta";
import { FOGLI_PERSONE, leggiPersone } from "@/domain/gls/simulatorePersone";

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
