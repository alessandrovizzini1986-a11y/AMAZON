"use server";

import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { doveArchivio, type FiltroArchivio } from "./filtro";

export type RigaExcelArchivio = { meseBusta: string; gruppo: string; station: string; codice: string; nome: string; qualifica: string; livello: string; totCompetenze: number | null; totTrattenute: number | null; netto: number | null; oreLav: number | null; ggLav: number | null; daControllare: boolean };

/**
 * Le righe dell'Excel dell'elenco, con gli stessi filtri della pagina: si leggono quando il titolare preme "Scarica Excel"
 * e sono sempre tutte, anche quando la tabella a video mostra solo le prime.
 */
export async function righeExcelArchivio(f: FiltroArchivio): Promise<RigaExcelArchivio[]> {
  await requireSuperAdmin();
  if (!f.q.trim() && !/^\d{4}-\d{2}$/.test(f.mese)) return [];
  return db.bustaCedolino.findMany({
    where: doveArchivio(f), take: 1500, orderBy: f.q.trim() ? [{ nome: "asc" }, { meseBusta: "asc" }] : [{ station: "asc" }, { nome: "asc" }],
    select: { meseBusta: true, gruppo: true, station: true, codice: true, nome: true, qualifica: true, livello: true, totCompetenze: true, totTrattenute: true, netto: true, oreLav: true, ggLav: true, daControllare: true },
  });
}
