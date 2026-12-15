import "server-only";
import { db } from "@/lib/db";
import { codiceDaIntestazione, codiceGiusto, creaCodice, improntaCodice } from "@/domain/codiceConnettore";

/** In SegretoInterno c'è solo l'impronta: il codice si vede una volta, quando si genera. Uno solo alla volta. */
const CHIAVE = "connettore.claude";

export async function nuovoCodiceConnettore(): Promise<string> {
  const codice = creaCodice(), valore = improntaCodice(codice);
  await db.segretoInterno.upsert({ where: { chiave: CHIAVE }, create: { chiave: CHIAVE, valore }, update: { valore, creatoIl: new Date() } });
  return codice;
}
export async function togliCodiceConnettore(): Promise<void> { await db.segretoInterno.deleteMany({ where: { chiave: CHIAVE } }); }
export async function codiceConnettoreDal(): Promise<Date | null> { return (await db.segretoInterno.findUnique({ where: { chiave: CHIAVE }, select: { creatoIl: true } }))?.creatoIl ?? null; }

export async function accessoConnettore(authorization: string | null): Promise<boolean> {
  const codice = codiceDaIntestazione(authorization);
  if (!codice) return false;
  return codiceGiusto(codice, (await db.segretoInterno.findUnique({ where: { chiave: CHIAVE }, select: { valore: true } }))?.valore);
}
