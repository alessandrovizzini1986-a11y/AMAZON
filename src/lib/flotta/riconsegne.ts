import "server-only";
import { db } from "@/lib/db";
import { getConfigRaw } from "@/lib/config";
import { chiaveVoce, type FlottaVoce, type RigaRiconsegna, type StatoRiconsegna, type TipoRiconsegna } from "@/domain/flotta/riconsegne";

/**
 * Il piano delle riconsegne (tabella `RiconsegnaPrevista`) e, accanto, i furgoni che il sito vede oggi per le stesse
 * station e gli stessi noleggiatori: solo le voci del piano, non tutta la flotta. Regole in src/domain/flotta/riconsegne.ts.
 */
export async function pianoRiconsegne(): Promise<{ righe: RigaRiconsegna[]; flotta: FlottaVoce[]; nome: string | null; numero: string | null }> {
  const [r, nome, numero] = await Promise.all([
    db.riconsegnaPrevista.findMany({ orderBy: [{ giorno: "asc" }, { station: "asc" }, { ordine: "asc" }, { noleggiatore: "asc" }] }),
    getConfigRaw("flotta.riconsegne.destinatario").catch(() => ""),
    getConfigRaw("flotta.riconsegne.whatsapp").catch(() => ""),
  ]);
  const righe: RigaRiconsegna[] = r.map((x) => ({
    id: x.id, giorno: x.giorno, station: x.station, noleggiatore: x.noleggiatore, contratto: x.contratto, quantita: x.quantita, tipo: x.tipo as TipoRiconsegna,
    dove: x.dove, nota: x.nota, targhe: x.targhe, stato: x.stato as StatoRiconsegna, fatti: x.fatti, esitoNota: x.esitoNota,
  }));
  const station = [...new Set(righe.map((x) => x.station))], societa = [...new Set(righe.map((x) => x.noleggiatore))];
  const mezzi = station.length ? await db.vehicle.findMany({
    where: { stato: { not: "DISMESSO" }, station: { code: { in: station } }, leasingCompany: { in: societa, mode: "insensitive" } },
    select: { targa: true, stato: true, leasingCompany: true, tipoContratto: true, station: { select: { code: true } } }, orderBy: { targa: "asc" },
  }) : [];
  // le voci del piano: per «ALD» conta il tipo di contratto (LT), per gli altri tutti i furgoni del noleggiatore
  const voci = new Map<string, FlottaVoce>();
  for (const x of righe) { const k = chiaveVoce(x.station, x.noleggiatore, x.contratto); if (!voci.has(k)) voci.set(k, { station: x.station, noleggiatore: x.noleggiatore, contratto: x.noleggiatore === "ALD" ? x.contratto : null, targhe: [] }); }
  for (const m of mezzi) {
    const soc = societa.find((s) => s.toLowerCase() === (m.leasingCompany ?? "").toLowerCase()); if (!soc) continue;
    const v = voci.get(chiaveVoce(m.station.code, soc, m.tipoContratto)) ?? (soc === "ALD" ? undefined : voci.get(chiaveVoce(m.station.code, soc, null)));
    v?.targhe.push({ targa: m.targa, stato: m.stato, contratto: m.tipoContratto });
  }
  return { righe, flotta: [...voci.values()], nome: nome.trim() || null, numero: numero.replace(/\D/g, "") || null };
}
