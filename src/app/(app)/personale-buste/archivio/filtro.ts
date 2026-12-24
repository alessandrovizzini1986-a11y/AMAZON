import type { Prisma } from "@prisma/client";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

/** Station con buste in archivio: le DS Amazon e GLS (autisti e coordinatori; gli addetti movimentazione non si caricano). */
export const STATION_BUSTE = [...DS_FATTURATO, "GLS"];

/** `codice` (dai collegamenti dei Controlli e di Buste paga): tutti i cedolini con quel codice (o quella matricola) esatto, in tutti i mesi; con `gruppoCodice` solo SIC o solo STD. */
export type FiltroArchivio = { mese: string; gruppo: string; station: string; q: string; codice?: string; gruppoCodice?: string };

/** Dove cercare i cedolini dell'elenco: per nome o codice in tutti i mesi, oppure mese, gruppo e station. Lo usano la pagina e l'Excel. */
export function doveArchivio(f: FiltroArchivio): Prisma.BustaCedolinoWhereInput {
  const q = f.q.trim().slice(0, 60), station = STATION_BUSTE.includes(f.station) ? f.station : "";
  if (f.codice) return { OR: [{ codice: f.codice }, { matricola: f.codice }], ...(f.gruppoCodice === "SIC" || f.gruppoCodice === "STD" ? { gruppo: f.gruppoCodice } : {}) };
  return q ? { OR: [{ nome: { contains: q, mode: "insensitive" } }, { codice: { contains: q, mode: "insensitive" } }, { matricola: { contains: q } }, { cf: { equals: q.toUpperCase() } }] } : { meseBusta: f.mese, gruppo: f.gruppo === "STD" ? "STD" : "SIC", ...(station ? { station } : {}) };
}
