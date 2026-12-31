import "server-only";
import { db } from "@/lib/db";
import { malattiaPagata, type GiornoLavoratoInBusta, type MalattiaPagata } from "@/domain/personale/malattiaPagata";

export type DatiMalattiaPagata = { casi: MalattiaPagata[]; /** buste confrontate giorno per giorno con il tracking */ confrontate: number; /** mesi di lavoro confrontati, in ordine */ mesi: string[] };

/**
 * Le buste dei dipendenti Amazon di un anno (mese della busta) contro i giorni del tracking salvati dalle presenze. L'incrocio
 * lo fa il database: arrivano solo i giorni che non tornano. Se in un'altra station lo stesso giorno la persona ha lavorato
 * non è un caso. null = non c'è ancora nessun mese con tutti e due.
 */
export async function datiMalattiaPagata(anno: number): Promise<DatiMalattiaPagata | null> {
  const m = `${anno}-%`;
  const [mesi, righe] = await Promise.all([
    db.$queryRaw<{ mese: string; n: number }[]>`
      select c."meseLavoro" as mese, count(distinct c.id)::int as n from "TrackingGiorni" t, jsonb_array_elements(t.persone) p, "BustaCedolino" c
      where c.gruppo = 'SIC' and c."meseBusta" like ${m} and c."meseLavoro" = t.mese and c.cf = p->>'cf' and c.cf <> '' group by 1 order by 1`,
    db.$queryRaw<GiornoLavoratoInBusta[]>`
      with t as materialized (select t.mese, p->>'cf' as cf, p->>'giorni' as giorni from "TrackingGiorni" t, jsonb_array_elements(t.persone) p)
      select c.id, c.codice, c.nome, c.station, c."meseLavoro", c."meseBusta" as mese, (g->>'g')::int as g,
        coalesce((g->>'ore')::float8, 0) + coalesce((g->>'str')::float8, 0) as ore,
        array(select x->>0 from jsonb_array_elements(coalesce(g->'giust', '[]'::jsonb)) x) as codici,
        (select max((v->>'unitario')::float8) from jsonb_array_elements(c.voci) v where v->>'descrizione' = 'Retribuzione' and (v->>'quantita')::float8 <= 26) as "euroGiorno"
      from t join "BustaCedolino" c on c.cf = t.cf and c."meseLavoro" = t.mese and c.gruppo = 'SIC' and c.cf <> '', jsonb_array_elements(c.calendario->'giorni') g
      where c."meseBusta" like ${m} and substr(t.giorni, (g->>'g')::int, 1) = 'M'
        and coalesce((g->>'ore')::float8, 0) + coalesce((g->>'str')::float8, 0) > 0
        and not exists (select 1 from t u where u.mese = t.mese and u.cf = t.cf and substr(u.giorni, (g->>'g')::int, 1) in ('L', 'm'))`,
  ]);
  if (!mesi.length) return null;
  const casi = malattiaPagata(righe);
  return { casi: casi.length ? malattiaPagata(righe, await consegneDi(casi)) : casi, confrontate: mesi.reduce((a, x) => a + x.n, 0), mesi: mesi.map((x) => x.mese) };
}

/** I giorni con consegne su Amazon di quelle persone; chi non è collegato al portale non c'è (non si sa). */
async function consegneDi(casi: MalattiaPagata[]): Promise<Map<string, Set<string>>> {
  const giorni = casi.flatMap((x) => x.giorni).sort();
  const chi = await db.transporterAmazon.findMany({ where: { persona: { in: casi.map((x) => `SIC:${x.codice}`) } }, select: { transporterId: true, persona: true } });
  const out = new Map<string, Set<string>>(), codice = new Map(chi.map((x) => [x.transporterId, x.persona!.slice(4)]));
  for (const c of codice.values()) out.set(c, new Set());
  if (!chi.length) return out;
  const v = await db.volumeDriverGiorno.findMany({ where: { transporterId: { in: [...codice.keys()] }, data: { gte: giorni[0], lte: giorni[giorni.length - 1] }, consegnati: { gt: 0 } }, select: { transporterId: true, data: true } });
  for (const x of v) out.get(codice.get(x.transporterId)!)!.add(x.data);
  return out;
}
