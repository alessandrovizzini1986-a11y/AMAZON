import "server-only";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { codiciZona } from "@/domain/gls/zone";
import { disegnaZone, esagoniDelGiorno, type FermataConsegna, type RigaCella, type ZonaDisegnata } from "@/domain/gls/mappaZone";

/**
 * Dove si consegna in ogni zona: dai giri di Bettermile e dal log agli esagoni della mappa (GlsZonaEsagono). Contano le fermate con
 * almeno una consegna: i ritiri hanno zone loro. Si rifà a ogni giro, a ogni log caricato e ogni notte, perché log e giri arrivano in
 * ordine qualsiasi: serve l'uno e l'altro.
 */
export async function registraEsagoni(giorni: readonly string[]): Promise<number> {
  let n = 0;
  for (const giorno of giorni) {
    const [log, fermate] = await Promise.all([
      db.glsLogGiro.findMany({ where: { data: giorno }, select: { pda: true, zona: true } }),
      db.$queryRaw<FermataConsegna[]>`select g.pda, (f->>0)::float as lat, (f->>1)::float as lon from "GlsBmGiro" g, jsonb_array_elements(g.fermate) f
        where g.giorno = ${giorno} and exists (select 1 from jsonb_array_elements(f->5) l where l->>1 = 'C')`,
    ]);
    const zone = new Map<number, Set<string>>();
    for (const x of log) zone.set(x.pda, new Set([...(zone.get(x.pda) ?? []), ...codiciZona(x.zona)]));
    const righe = esagoniDelGiorno(fermate, zone);
    if (!righe.length) continue; // manca il log o il giro: quello che c'è resta
    await db.$transaction([db.glsZonaEsagono.deleteMany({ where: { data: giorno } }), db.glsZonaEsagono.createMany({ data: righe.map((x) => ({ data: giorno, ...x })) })]);
    n += righe.length;
  }
  return n;
}

/** Gli ultimi 7 giorni letti (il log può essere corretto) e quelli che hanno log e giri ma non sono ancora nella mappa. */
export async function registraEsagoniRecenti(): Promise<number> {
  const g = await db.$queryRaw<{ data: string }[]>`
    (select giorno as data from "GlsBmGiorno" where letti > 0 order by giorno desc limit 7) union
    (select b.giorno from "GlsBmGiorno" b where b.letti > 0 and not exists (select 1 from "GlsZonaEsagono" e where e.data = b.giorno)
      and exists (select 1 from "GlsLogGiro" l where l.data = b.giorno) order by b.giorno desc limit 15)`;
  return registraEsagoni(g.map((x) => x.data));
}

/** Chi vede la mappa: il titolare e chi ha `gls.telematica`, come quando nasceva dal GPS. Aprirla ad altri lo decide il titolare. */
export const vedeMappaZone = (user: Parameters<typeof can>[0] & { superAdmin?: boolean }) => !!user.superAdmin || can(user, "gls.telematica");

export type MappaZoneDati = { zone: ZonaDisegnata[]; /** giorni nella mappa */ giorni: number; /** l'ultimo */ ultimo: string | null };
/** I confini nel periodo. Le somme le fa il database: mai le singole fermate. */
export async function datiMappaZone(dal: string, al: string): Promise<MappaZoneDati> {
  const [righe, visti, tot] = await Promise.all([
    db.$queryRaw<RigaCella[]>`select zona, q, r, count(*)::int as giorni from "GlsZonaEsagono" where data >= ${dal} and data <= ${al} group by zona, q, r having count(*) >= 2`,
    db.$queryRaw<{ zona: string; n: number }[]>`select zona, count(distinct data)::int as n from "GlsZonaEsagono" where data >= ${dal} and data <= ${al} group by zona`,
    db.$queryRaw<{ n: number; ultimo: string | null }[]>`select count(distinct data)::int as n, max(data) as ultimo from "GlsZonaEsagono" where data >= ${dal} and data <= ${al}`,
  ]);
  return { zone: disegnaZone(righe, new Map(visti.map((x) => [x.zona, x.n]))), giorni: tot[0]?.n ?? 0, ultimo: tot[0]?.ultimo ?? null };
}
