import "server-only";
import { gunzipSync } from "node:zlib";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { chiedeQualcosa } from "@/domain/gls/mattina";
import { aperteDi, type Aperte } from "@/domain/gls/righeAperte";

/**
 * Le righe rimaste aperte delle stampe di consegne e ritiri, per il controllo di ogni mattina (regole in
 * `src/domain/gls/mattina.ts`). Si scrivono insieme al file, nella stessa transazione: così «niente da chiudere» vuol dire davvero
 * niente, e non «non ancora letto». Dallo storico si rifanno con scripts/righe-aperte-gls-neon.mts.
 */

/** Per quanti giorni una riga aperta si cerca nelle stampe dopo. */
const GIORNI_INDIETRO = 30;

/** Lo stesso numero con un altro esito è una riga nuova: una ristampa si fa proprio quando gli esiti sono cambiati. */
const segno = (r: { chiave: string; motivo: string; giacenza: boolean }) => `${r.chiave}|${r.motivo}|${r.giacenza}`;

async function segnaViste(tx: Prisma.TransactionClient, a: Pick<Aperte, "data" | "genere" | "viste" | "inGiacenza">) {
  const k = [...a.viste.keys()], f = [...a.viste.values()], g = k.map((x) => a.inGiacenza.has(x));
  await tx.$executeRaw`
    update "GlsRigaAperta" r set rivista = ${a.data}, "rivistaFatto" = v.fatto
    from unnest(${k}::text[], ${f}::boolean[]) as v(chiave, fatto)
    where r.genere = ${a.genere} and r.chiave = v.chiave and r.data < ${a.data} and r.data >= ${addGiorni(a.data, -GIORNI_INDIETRO)} and (r.rivista is null or r.rivista > ${a.data})`;
  // `rivista` è solo la prima volta: una consegna può riuscire al terzo giro, e una giacenza essere aperta il giorno dopo
  await tx.$executeRaw`
    update "GlsRigaAperta" r set "riuscitaIl" = case when v.fatto and (r."riuscitaIl" is null or r."riuscitaIl" > ${a.data}) then ${a.data} else r."riuscitaIl" end, "giacenzaIl" = case when v.giacenza and (r."giacenzaIl" is null or r."giacenzaIl" > ${a.data}) then ${a.data} else r."giacenzaIl" end
    from unnest(${k}::text[], ${f}::boolean[], ${g}::boolean[]) as v(chiave, fatto, giacenza)
    where (v.fatto or v.giacenza) and r.genere = ${a.genere} and r.chiave = v.chiave and r.data < ${a.data} and r.data >= ${addGiorni(a.data, -GIORNI_INDIETRO)}`;
}

export async function scriviRigheAperte(tx: Prisma.TransactionClient, a: Aperte | null, fileId: string): Promise<void> {
  if (!a) return;
  // una alla volta: due file caricati insieme toccherebbero le stesse righe dei giorni prima
  await tx.$executeRaw`select pg_advisory_xact_lock(918274)`;
  const cera = new Set((await tx.glsRigaAperta.findMany({ where: { data: a.data, genere: a.genere }, select: { chiave: true, motivo: true, giacenza: true } })).map(segno));
  await tx.glsRigaAperta.deleteMany({ where: { data: a.data, genere: a.genere } });
  await tx.glsRigaAperta.updateMany({ where: { genere: a.genere, rivista: a.data }, data: { rivista: null, rivistaFatto: null } });
  await tx.glsRigaAperta.updateMany({ where: { genere: a.genere, riuscitaIl: a.data }, data: { riuscitaIl: null } });
  await tx.glsRigaAperta.updateMany({ where: { genere: a.genere, giacenzaIl: a.data }, data: { giacenzaIl: null } });
  if (a.righe.length) await tx.glsRigaAperta.createMany({ data: a.righe.map((r) => ({ ...r, fileId })) });
  await segnaViste(tx, a);
  // la giornata era già chiusa e questa stampa porta righe che allora non c'erano: torna da controllare, e la pagina lo dice
  if (!a.righe.some((r) => chiedeQualcosa(r) && !cera.has(segno(r)))) return;
  await tx.$executeRaw`select pg_advisory_xact_lock(918275)`;
  const g = await tx.glsGiornata.findUnique({ where: { data: a.data }, select: { chiusaIl: true, foto: true } });
  if (g?.chiusaIl) await tx.glsGiornata.update({ where: { data: a.data }, data: { chiusaIl: null, chiusaDa: null, foto: { ...(g.foto as object | null), riaperta: new Date().toISOString() } } });
}

/**
 * Dopo una stampa arrivata in ritardo, o al posto di una vecchia: le sue righe (e quelle che la vecchia aveva chiuso) si cercano
 * nelle stampe dei giorni dopo, che il sito ha già. Se la stampa è l'ultima non c'è niente da fare.
 */
export async function rivediDopo(tipo: "CONSEGNE" | "RITIRI_ORARIO", dal: string): Promise<number> {
  const file = await db.glsFile.findMany({ where: { tipo, stato: "VALIDO", dal: { gt: dal, lte: addGiorni(dal, GIORNI_INDIETRO) } }, orderBy: { dal: "asc" }, select: { id: true } });
  for (const f of file) {
    const parti = await db.glsFileParte.findMany({ where: { fileId: f.id }, orderBy: { n: "asc" }, select: { dati: true } });
    const a = aperteDi(new Uint8Array(gunzipSync(Buffer.concat(parti.map((x) => Buffer.from(x.dati))))), tipo);
    // intanto quella stampa può essere stata sostituita: la nuova ha già segnato le sue righe
    if (a) await db.$transaction(async (tx) => { await tx.$executeRaw`select pg_advisory_xact_lock(918274)`; if (await tx.glsFile.count({ where: { id: f.id, stato: "VALIDO" } })) await segnaViste(tx, a); }, { timeout: 30_000, maxWait: 20_000 });
  }
  return file.length;
}
/** Rifà dagli originali in archivio le righe di un giorno: serve quando la stampa c'è ma le sue righe no. */
export async function rileggiGiorno(giorno: string): Promise<void> {
  const file = await db.glsFile.findMany({ where: { tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] }, stato: "VALIDO", dal: giorno }, select: { id: true, tipo: true } });
  for (const f of file) {
    const tipo = f.tipo as "CONSEGNE" | "RITIRI_ORARIO", parti = await db.glsFileParte.findMany({ where: { fileId: f.id }, orderBy: { n: "asc" }, select: { dati: true } });
    const a = aperteDi(new Uint8Array(gunzipSync(Buffer.concat(parti.map((x) => Buffer.from(x.dati))))), tipo);
    await db.$transaction((tx) => scriviRigheAperte(tx, a, f.id), { timeout: 30_000, maxWait: 20_000 });
    await rivediDopo(tipo, giorno);
  }
}
/** Lo stesso, per un file appena confermato dal titolare: qui se ne conosce solo l'id. */
export async function rivediDopoFile(id: string): Promise<number> {
  const f = await db.glsFile.findFirst({ where: { id, stato: "VALIDO", tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] } }, select: { tipo: true, dal: true } });
  return f?.dal ? rivediDopo(f.tipo as "CONSEGNE" | "RITIRI_ORARIO", f.dal) : 0;
}
