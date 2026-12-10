import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { unstable_cache } from "next/cache";
import { gruppoDi } from "@/domain/consuntivo/completo";
import { controlloCarenza, eventiDaCalendari } from "@/domain/personale/carenza";
import type { GiornoLul } from "@/domain/personale/eventiMalattia";
import { ASSENZE_NON_RETRIBUITE, controlloAssenze, famigliaDaCodice, famigliaDaVoce, type MovimentoAssenza, controlloForfait, costoRottaStd, trattenutePerPersona, type BustaStd, type VoceCarenza, type VoceExtra, type VoceTrattenuta } from "@/domain/personale/controlliBuste";

export type Anomalia = { id: string; mese: string; gruppo: string; station: string; codice: string; nome: string; competenze: number | null; trattenute: number | null; netto: number | null; cessatoIl: string | null; importo: number | null; giorniA: number | null; giorniB: number | null; nota: string | null };

/**
 * Segnali da guardare caso per caso sui cedolini dell'anno:
 *  - netto: cedolini con competenze ma netto zero o negativo;
 *  - cessati: busta emessa oltre un mese dopo la data di cessazione;
 *  - trasferte: giorni di trasferta pagati più dei giorni lavorati nel calendario (SIC).
 */
async function datiAnomalieCalcolo(anno: number): Promise<Record<"netto" | "cessati" | "trasferte", Anomalia[]>> {
  const m = `${anno}-%`;
  const base = Prisma.sql`c.id, c."meseBusta" as mese, c.gruppo, c.station, c.codice, c.nome, c."totCompetenze" as competenze, c."totTrattenute" as trattenute, c.netto, c."dataCessazione" as "cessatoIl"`;
  const lavorati = Prisma.sql`(select count(*) from jsonb_array_elements(coalesce(c.calendario->'giorni', '[]'::jsonb)) g where coalesce((g->>'ore')::float8, 0) + coalesce((g->>'str')::float8, 0) > 0)::int`;
  const [netto, cessati, trasferte] = await Promise.all([
    db.$queryRaw<Anomalia[]>`select ${base}, null::float8 as importo, null::int as "giorniA", null::int as "giorniB", null::text as nota from "BustaCedolino" c
      where c."meseBusta" like ${m} and c.netto is not null and c.netto <= 0 and c."totCompetenze" > 0 order by c.gruppo, c.station, c.nome`,
    db.$queryRaw<Anomalia[]>`select ${base}, null::float8 as importo, null::int as "giorniA", null::int as "giorniB", null::text as nota from "BustaCedolino" c
      where c."meseBusta" like ${m} and c."dataCessazione" is not null and c."totCompetenze" > 0 and c."meseBusta" > to_char((c."dataCessazione"::date + interval '1 month'), 'YYYY-MM') order by c.gruppo, c.station, c.nome`,
    db.$queryRaw<Anomalia[]>`select * from (select ${base},
        (select coalesce(sum((v->>'competenza')::float8), 0) from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'trasfert') as importo,
        (select coalesce(sum((v->>'quantita')::float8), 0) from jsonb_array_elements(c.voci) v where v->>'descrizione' ~* 'trasfert' and coalesce((v->>'competenza')::float8, 0) > 0 and coalesce((v->>'unitario')::float8, 0) > 0)::int as "giorniA",
        ${lavorati} as "giorniB", null::text as nota
      from "BustaCedolino" c where c."meseBusta" like ${m} and c.gruppo = 'SIC' and c.calendario is not null) x where x."giorniA" > x."giorniB" order by station, nome`,
  ]);
  return { netto, cessati, trasferte };
}

/**
 * Assenze senza paga dei SIC (sospensioni, permessi non retribuiti, ingiustificate, aspettativa, sciopero):
 * ore dal calendario del LUL e trattenute dalle voci, per persona e mese; il confronto sull'anno è in `controlloAssenze`.
 */
async function datiAssenzeCalcolo(anno: number) {
  const m = `${anno}-%`, codici = Object.values(ASSENZE_NON_RETRIBUITE).flatMap((f) => [...f.codici]);
  const [cal, voci, paghe] = await Promise.all([
    db.$queryRaw<{ codice: string; nome: string; station: string; mese: string; cod: string; giorno: string; ore: number }[]>`select c.codice, c.nome, c.station, c."meseBusta" as mese, j->>0 as cod, d->>'g' as giorno, (j->>1)::float8 as ore
      from "BustaCedolino" c, jsonb_array_elements(coalesce(c.calendario->'giorni', '[]'::jsonb)) d, jsonb_array_elements(coalesce(d->'giust', '[]'::jsonb)) j
      where c."meseBusta" like ${m} and c.gruppo = 'SIC' and j->>0 in (${Prisma.join(codici)})`,
    db.$queryRaw<{ codice: string; nome: string; station: string; mese: string; descrizione: string; trattenuta: number }[]>`select c.codice, c.nome, c.station, c."meseBusta" as mese, v->>'descrizione' as descrizione, coalesce((v->>'trattenuta')::float8, 0) - coalesce((v->>'competenza')::float8, 0) as trattenuta
      from "BustaCedolino" c, jsonb_array_elements(c.voci) v where c."meseBusta" like ${m} and c.gruppo = 'SIC' and v->>'descrizione' ~* 'sospens|permess.*non retr|ingiustif|aspettativa|sciopero'`,
    db.$queryRaw<{ codice: string; paga: number }[]>`select c.codice, max((v->>'competenza')::float8) as paga from "BustaCedolino" c, jsonb_array_elements(c.voci) v
      where c."meseBusta" like ${m} and c.gruppo = 'SIC' and v->>'descrizione' ~* '^retribuzione$' group by 1`,
  ]);
  // due codici della stessa famiglia nello stesso giorno (AI e AIG) valgono una volta sola
  const giorno = new Map<string, MovimentoAssenza>();
  for (const x of cal) {
    const f = famigliaDaCodice(x.cod); if (!f) continue;
    const k = `${x.codice}|${f}|${x.mese}|${x.giorno}`, y = giorno.get(k);
    if (y) y.ore = Math.max(y.ore, x.ore); else giorno.set(k, { codice: x.codice, nome: x.nome, station: x.station, famiglia: f, mese: x.mese, ore: x.ore, giorni: 1, trattenuta: 0 });
  }
  const mov: MovimentoAssenza[] = [...giorno.values()];
  for (const v of voci) { const f = famigliaDaVoce(v.descrizione); if (f) mov.push({ codice: v.codice, nome: v.nome, station: v.station, famiglia: f, mese: v.mese, ore: 0, giorni: 0, trattenuta: v.trattenuta }); }
  return controlloAssenze(mov, new Map(paghe.map((x) => [x.codice, x.paga])));
}

/**
 * Carenza di malattia dei SIC secondo il contratto (vedi src/domain/personale/carenza.ts): eventi dell'anno dai
 * calendari dei LUL e carenza pagata, piena o ridotta, dalle voci delle buste che hanno il calendario di quell'anno.
 */
async function datiCarenzaCalcolo(anno: number) {
  const m = `${anno}-%`;
  const [voci, cal] = await Promise.all([
    db.$queryRaw<VoceCarenza[]>`select c.codice, max(c.nome) as nome, (array_agg(c.station order by c."meseBusta" desc))[1] as station, v->>'descrizione' as descrizione,
        coalesce(sum((v->>'quantita')::float8), 0) as giorni, coalesce(sum((v->>'competenza')::float8), 0) as importo
      from "BustaCedolino" c, jsonb_array_elements(c.voci) v where c.calendario->>'mese' like ${m} and c.gruppo = 'SIC' and v->>'descrizione' ~* 'carenza' and coalesce((v->>'competenza')::float8, 0) > 0 group by c.codice, 4`,
    db.$queryRaw<{ codice: string; nome: string; station: string; mese: string; giorni: GiornoLul[] }[]>`select c.codice, c.nome, c.station, c.calendario->>'mese' as mese, c.calendario->'giorni' as giorni
      from "BustaCedolino" c where c.gruppo = 'SIC' and c.calendario->>'mese' like ${m} and c.calendario->'giorni' @? '$[*].giust[*][0] ? (@ starts with "MA")' order by c."meseBusta"`,
  ]);
  const persone = new Map<string, { codice: string; nome: string; station: string; mesi: { mese: string; giorni: GiornoLul[] }[] }>();
  for (const x of cal) { const p = persone.get(x.codice) ?? { codice: x.codice, nome: x.nome, station: x.station, mesi: [] }; p.nome = x.nome; p.station = x.station; p.mesi.push({ mese: x.mese, giorni: x.giorni }); persone.set(x.codice, p); }
  return controlloCarenza([...persone.values()].map((p) => ({ codice: p.codice, nome: p.nome, station: p.station, eventi: eventiDaCalendari(p.mesi) })), voci, anno);
}

/** Straordinario a forfait: voci di straordinario, supplementare e maggiorazione di chi ha la voce di forfait in busta. */
async function datiForfaitCalcolo(anno: number) {
  const voci = await db.$queryRaw<VoceExtra[]>`
    with f as (select distinct c.codice, c.gruppo from "BustaCedolino" c, jsonb_array_elements(c.voci) v
      where c."meseBusta" like ${`${anno}-%`} and v->>'descrizione' ~* 'forfait|forfett' and coalesce((v->>'competenza')::float8, 0) > 0)
    select c."meseBusta" as mese, c.station, c.gruppo, c.codice, max(c.nome) as nome, v->>'descrizione' as descrizione,
      coalesce(sum((v->>'quantita')::float8), 0) as quantita, coalesce(sum((v->>'competenza')::float8), 0) as importo
    from "BustaCedolino" c join f on f.codice = c.codice and f.gruppo = c.gruppo, jsonb_array_elements(c.voci) v
    where c."meseBusta" like ${`${anno}-%`} and v->>'sezione' = 'VOCI' and coalesce((v->>'competenza')::float8, 0) <> 0 and v->>'descrizione' ~* 'straord|suppl|magg|forf'
    group by 1, 2, 3, 4, 6`;
  return controlloForfait(voci);
}

/** Costo per rotta degli STD: buste STD dell'anno con i giorni lavorati del calendario, e costo dell'agenzia dal consuntivo. */
async function datiRottaStdCalcolo(anno: number) {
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
async function datiTrattenuteCalcolo(anno: number) {
  const voci = await db.$queryRaw<VoceTrattenuta[]>`
    select c.gruppo, (array_agg(c.station order by c."meseBusta" desc))[1] as station, c.codice, max(c.nome) as nome, v->>'codice' as voce, v->>'descrizione' as descrizione,
      sum((v->>'trattenuta')::float8) as importo, count(distinct c."meseBusta")::int as mesi
    from "BustaCedolino" c, jsonb_array_elements(c.voci) v
    where c."meseBusta" like ${`${anno}-%`} and v->>'sezione' = 'VOCI' and v->>'esclusa' is null and coalesce((v->>'trattenuta')::float8, 0) <> 0 and coalesce((v->>'competenza')::float8, 0) = 0
    group by c.gruppo, c.codice, 5, 6`.catch(() => []);
  return trattenutePerPersona(voci);
}

/**
 * Versione dell'archivio buste (e delle fatture dell'agenzia): cambia solo quando si caricano cedolini o ADIT.
 * I controlli qui sopra scorrono le voci di tutte le buste dell'anno (secondi sul database pubblicato): si tengono in
 * cache finché la versione non cambia, così non si rifanno a ogni apertura (docs/ux-guida/PROMPT_velocita.md).
 */
async function versioneArchivio(): Promise<string> {
  const [b, a] = await Promise.all([
    db.bustaCedolino.aggregate({ _count: { _all: true }, _max: { caricatoIl: true } }),
    db.aditRiga.aggregate({ _count: { _all: true } }),
  ]);
  return `${b._count._all}|${b._max.caricatoIl?.toISOString() ?? ""}|${a._count._all}`;
}
const tenuto = <T,>(nome: string, f: (anno: number) => Promise<T>) => async (anno: number): Promise<T> => {
  const v = await versioneArchivio();
  return unstable_cache(() => f(anno), ["controlli-buste", nome, String(anno), v], { revalidate: 7 * 86400, tags: ["buste"] })();
};
export const datiAnomalie = tenuto("anomalie", datiAnomalieCalcolo);
export const datiAssenze = tenuto("assenze", datiAssenzeCalcolo);
export const datiCarenza = tenuto("carenza", datiCarenzaCalcolo);
export const datiForfait = tenuto("forfait", datiForfaitCalcolo);
export const datiRottaStd = tenuto("rotta-std", datiRottaStdCalcolo);
export const datiTrattenute = tenuto("trattenute", datiTrattenuteCalcolo);
