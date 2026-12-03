import { db } from "@/lib/db";
import { tariffeMedie, type ContrattoStd } from "@/domain/personale/std";

/** Contratti STD dell'ultima "Query STD-SL" caricata (null se non ce n'è). */
export async function ultimaQueryStd(): Promise<{ versione: string; caricatoIl: Date; contratti: ContrattoStd[] } | null> {
  const u = await db.stdContratto.findFirst({ orderBy: { versione: "desc" }, select: { versione: true, caricatoIl: true } });
  if (!u) return null;
  const xs = await db.stdContratto.findMany({ where: { versione: u.versione }, orderBy: [{ station: "asc" }, { cognome: "asc" }, { nome: "asc" }] });
  return { versione: u.versione, caricatoIl: u.caricatoIl, contratti: xs.map(({ versione: _v, caricatoIl: _c, ...c }) => ({ ...c, cliente: c.cliente as ContrattoStd["cliente"] })) };
}

/** Costo orario medio (colonna "Costo", quella che l'agenzia fattura nell'ADIT come ora ordinaria) dell'ultimo file, per station. */
export async function tariffeQueryStd(): Promise<{ versione: string; perStation: { station: string; costo: number | null; tariffa: number | null; contratti: number }[] } | null> {
  const q = await ultimaQueryStd();
  if (!q) return null;
  const per = tariffeMedie(q.contratti.filter((c) => c.station && c.station !== "PIU_STATION"), q.versione, (c) => c.station!);
  return { versione: q.versione, perStation: per.map((x) => ({ station: x.cliente, costo: x.costo, tariffa: x.tariffa, contratti: x.contratti })) };
}
