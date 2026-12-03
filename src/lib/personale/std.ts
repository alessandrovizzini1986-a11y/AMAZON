import { db } from "@/lib/db";
import { costoPiuComune, tariffeMedie, type ContrattoStd } from "@/domain/personale/std";

/** Contratti STD dell'ultima "Query STD-SL" caricata (null se non ce n'è). */
export async function ultimaQueryStd(finoAMese?: string): Promise<{ versione: string; caricatoIl: Date; contratti: ContrattoStd[] } | null> {
  const u = await db.stdContratto.findFirst({ where: finoAMese ? { versione: { lte: `${finoAMese}-31` } } : {}, orderBy: { versione: "desc" }, select: { versione: true, caricatoIl: true } });
  if (!u) return null;
  const xs = await db.stdContratto.findMany({ where: { versione: u.versione }, orderBy: [{ station: "asc" }, { cognome: "asc" }, { nome: "asc" }] });
  return { versione: u.versione, caricatoIl: u.caricatoIl, contratti: xs.map(({ versione: _v, caricatoIl: _c, ...c }) => ({ ...c, cliente: c.cliente as ContrattoStd["cliente"] })) };
}

/**
 * Costo orario (colonna "Costo", quella che l'agenzia fattura nell'ADIT come ora ordinaria) dell'ultimo file fino al mese dato:
 * medio per station e il più diffuso tra gli Amazon, che serve ad adeguare le tariffe della stima.
 */
export async function tariffeQueryStd(finoAMese?: string): Promise<{ versione: string; costoComune: number | null; perStation: { station: string; costo: number | null; tariffa: number | null; contratti: number }[] } | null> {
  const q = await ultimaQueryStd(finoAMese);
  if (!q) return null;
  const per = tariffeMedie(q.contratti.filter((c) => c.station && c.station !== "PIU_STATION"), q.versione, (c) => c.station!);
  return { versione: q.versione, costoComune: costoPiuComune(q.contratti, q.versione), perStation: per.map((x) => ({ station: x.cliente, costo: x.costo, tariffa: x.tariffa, contratti: x.contratti })) };
}
