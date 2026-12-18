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

/**
 * Il forecast in uso oggi per un mese, sommato dal database per station, settimana e tipo di servizio, con il file da cui
 * viene. Stessa regola delle pagine (`statoAlla`: per station, giorno e linea vale il file con la versione più alta, poi
 * il caricato più tardi): l'ordine dei file si calcola qui con `ordineFile` e il database sceglie solo il più alto.
 * Lo usa l'assistente (richiesta #8 del sito, 18/12/2026: prima leggeva «l'ultimo file caricato» e solo l'ultimo mese).
 */
export async function forecastInUsoMese(mese: string, station: string | null): Promise<{ station: string; settimana: number; servizio: string; linea: string; file: string; rotte: number }[]> {
  const { ordineFile } = await import("@/domain/forecast/storico");
  const vers = await versioniForecast();
  if (!vers.length) return [];
  // stesso confronto di `statoAlla` (per codice dei caratteri, non per alfabeto): il più alto è il file in uso
  const ordine = [...vers].sort((a, b) => { const x = ordineFile(a), y = ordineFile(b); return x < y ? -1 : x > y ? 1 : 0; }).map((f, i) => ({ id: f.id, linea: f.linea, nome: f.nome, o: i }));
  const [a, m] = mese.split("-").map(Number);
  const da = new Date(Date.UTC(a, m - 1, 1)), fino = new Date(Date.UTC(a, m, 1));
  return db.$queryRaw<{ station: string; settimana: number; servizio: string; linea: string; file: string; rotte: number }[]>`
    with f as (select * from jsonb_to_recordset(${JSON.stringify(ordine)}::jsonb) as x(id text, linea text, nome text, o int)),
    scelto as (
      select distinct on (r.station, r.data, f.linea) r.station, r.data, r."fileId"
      from "ForecastRoute" r join f on f.id = r."fileId"
      where r.data >= ${da} and r.data < ${fino}
      order by r.station, r.data, f.linea, f.o desc
    )
    select r.station, r.week as settimana, r."serviceType" as servizio, f.linea, f.nome as file, sum(r.routes)::int as rotte
    from "ForecastRoute" r join scelto s on s."fileId" = r."fileId" and s.station = r.station and s.data = r.data join f on f.id = r."fileId"
    where r.data >= ${da} and r.data < ${fino} and (${station}::text is null or r.station = ${station})
    group by 1, 2, 3, 4, 5 order by 1, min(r.data), 4, 3`;
}

/** I mesi che hanno righe di forecast (in un file qualsiasi), dal più recente: una riga per mese, contata dal database. */
export async function mesiForecast(): Promise<string[]> {
  const r = await db.$queryRaw<{ m: string }[]>`select distinct to_char(data, 'YYYY-MM') as m from "ForecastRoute" order by 1 desc`;
  return r.map((x) => x.m);
}

/** I file di forecast salvati, con le date che coprono: così si sa quali ci sono davvero e quale è il più nuovo di ogni linea. */
export async function fileForecast(): Promise<{ nome: string; linea: string; caricatoIl: Date; versione: string; dal: string | null; al: string | null; righe: number; rotte: number }[]> {
  const [vers, somme] = await Promise.all([
    versioniForecast(),
    db.forecastRoute.groupBy({ by: ["fileId"], _min: { data: true }, _max: { data: true }, _sum: { routes: true }, _count: { _all: true } }),
  ]);
  const m = new Map(somme.map((x) => [x.fileId, x]));
  const g = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? null;
  return vers.map((f) => { const x = m.get(f.id); return { nome: f.nome, linea: f.linea, caricatoIl: new Date(f.caricatoIl), versione: f.versione, dal: g(x?._min.data), al: g(x?._max.data), righe: x?._count._all ?? 0, rotte: x?._sum.routes ?? 0 }; })
    .sort((a, b) => b.caricatoIl.getTime() - a.caricatoIl.getTime());
}
