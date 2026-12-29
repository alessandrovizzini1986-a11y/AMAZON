"use server";

import { z } from "zod";
import { requireUser, type SessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { STATIONS } from "@/domain/presenze/regole";
import { MAX_PARTE, MAX_PARTI, scadenzaCondiviso } from "@/domain/presenze/condivisi";
import { fileDiOperations, KIND_OPERATIONS, stessoPeriodo } from "@/domain/presenze/operations";
import { accessoLettura, accessoScrittura } from "./accesso";

/** Togliere un file dal sito: solo l'ufficio (un operations, se ha sbagliato file, carica quello giusto). */
const puoScrivere = (u: SessionUser) => can(u, "presenze.run") || can(u, "costi.run");

export type Condiviso = {
  hash: string; nome: string; kind: string; station: string | null; tipo: string | null; mesi: string[];
  meta: unknown; formato: "FILE" | "RIGHE"; parti: number; size: number;
  caricatoDa: string; caricatoIl: string; scadeIl: string;
};

/** Elenco dei file condivisi ancora validi (senza contenuto) e di quelli tolti, che i PC devono togliere anche loro. */
export async function elencoCondivisi(): Promise<{ file: Condiviso[]; tolti: string[]; puoCaricare: boolean; /** un operations manda al sito solo i tracking di queste station */ soloStation?: string[] }> {
  const user = await requireUser();
  const accesso = accessoLettura(user);
  if (!accesso) throw new Error("Permesso negato");
  // un operations riceve solo i tracking e gli export Zucchetti delle sue station: gli altri file non arrivano nemmeno al suo browser
  const tutte = await db.presenzeFileCondiviso.findMany({
    where: { scadeIl: { gt: new Date() }, ...(accesso.tutte ? {} : { kind: { in: KIND_OPERATIONS }, station: { in: accesso.stations } }) },
    select: { hash: true, nome: true, kind: true, station: true, tipo: true, mesi: true, meta: true, formato: true, parti: true, size: true, completo: true, caricatoDa: true, caricatoIl: true, scadeIl: true, eliminatoIl: true },
    orderBy: { caricatoIl: "asc" },
  });
  const righe = accesso.tutte ? tutte : tutte.filter((r) => fileDiOperations(r, accesso.stations));
  return {
    file: righe.filter((r) => r.completo && !r.eliminatoIl).map((r) => ({
      hash: r.hash, nome: r.nome, kind: r.kind, station: r.station, tipo: r.tipo, mesi: r.mesi, meta: r.meta,
      formato: r.formato === "RIGHE" ? "RIGHE" : "FILE", parti: r.parti, size: r.size,
      caricatoDa: r.caricatoDa, caricatoIl: r.caricatoIl.toISOString(), scadeIl: r.scadeIl.toISOString(),
    })),
    tolti: righe.filter((r) => r.eliminatoIl).map((r) => r.hash),
    puoCaricare: !!accessoScrittura(user),
    ...(accesso.tutte ? {} : { soloStation: accesso.stations }),
  };
}

/** Come si segna un file che ha lasciato il posto a una versione nuova (diverso da «tolto a mano da <nome>»). */
const SOSTITUITO = "sostituito da una versione nuova";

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
  const accesso = accessoScrittura(user);
  if (!accesso) throw new Error("Permesso negato");
  const t = testata.parse(JSON.parse(String(fd.get("testata") ?? "")));
  // un operations carica solo i tracking e gli export Zucchetti delle sue station
  if (!accesso.tutte && !fileDiOperations(t, accesso.stations)) throw new Error("Puoi caricare solo i tracking e gli export Zucchetti delle tue station");
  const n = z.coerce.number().int().min(0).max(t.parti - 1).parse(fd.get("n"));
  const dati = fd.get("dati");
  if (!(dati instanceof Blob) || dati.size > MAX_PARTE) throw new Error("Parte non valida");
  // un tracking o uno Zucchetti è sempre il file com'è: «righe già lette» valgono solo per i CSV di Amazon
  if (t.kind !== "FLEX" && t.formato !== "FILE") throw new Error("Formato non valido per questo tipo di file");
  // la scheda non deve portare dentro il contenuto (il contenuto viaggia nelle parti). Tipo, station e mesi che gli altri PC
  // leggeranno sono quelli controllati qui sopra, non quelli scritti nella scheda: un file non può dirsi di un'altra station
  const { buffer: _b, flexRows: _f, ...resto } = t.meta as Record<string, unknown>;
  const meta = { ...resto, kind: t.kind, station: t.station ?? undefined, tipo: t.tipo ?? undefined, mesi: t.mesi, hash: t.hash, nome: t.nome };

  if (n === 0) {
    const ora = new Date();
    // pulizia: i file scaduti spariscono (con le parti) a ogni nuovo caricamento, così il database non cresce
    await db.presenzeFileCondiviso.deleteMany({ where: { scadeIl: { lt: ora } } });
    const c = await db.presenzeFileCondiviso.findUnique({ where: { hash: t.hash }, select: { completo: true, eliminatoIl: true, eliminatoDa: true } });
    // tolto a mano: torna solo se chi lo carica ha premuto «Caricalo lo stesso» (titolare 29/12/2026). Sostituito da una versione nuova: chi lo ricarica lo rimette in vigore
    // (caricato X, poi Y per sbaglio, poi di nuovo X: deve valere X)
    if (c?.eliminatoIl && c.eliminatoDa !== SOSTITUITO && fd.get("rimetti") !== "1") return { stato: "tolto" };
    if (c?.completo && !c.eliminatoIl) return { stato: "gia" };
    const dati0 = { nome: t.nome, kind: t.kind, station: t.station, tipo: t.tipo, mesi: t.mesi, meta: meta as object, formato: t.formato, size: t.size, parti: t.parti, caricatoDaId: user.id, caricatoDa: user.name, caricatoIl: ora, scadeIl: scadenzaCondiviso(t.mesi, ora) };
    await db.$transaction([
      db.presenzeFileParte.deleteMany({ where: { hash: t.hash } }),
      db.presenzeFileCondiviso.upsert({ where: { hash: t.hash }, create: { hash: t.hash, ...dati0 }, update: { ...dati0, completo: false, eliminatoIl: null, eliminatoDa: null } }),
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
  // un tracking o uno Zucchetti rimandato con lo stesso nome sostituisce la versione vecchia (i CSV Amazon hanno spesso lo stesso nome: restano tutti).
  // Un tracking sostituisce anche quelli della stessa station, dello stesso tipo e degli stessi mesi, comunque si chiamino e
  // chiunque li abbia caricati (richiesta n. 10 del sito: chi corregge il file lo ricarica e vale quello nuovo).
  // Lo stesso per un export Zucchetti della stessa station e dello stesso mese (22/12/2026): vale l'ultimo scaricato
  let sostituiti = 0;
  if (t.kind !== "FLEX") {
    const candidati = await db.presenzeFileCondiviso.findMany({
      where: { kind: t.kind, station: t.station, tipo: t.tipo, hash: { not: t.hash }, completo: true, eliminatoIl: null, caricatoIl: { lt: fatto.caricatoIl } },
      select: { hash: true, nome: true, mesi: true },
    });
    const vecchi = candidati.filter((v) => v.nome === t.nome || stessoPeriodo(v.mesi, t.mesi));
    if (vecchi.length) {
      const hs = vecchi.map((v) => v.hash);
      // i pezzi del file sostituito restano fino alla sua scadenza: nessuno li scarica più (il file risulta tolto), ma un
      // file sostituito per sbaglio si può rimettere in vigore. Chi carica non cancella niente per sempre
      await db.presenzeFileCondiviso.updateMany({ where: { hash: { in: hs } }, data: { eliminatoIl: new Date(), eliminatoDa: SOSTITUITO } });
      sostituiti = hs.length;
    }
  }
  await audit({ userId: user.id, action: "presenze.condividi", entity: "PresenzeFileCondiviso", entityId: t.hash, meta: { nome: t.nome, kind: t.kind, station: t.station, mesi: t.mesi, size: t.size, sostituiti, ...(fd.get("rimetti") === "1" ? { rimesso: true } : {}) } });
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
