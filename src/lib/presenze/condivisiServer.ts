"use server";

import { z } from "zod";
import { requireUser, type SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { STATIONS } from "@/domain/presenze/regole";
import { MAX_PARTE, MAX_PARTI, scadenzaCondiviso } from "@/domain/presenze/condivisi";

/** Chi vede i controlli presenze (o i costi di fine mese, che usano gli stessi file) può scaricarli. */
const puoLeggere = (u: SessionUser) => can(u, "presenze.view") || can(u, "costi.run");
/** Chi può caricare file nell'archivio presenze può anche condividerli e toglierli. */
const puoScrivere = (u: SessionUser) => can(u, "presenze.run") || can(u, "costi.run");

export type Condiviso = {
  hash: string; nome: string; kind: string; station: string | null; tipo: string | null; mesi: string[];
  meta: unknown; formato: "FILE" | "RIGHE"; parti: number; size: number;
  caricatoDa: string; caricatoIl: string; scadeIl: string;
};

/** Elenco dei file condivisi ancora validi (senza contenuto) e di quelli tolti, che i PC devono togliere anche loro. */
export async function elencoCondivisi(): Promise<{ file: Condiviso[]; tolti: string[]; puoCaricare: boolean }> {
  const user = await requireUser();
  if (!puoLeggere(user)) throw new Error("Permesso negato");
  const righe = await db.presenzeFileCondiviso.findMany({
    where: { scadeIl: { gt: new Date() } },
    select: { hash: true, nome: true, kind: true, station: true, tipo: true, mesi: true, meta: true, formato: true, parti: true, size: true, completo: true, caricatoDa: true, caricatoIl: true, scadeIl: true, eliminatoIl: true },
    orderBy: { caricatoIl: "asc" },
  });
  return {
    file: righe.filter((r) => r.completo && !r.eliminatoIl).map((r) => ({
      hash: r.hash, nome: r.nome, kind: r.kind, station: r.station, tipo: r.tipo, mesi: r.mesi, meta: r.meta,
      formato: r.formato === "RIGHE" ? "RIGHE" : "FILE", parti: r.parti, size: r.size,
      caricatoDa: r.caricatoDa, caricatoIl: r.caricatoIl.toISOString(), scadeIl: r.scadeIl.toISOString(),
    })),
    tolti: righe.filter((r) => r.eliminatoIl).map((r) => r.hash),
    puoCaricare: puoScrivere(user),
  };
}

const hash = z.string().regex(/^[0-9a-f]{64}$/);
const testata = z.object({
  hash,
  nome: z.string().min(1).max(300),
  kind: z.enum(["TRACKING", "ZUCCHETTI", "FLEX"]),
  station: z.enum(STATIONS).nullable(),
  tipo: z.enum(["SIC", "STD"]).nullable(),
  mesi: z.array(z.string().regex(/^\d{4}-\d{2}$/)).min(1).max(24),
  formato: z.enum(["FILE", "RIGHE"]),
  parti: z.number().int().min(1).max(MAX_PARTI),
  size: z.number().int().min(0).max(MAX_PARTI * MAX_PARTE),
  meta: z.record(z.unknown()),
});

/**
 * Riceve una parte di un file (la prima porta anche la scheda del file). Quando sono arrivate tutte
 * il file diventa visibile agli altri PC, e le versioni vecchie con lo stesso nome vengono tolte.
 */
export async function caricaParteCondivisa(fd: FormData): Promise<{ stato: "parte" | "completo" | "gia" | "tolto" }> {
  const user = await requireUser();
  if (!puoScrivere(user)) throw new Error("Permesso negato");
  const t = testata.parse(JSON.parse(String(fd.get("testata") ?? "")));
  const n = z.coerce.number().int().min(0).max(t.parti - 1).parse(fd.get("n"));
  const dati = fd.get("dati");
  if (!(dati instanceof Blob) || dati.size > MAX_PARTE) throw new Error("Parte non valida");
  // la scheda non deve portare dentro il contenuto (il contenuto viaggia nelle parti)
  const { buffer: _b, flexRows: _f, ...meta } = t.meta as Record<string, unknown>;

  if (n === 0) {
    const ora = new Date();
    // pulizia: i file scaduti spariscono (con le parti) a ogni nuovo caricamento, così il database non cresce
    await db.presenzeFileCondiviso.deleteMany({ where: { scadeIl: { lt: ora } } });
    const c = await db.presenzeFileCondiviso.findUnique({ where: { hash: t.hash }, select: { completo: true, eliminatoIl: true } });
    if (c?.eliminatoIl) return { stato: "tolto" };
    if (c?.completo) return { stato: "gia" };
    const dati0 = { nome: t.nome, kind: t.kind, station: t.station, tipo: t.tipo, mesi: t.mesi, meta: meta as object, formato: t.formato, size: t.size, parti: t.parti, caricatoDaId: user.id, caricatoDa: user.name, caricatoIl: ora, scadeIl: scadenzaCondiviso(t.mesi, ora) };
    await db.$transaction([
      db.presenzeFileParte.deleteMany({ where: { hash: t.hash } }),
      db.presenzeFileCondiviso.upsert({ where: { hash: t.hash }, create: { hash: t.hash, ...dati0 }, update: { ...dati0, completo: false } }),
    ]);
  } else {
    const c = await db.presenzeFileCondiviso.findUnique({ where: { hash: t.hash }, select: { completo: true, caricatoDaId: true, parti: true } });
    if (!c || c.caricatoDaId !== user.id || c.parti !== t.parti) throw new Error("Caricamento non iniziato");
    if (c.completo) return { stato: "gia" };
  }
  await db.presenzeFileParte.upsert({
    where: { hash_n: { hash: t.hash, n } },
    create: { hash: t.hash, n, dati: Buffer.from(await dati.arrayBuffer()) },
    update: { dati: Buffer.from(await dati.arrayBuffer()) },
  });
  if ((await db.presenzeFileParte.count({ where: { hash: t.hash } })) < t.parti) return { stato: "parte" };

  const fatto = await db.presenzeFileCondiviso.update({ where: { hash: t.hash }, data: { completo: true }, select: { caricatoIl: true } });
  // un tracking o uno Zucchetti rimandato con lo stesso nome sostituisce la versione vecchia (i CSV Amazon hanno spesso lo stesso nome: restano tutti)
  let sostituiti = 0;
  if (t.kind !== "FLEX") {
    const vecchi = await db.presenzeFileCondiviso.findMany({
      where: { kind: t.kind, station: t.station, tipo: t.tipo, nome: t.nome, hash: { not: t.hash }, completo: true, eliminatoIl: null, caricatoIl: { lt: fatto.caricatoIl } },
      select: { hash: true },
    });
    if (vecchi.length) {
      const hs = vecchi.map((v) => v.hash);
      await db.$transaction([
        db.presenzeFileParte.deleteMany({ where: { hash: { in: hs } } }),
        db.presenzeFileCondiviso.updateMany({ where: { hash: { in: hs } }, data: { eliminatoIl: new Date(), eliminatoDa: "sostituito da una versione nuova" } }),
      ]);
      sostituiti = hs.length;
    }
  }
  await audit({ userId: user.id, action: "presenze.condividi", entity: "PresenzeFileCondiviso", entityId: t.hash, meta: { nome: t.nome, kind: t.kind, station: t.station, mesi: t.mesi, size: t.size, sostituiti } });
  return { stato: "completo" };
}

/** Toglie un file dal sito: gli altri PC lo tolgono alla prossima apertura e non lo rimandano. */
export async function togliCondiviso(h: string): Promise<void> {
  const user = await requireUser();
  if (!puoScrivere(user)) throw new Error("Permesso negato");
  const k = hash.parse(h);
  const c = await db.presenzeFileCondiviso.findUnique({ where: { hash: k }, select: { nome: true, eliminatoIl: true } });
  if (!c || c.eliminatoIl) return;
  await db.$transaction([
    db.presenzeFileParte.deleteMany({ where: { hash: k } }),
    db.presenzeFileCondiviso.update({ where: { hash: k }, data: { eliminatoIl: new Date(), eliminatoDa: user.name } }),
  ]);
  await audit({ userId: user.id, action: "presenze.condiviso.togli", entity: "PresenzeFileCondiviso", entityId: k, meta: { nome: c.nome } });
}
