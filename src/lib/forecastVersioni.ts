import "server-only";
import { db } from "@/lib/db";
import { versioneFile, type FileVersione } from "@/domain/forecast/storico";

/** Versione (domenica della settimana di emissione) di ogni file di forecast, dal nome e dalla prima data. */
export async function versioniForecast(): Promise<(FileVersione & { nome: string })[]> {
  const [files, min] = await Promise.all([
    db.forecastFile.findMany({ select: { id: true, nome: true, linea: true, caricatoIl: true } }),
    db.forecastRoute.groupBy({ by: ["fileId"], _min: { data: true } }),
  ]);
  const m = new Map(min.map((x) => [x.fileId, x._min.data?.toISOString().slice(0, 10)]));
  return files.map((f) => ({ id: f.id, nome: f.nome, linea: f.linea, caricatoIl: f.caricatoIl.toISOString(), versione: versioneFile(f.nome, m.get(f.id) ?? f.caricatoIl.toISOString().slice(0, 10)) }));
}

/**
 * Il forecast in uso oggi per una linea e un periodo: rotte per station e giorno, con la regola delle pagine (per ogni station,
 * giorno e linea vale il file con la versione più alta, `statoAlla`). Somme fatte dal database. Lo usano l'anteprima dei file
 * di forecast e gli incentivi Peak.
 */
export async function forecastInUsoPer(linea: "ND" | "SD", da: string, a: string): Promise<{ station: string; data: string; routes: number }[]> {
  const { statoAlla } = await import("@/domain/forecast/storico");
  const vers = (await versioniForecast()).filter((f) => f.linea === linea);
  if (!vers.length) return [];
  const g = await db.forecastRoute.groupBy({
    by: ["fileId", "station", "data"], where: { fileId: { in: vers.map((f) => f.id) }, data: { gte: new Date(`${da}T00:00:00Z`), lte: new Date(`${a}T00:00:00Z`) } }, _sum: { routes: true },
  });
  const righe = g.map((r) => ({ fileId: r.fileId, station: r.station, data: r.data.toISOString().slice(0, 10), cycle: "", classe: "", routes: r._sum.routes ?? 0 }));
  return statoAlla(vers, righe, "9999-12-31").map((r) => ({ station: r.station, data: r.data, routes: r.routes }));
}
