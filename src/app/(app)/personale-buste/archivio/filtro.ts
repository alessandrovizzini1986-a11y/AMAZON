import type { Prisma } from "@prisma/client";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

export type FiltroArchivio = { mese: string; gruppo: string; station: string; q: string };

/** Dove cercare i cedolini dell'elenco: per nome o codice in tutti i mesi, oppure mese, gruppo e station. Lo usano la pagina e l'Excel. */
export function doveArchivio(f: FiltroArchivio): Prisma.BustaCedolinoWhereInput {
  const q = f.q.trim().slice(0, 60), station = DS_FATTURATO.includes(f.station) ? f.station : "";
  return q ? { OR: [{ nome: { contains: q, mode: "insensitive" } }, { codice: { contains: q, mode: "insensitive" } }, { matricola: { contains: q } }] } : { meseBusta: f.mese, gruppo: f.gruppo === "STD" ? "STD" : "SIC", ...(station ? { station } : {}) };
}
