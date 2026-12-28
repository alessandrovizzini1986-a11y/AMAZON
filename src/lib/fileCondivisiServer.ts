"use server";

import { z } from "zod";
import { requireSuperAdmin, requireUser, type SessionUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { getConfigStringArray } from "@/lib/config";
import { puoAprire } from "@/components/navModel";
import { MAX_PARTE, MAX_PARTI } from "@/domain/presenze/condivisi";
import { ruoloChiuso } from "@/domain/ruoli";
import { GIORNI_CONDIVISI, vedeFile } from "@/domain/archivio/condivisi";

export type FileSulSito = {
  hash: string; nome: string; tipo: string; dimensione: number; sezione: string; pagina: string; riservato: boolean;
  parti: number; caricatoDa: string; caricatoIl: string; scadeIl: string; mio: boolean; puoTogliere: boolean;
};

const riservatiIds = () => getConfigStringArray("archivio.riservati.utenti").catch(() => [] as string[]);

/** Elenco dei file condivisi che questo utente può vedere (di una pagina, di più pagine, o tutti), dal più recente. Senza contenuto. */
export async function elencoFileCondivisi(pagina?: string | string[]): Promise<FileSulSito[]> {
  const user = await requireUser();
  // operations e «Penali GLS» non usano l'archivio generale dei file: i loro stanno nell'archivio delle presenze e in quello di GLS
  if (ruoloChiuso(user.role)) return [];
  const ids = await riservatiIds();
  const righe = await db.fileCondiviso.findMany({
    where: { completo: true, scadeIl: { gt: new Date() }, ...(pagina ? { pagina: Array.isArray(pagina) ? { in: pagina } : pagina } : {}) },
    select: { hash: true, nome: true, tipo: true, dimensione: true, sezione: true, pagina: true, riservato: true, parti: true, caricatoDaId: true, caricatoDa: true, caricatoIl: true, scadeIl: true },
    orderBy: { caricatoIl: "desc" },
    take: 500,
  });
  return righe.filter((r) => vedeFile(user, r, ids, puoAprire)).map((r) => ({
    hash: r.hash, nome: r.nome, tipo: r.tipo, dimensione: r.dimensione, sezione: r.sezione, pagina: r.pagina, riservato: r.riservato, parti: r.parti,
    caricatoDa: r.caricatoDa, caricatoIl: r.caricatoIl.toISOString(), scadeIl: r.scadeIl.toISOString(),
    mio: r.caricatoDaId === user.id, puoTogliere: r.caricatoDaId === user.id || !!user.superAdmin,
  }));
}

const testata = z.object({
  hash: z.string().regex(/^[0-9a-f]{64}$/),
  nome: z.string().min(1).max(300),
  tipo: z.string().max(200),
  dimensione: z.number().int().min(0).max(100 * 1024 * 1024),
  sezione: z.string().min(1).max(200),
  pagina: z.string().regex(/^\/[A-Za-z0-9/_-]*$/).max(200),
  riservato: z.boolean(),
  parti: z.number().int().min(1).max(MAX_PARTI),
  size: z.number().int().min(0).max(MAX_PARTI * MAX_PARTE),
});

/** Riceve una parte di un file trascinato in una pagina. Quando sono arrivate tutte il file compare agli altri. */
export async function caricaParteFile(fd: FormData): Promise<{ stato: "parte" | "completo" | "gia" }> {
  const user = await requireUser();
  if (ruoloChiuso(user.role)) throw new Error("Permesso negato");
  const t = testata.parse(JSON.parse(String(fd.get("testata") ?? "")));
  // si condivide solo da una pagina che si può aprire
  if (!puoAprire(user, t.pagina)) throw new Error("Permesso negato");
  const n = z.coerce.number().int().min(0).max(t.parti - 1).parse(fd.get("n"));
  const dati = fd.get("dati");
  if (!(dati instanceof Blob) || dati.size > MAX_PARTE) throw new Error("Parte non valida");
  const ora = new Date();
  const scade = new Date(ora.getTime() + GIORNI_CONDIVISI * 86_400_000);
  if (n === 0) {
    // pulizia: i file scaduti spariscono (con le parti) a ogni nuovo caricamento
    await db.fileCondiviso.deleteMany({ where: { scadeIl: { lt: ora } } });
    const c = await db.fileCondiviso.findUnique({ where: { hash: t.hash }, select: { completo: true, riservato: true } });
    if (c?.completo) {
      // già sul sito: si allunga la scadenza; se ora arriva da una pagina riservata, diventa riservato
      await db.fileCondiviso.update({ where: { hash: t.hash }, data: { scadeIl: scade, ...(t.riservato && !c.riservato ? { riservato: true } : {}) } });
      return { stato: "gia" };
    }
    const dati0 = { nome: t.nome, tipo: t.tipo, dimensione: t.dimensione, sezione: t.sezione, pagina: t.pagina, riservato: t.riservato, size: t.size, parti: t.parti, caricatoDaId: user.id, caricatoDa: user.name, caricatoIl: ora, scadeIl: scade };
    await db.$transaction([
      db.fileCondivisoParte.deleteMany({ where: { hash: t.hash } }),
      db.fileCondiviso.upsert({ where: { hash: t.hash }, create: { hash: t.hash, ...dati0 }, update: { ...dati0, completo: false } }),
    ]);
  } else {
    const c = await db.fileCondiviso.findUnique({ where: { hash: t.hash }, select: { completo: true, caricatoDaId: true, parti: true } });
    if (!c || c.caricatoDaId !== user.id || c.parti !== t.parti) throw new Error("Caricamento non iniziato");
    if (c.completo) return { stato: "gia" };
  }
  const buf = Buffer.from(await dati.arrayBuffer());
  await db.fileCondivisoParte.upsert({ where: { hash_n: { hash: t.hash, n } }, create: { hash: t.hash, n, dati: buf }, update: { dati: buf } });
  if ((await db.fileCondivisoParte.count({ where: { hash: t.hash } })) < t.parti) return { stato: "parte" };
  await db.fileCondiviso.update({ where: { hash: t.hash }, data: { completo: true } });
  await audit({ userId: user.id, action: "archivio.condividi", entity: "FileCondiviso", entityId: t.hash, meta: { nome: t.nome, sezione: t.sezione, pagina: t.pagina, riservato: t.riservato, dimensione: t.dimensione } });
  return { stato: "completo" };
}

/** Toglie un file dal sito: chi l'ha caricato o il super admin. Le copie già scaricate sui PC restano lì. */
export async function togliFileCondiviso(hash: string): Promise<void> {
  const user = await requireUser();
  const h = z.string().regex(/^[0-9a-f]{64}$/).parse(hash);
  const c = await db.fileCondiviso.findUnique({ where: { hash: h }, select: { nome: true, caricatoDaId: true } });
  if (!c) return;
  if (c.caricatoDaId !== user.id && !user.superAdmin) throw new Error("Permesso negato");
  await db.fileCondiviso.delete({ where: { hash: h } });
  await audit({ userId: user.id, action: "archivio.togli", entity: "FileCondiviso", entityId: h, meta: { nome: c.nome } });
}

/** Chi vede i file riservati, oltre al super admin. */
export async function utentiRiservati(): Promise<{ id: string; nome: string; scelto: boolean }[]> {
  await requireSuperAdmin();
  const ids = await riservatiIds();
  const us = await db.user.findMany({ where: { active: true, superAdmin: false, role: { notIn: ["DRIVER"] } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: "asc" } });
  return us.map((u) => ({ id: u.id, nome: `${u.firstName} ${u.lastName}`.trim(), scelto: ids.includes(u.id) }));
}

export async function impostaRiservati(ids: string[]): Promise<void> {
  const user = await requireSuperAdmin();
  const validi = z.array(z.string().min(1).max(40)).max(100).parse(ids);
  const esistenti = (await db.user.findMany({ where: { id: { in: validi } }, select: { id: true } })).map((u) => u.id);
  await db.appConfig.upsert({
    where: { key: "archivio.riservati.utenti" },
    create: { key: "archivio.riservati.utenti", value: JSON.stringify(esistenti), type: "string[]", description: "Utenti (id) che, oltre al super admin, vedono i file riservati dell'archivio condiviso", updatedById: user.id },
    update: { value: JSON.stringify(esistenti), updatedById: user.id },
  });
  await audit({ userId: user.id, action: "archivio.riservati", entity: "AppConfig", entityId: "archivio.riservati.utenti", meta: { utenti: esistenti.length } });
}
