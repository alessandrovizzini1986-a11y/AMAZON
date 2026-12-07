import "server-only";
import { db } from "@/lib/db";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { controlloForfait, costoRottaStd, trattenutePerPersona, type BustaStd, type VoceExtra, type VoceTrattenuta } from "@/domain/personale/controlliBuste";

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
