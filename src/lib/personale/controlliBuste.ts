import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { controlloCarenza, controlloForfait, costoRottaStd, trattenutePerPersona, type BustaStd, type VoceCarenza, type VoceExtra, type VoceTrattenuta } from "@/domain/personale/controlliBuste";

export type Anomalia = { id: string; mese: string; gruppo: string; station: string; codice: string; nome: string; competenze: number | null; trattenute: number | null; netto: number | null; cessatoIl: string | null; importo: number | null; giorniA: number | null; giorniB: number | null; nota: string | null };

/**
 * Segnali da guardare caso per caso sui cedolini dell'anno:
 *  - festivita: festività non goduta pagata (SIC) a chi nel mese di lavoro non ha lavorato nemmeno un giorno;
 *  - netto: cedolini con competenze ma netto zero o negativo;
 *  - cessati: busta emessa oltre un mese dopo la data di cessazione;
 *  - trasferte: giorni di trasferta pagati più dei giorni lavorati nel calendario (SIC).
 */
export async function datiAnomalie(anno: number): Promise<Record<"festivita" | "netto" | "cessati" | "trasferte", Anomalia[]>> {
  const m = `${anno}-%`;
  const base = Prisma.sql`c.id, c."meseBusta" as mese, c.gruppo, c.station, c.codice, c.nome, c."totCompetenze" as competenze, c."totTrattenute" as trattenute, c.netto, c."dataCessazione" as "cessatoIl"`;
  const lavorati = Prisma.sql`(select count(*) from jsonb_array_elements(coalesce(c.calendario->'giorni', '[]'::jsonb)) g where coalesce((g->>'ore')::float8, 0) + coalesce((g->>'str')::float8, 0) > 0)::int`;
  const [festivita, netto, cessati, trasferte] = await Promise.all([
    db.$queryRaw<Anomalia[]>`select ${base}, (select sum((v->>'competenza')::float8) from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'festivit' and coalesce((v->>'competenza')::float8, 0) > 0) as importo,
        0 as "giorniA", null::int as "giorniB", (select string_agg((r->>'codice') || ' ' || (r->>'quantita'), ', ') from jsonb_array_elements(coalesce(c.calendario->'riepilogo', '[]'::jsonb)) r) as nota
      from "BustaCedolino" c where c."meseBusta" like ${m} and c.gruppo = 'SIC' and c.calendario is not null and ${lavorati} = 0
        and exists (select 1 from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'festivit' and coalesce((v->>'competenza')::float8, 0) > 0) order by c.station, c.nome, c."meseBusta"`.catch(() => []),
    db.$queryRaw<Anomalia[]>`select ${base}, null::float8 as importo, null::int as "giorniA", null::int as "giorniB", null::text as nota from "BustaCedolino" c
      where c."meseBusta" like ${m} and c.netto is not null and c.netto <= 0 and c."totCompetenze" > 0 order by c.gruppo, c.station, c.nome`.catch(() => []),
    db.$queryRaw<Anomalia[]>`select ${base}, null::float8 as importo, null::int as "giorniA", null::int as "giorniB", null::text as nota from "BustaCedolino" c
      where c."meseBusta" like ${m} and c."dataCessazione" is not null and c."totCompetenze" > 0 and c."meseBusta" > to_char((c."dataCessazione"::date + interval '1 month'), 'YYYY-MM') order by c.gruppo, c.station, c.nome`.catch(() => []),
    db.$queryRaw<Anomalia[]>`select * from (select ${base},
        (select coalesce(sum((v->>'competenza')::float8), 0) from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'trasfert') as importo,
        (select coalesce(sum((v->>'quantita')::float8), 0) from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'trasfert' and coalesce((v->>'competenza')::float8, 0) > 0 and coalesce((v->>'unitario')::float8, 0) > 0)::int as "giorniA",
        ${lavorati} as "giorniB", null::text as nota
      from "BustaCedolino" c where c."meseBusta" like ${m} and c.gruppo = 'SIC' and c.calendario is not null) x where x."giorniA" > x."giorniB" order by station, nome`.catch(() => []),
  ]);
  return { festivita, netto, cessati, trasferte };
}

/** Carenza di malattia dei SIC: eventi dell'anno dai calendari e carenza pagata piena o ridotta dalle voci. */
export async function datiCarenza(anno: number) {
  const [voci, eventi] = await Promise.all([
    db.$queryRaw<VoceCarenza[]>`select c.codice, max(c.nome) as nome, (array_agg(c.station order by c."meseBusta" desc))[1] as station, v->>'descrizione' as descrizione,
        coalesce(sum((v->>'quantita')::float8), 0) as giorni, coalesce(sum((v->>'competenza')::float8), 0) as importo
      from "BustaCedolino" c, jsonb_array_elements(c.voci) v where c."meseBusta" like ${`${anno}-%`} and c.gruppo = 'SIC' and v->>'descrizione' ~* 'carenza' and coalesce((v->>'competenza')::float8, 0) > 0 group by c.codice, 4`.catch(() => []),
    db.personaleAssenzaPersona.groupBy({ by: ["codice"], where: { gruppo: "SIC", station: { not: "GLS" }, mese: { gte: `${anno - 1}-12`, lte: `${anno}-11` } }, _sum: { eventiMalattia: true } }).catch(() => []),
  ]);
  return controlloCarenza(voci, eventi.map((e) => ({ codice: e.codice, eventi: e._sum.eventiMalattia ?? 0 })));
}

/** Straordinario a forfait: voci di straordinario, supplementare e maggiorazione di chi ha la voce di forfait in busta. */
export async function datiForfait(anno: number) {
  const voci = await db.$queryRaw<VoceExtra[]>`
    with f as (select distinct c.codice, c.gruppo from "BustaCedolino" c, jsonb_array_elements(c.voci) v
      where c."meseBusta" like ${`${anno}-%`} and v->>'descrizione' ~* 'forfait|forfett' and coalesce((v->>'competenza')::float8, 0) > 0)
    select c."meseBusta" as mese, c.station, c.gruppo, c.codice, max(c.nome) as nome, v->>'descrizione' as descrizione,
      coalesce(sum((v->>'quantita')::float8), 0) as quantita, coalesce(sum((v->>'competenza')::float8), 0) as importo
    from "BustaCedolino" c join f on f.codice = c.codice and f.gruppo = c.gruppo, jsonb_array_elements(c.voci) v
    where c."meseBusta" like ${`${anno}-%`} and v->>'sezione' = 'VOCI' and coalesce((v->>'competenza')::float8, 0) <> 0 and v->>'descrizione' ~* 'straord|suppl|magg|forf'
    group by 1, 2, 3, 4, 6`.catch(() => []);
  return controlloForfait(voci);
}

/** Costo per rotta degli STD: buste STD dell'anno con i giorni lavorati del calendario, e costo dell'agenzia dal consuntivo. */
export async function datiRottaStd(anno: number) {
  const [buste, cons] = await Promise.all([
    db.$queryRaw<BustaStd[]>`
      select c."meseBusta" as mese, c.station, c.codice, c.nome, coalesce(c."totCompetenze", 0) as competenze,
        (select count(*) from jsonb_array_elements(coalesce(c.calendario->'giorni', '[]'::jsonb)) g where coalesce((g->>'ore')::float8, 0) + coalesce((g->>'str')::float8, 0) > 4)::int as giorni
      from "BustaCedolino" c where c.gruppo = 'STD' and c."meseBusta" like ${`${anno}-%`} and c."totCompetenze" is not null`.catch(() => []),
    db.consuntivoRiga.groupBy({ by: ["mese", "ds", "categoria", "tipologia", "fornitore"], where: { anno, cdc: "5569", categoria: { not: "RICAVO" }, ds: { not: "" } }, _sum: { accantonato: true, effettivo: true } }).catch(() => []),
  ]);
  const costi = new Map<string, number>();
  for (const c of cons) if (gruppoDi(c.categoria, c.tipologia, c.fornitore) === "PERSONALE_STD") { const k = `${anno}-${String(c.mese).padStart(2, "0")}|${c.ds}`; costi.set(k, (costi.get(k) ?? 0) + Number(c._sum.accantonato ?? 0) + Number(c._sum.effettivo ?? 0)); }
  return costoRottaStd(buste, [...costi].map(([k, costo]) => ({ mese: k.split("|")[0], station: k.split("|")[1], costo })));
}

/** Trattenute dell'anno per persona (multe, danni, cessioni, sindacali, altre): dalle voci dei cedolini, SIC e STD. */
export async function datiTrattenute(anno: number) {
  const voci = await db.$queryRaw<VoceTrattenuta[]>`
    select c.gruppo, (array_agg(c.station order by c."meseBusta" desc))[1] as station, c.codice, max(c.nome) as nome, v->>'codice' as voce, v->>'descrizione' as descrizione,
      sum((v->>'trattenuta')::float8) as importo, count(distinct c."meseBusta")::int as mesi
    from "BustaCedolino" c, jsonb_array_elements(c.voci) v
    where c."meseBusta" like ${`${anno}-%`} and v->>'sezione' = 'VOCI' and v->>'esclusa' is null and coalesce((v->>'trattenuta')::float8, 0) <> 0 and coalesce((v->>'competenza')::float8, 0) = 0
    group by c.gruppo, c.codice, 5, 6`.catch(() => []);
  return trattenutePerPersona(voci);
}
