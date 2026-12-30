import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { can } from "@/lib/rbac";
import { durataMin, tappeDelGiorno, type Tappa } from "@/domain/telematica";
import { codiciZona } from "@/domain/gls/zone";
import { cellaDi, disegnaZone, fuoriZona, leggiIndirizzo, puntoDi, type PuntoVia, type RigaCella, type ZonaDisegnata } from "@/domain/gls/mappaZone";

/**
 * Dove si fermano i furgoni di ogni zona: dal percorso del GPS alle celle della mappa (GlsZonaCella). Le vie si cercano nella
 * tabella del sito, non fuori. Vale solo un furgone che quel giorno, nel log, aveva una zona sola.
 */
export async function registraCelle(giorni: readonly string[]): Promise<number> {
  let n = 0;
  for (const giorno of giorni) {
    const log = await db.glsLogGiro.findMany({ where: { data: giorno, targa: { not: null } }, select: { targa: true, zona: true } }), zone = new Map<string, Set<string>>();
    for (const x of log) zone.set(x.targa!, new Set([...(zone.get(x.targa!) ?? []), ...codiciZona(x.zona)]));
    const targhe = [...zone].filter(([, z]) => z.size === 1).map(([t]) => t);
    const percorsi = targhe.length ? await db.telematicaGiorno.findMany({ where: { giorno, targa: { in: targhe }, km: { gte: 1 }, tappe: { not: Prisma.DbNull } }, select: { targa: true, tappe: true } }) : [];
    // una sosta di zero minuti è un semaforo
    const soste = percorsi.flatMap((p) => tappeDelGiorno(p.tappe as Tappa[] | null).flatMap((t) => { const a = t.t === "S" && durataMin(t) >= 1 ? leggiIndirizzo(t.dove) : null; return a && !fuoriZona(a.via) ? [{ zona: [...zone.get(p.targa)!][0], a }] : []; }));
    const vie = soste.length ? await db.glsVia.findMany({ where: { chiave: { in: [...new Set(soste.flatMap((s) => [s.a.via, s.a.paese]))] } } }) : [], mappa = new Map(vie.map((v) => [v.chiave, v.punti as unknown as PuntoVia[]]));
    const celle = new Map<string, { data: string; zona: string; q: number; r: number; soste: number }>();
    for (const s of soste) { const p = puntoDi(s.a, mappa); if (!p) continue; const c = cellaDi(p), k = `${s.zona}|${c.q}|${c.r}`, x = celle.get(k); if (x) x.soste++; else celle.set(k, { data: giorno, zona: s.zona, ...c, soste: 1 }); }
    if (!celle.size) continue; // niente di nuovo: quello che c'è resta
    await db.$transaction([db.glsZonaCella.deleteMany({ where: { data: giorno } }), db.glsZonaCella.createMany({ data: [...celle.values()] })]);
    n += celle.size;
  }
  return n;
}

/** Ogni notte e a ogni log caricato: gli ultimi 7 giorni del log (può essere corretto) e quelli mai fatti che hanno ancora i percorsi. */
export async function registraCelleRecenti(): Promise<number> {
  const g = await db.$queryRaw<{ data: string }[]>`
    with giorni as (select data from "GlsLogGiro" group by data), ultimi as (select data from giorni order by data desc limit 7)
    select data from ultimi union
    (select data from giorni g where data >= '2026-08-24' and not exists (select 1 from "GlsZonaCella" c where c.data = g.data)
      and exists (select 1 from "GlsLogGiro" l join "TelematicaGiorno" t on t.targa = l.targa and t.giorno = l.data and t.tappe is not null and t.km >= 1 where l.data = g.data) order by data desc limit 15)`;
  return registraCelle(g.map((x) => x.data));
}

/** La mappa nasce dalla telematica: la vede chi vede quella, il titolare e chi ha `gls.telematica`. */
export const vedeMappaZone = (user: Parameters<typeof can>[0] & { superAdmin?: boolean }) => !!user.superAdmin || can(user, "gls.telematica");

export type MappaZoneDati = { zone: ZonaDisegnata[]; /** giorni con almeno un furgone visto */ giorni: number };
/** I confini nel periodo. Le somme le fa il database: arrivano poche migliaia di righe, mai le soste. */
export async function datiMappaZone(dal: string, al: string): Promise<MappaZoneDati> {
  const [righe, visti, tot] = await Promise.all([
    db.$queryRaw<RigaCella[]>`select zona, q, r, count(*)::int as giorni from "GlsZonaCella" where data >= ${dal} and data <= ${al} group by zona, q, r having count(*) >= 2`,
    db.$queryRaw<{ zona: string; n: number }[]>`select zona, count(distinct data)::int as n from "GlsZonaCella" where data >= ${dal} and data <= ${al} group by zona`,
    db.$queryRaw<{ n: number }[]>`select count(distinct data)::int as n from "GlsZonaCella" where data >= ${dal} and data <= ${al}`,
  ]);
  return { zone: disegnaZone(righe, new Map(visti.map((x) => [x.zona, x.n]))), giorni: tot[0]?.n ?? 0 };
}
