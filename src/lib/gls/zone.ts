import "server-only";
import { db } from "@/lib/db";
import { getConfigNumber } from "@/lib/config";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { versioneDati } from "@/lib/versioneDati";
import { giornataTipo, mediana, type GiornataTipo } from "@/domain/gls/giornataTipo";
import { giornoPiu, lunediGrafico, motiviDi, perSettimana, volumi, type RottaAutista, type Volumi } from "@/domain/gls/autistiKpi";
import type { Conteggi } from "@/domain/gls/motivi";
import { chiaveWeek, type GruppoMezzo } from "@/domain/gls/controllo";
import { nomeDaRitiri } from "@/domain/gls/localita";
import { SOGLIE, chiNelleZone, codiciZona, ruoliPersone, type PersonaZone, type Soglie, type UscitaZona, type ZonaChi } from "@/domain/gls/zone";
import { DAL_LOG_ZONE, zonaPersona, type ZonaPersona } from "@/domain/gls/zonaPersona";
import { giornateDi, nomiAutisti, penaliConPalmare, rotteAutisti } from "./autistiKpi";

/**
 * Letture di «Zone di GLS» (regole in src/domain/gls/zone.ts). Zona, persona, targa e orari dal log giornaliero; pacchi e ritiri dal
 * mandato, con le stesse rotte del cruscotto GLS; il nome della zona dalle località dei ritiri. Nessun conto nuovo sulla resa.
 */
type Uscita = UscitaZona & { targa: string | null; u1: number | null; e2: number | null };
export type RottaZona = RottaAutista & { zona: string };
type Base = { dal: string; al: string; uscite: Uscita[]; rotte: RottaZona[]; nomi: Record<string, string>; localita: Record<string, Conteggi>; tipi: Record<string, string>; /** penali delle ultime 26 settimane, per zona; null = non si leggono adesso */ penali: Record<string, { quante: number; euro: number }> | null };

/** Le uscite del log, una per palmare e giorno. Un palmare con due autisti, o con un nome non riconosciuto, resta senza autista. */
export async function usciteLog(dal: string, al: string): Promise<Uscita[]> {
  const r = await db.$queryRaw<{ data: string; pda: number; chi: string | null; zone: (string | null)[]; targa: string | null; u1: number | null; e2: number | null }[]>`
    select data, pda, case when count(distinct persona) = 1 and not bool_or("autistaIgnoto") then min(persona) end as chi, array_agg(zona order by giro, n) as zone,
      (array_agg(targa order by giro, n) filter (where targa is not null))[1] as targa, min(u1) as u1, max(e2) as e2
    from "GlsLogGiro" where data >= ${dal} and data <= ${al} group by data, pda order by data, pda`;
  return r.map(({ zone, ...x }) => ({ ...x, zone: [...new Set(zone.flatMap(codiciZona))] }));
}
/** Orari di mezzo da lunedì a venerdì, come nella giornata tipo. */
const feriale = (d: string) => { const g = new Date(`${d}T12:00:00Z`).getUTCDay(); return g > 0 && g < 6; };
const diMezzo = (xs: readonly Uscita[], f: (u: Uscita) => number | null) => mediana(xs.flatMap((u) => { const v = feriale(u.data) ? f(u) : null; return v === null ? [] : [v]; }));
/** I pacchi si danno a una zona solo se quel giorno il palmare ne aveva una sola: con due non si sa come dividerli. */
export const conZona = (rotte: readonly RottaAutista[], uscite: readonly UscitaZona[]): RottaZona[] => { const z = new Map(uscite.filter((u) => u.zone.length === 1).map((u) => [`${u.data}|${u.pda}`, u.zone[0]])); return rotte.flatMap((r) => { const zona = z.get(`${r.data}|${r.pda}`); return zona ? [{ ...r, zona }] : []; }); };

async function calcola(dal: string, al: string): Promise<Base> {
  const da26 = lunediGrafico(al);
  const [uscite, rotte, nomi, loc, pen, log26] = await Promise.all([
    usciteLog(dal, al), rotteAutisti(dal, al), nomiAutisti(),
    db.$queryRaw<{ zona: string; nome: string; n: number }[]>`select r.zona, x.key as nome, sum(x.value::int)::int as n from "GlsRitiriZona" r, jsonb_each_text(r.localita) x where r.data >= ${giornoPiu(al, -90)} and r.data <= ${al} and jsonb_typeof(r.localita) = 'object' group by 1, 2`,
    penaliConPalmare(da26).catch((e) => { console.error("[zone GLS] penali", e); return null; }), usciteLog(da26, al),
  ]);
  const localita: Record<string, Conteggi> = {};
  for (const x of loc) (localita[x.zona] ??= {})[x.nome] = x.n;
  const di = new Map(log26.filter((u) => u.zone.length === 1).map((u) => [`${u.data}|${u.pda}`, u.zone[0]])), penali: Record<string, { quante: number; euro: number }> = {};
  for (const p of pen?.sue ?? []) { const z = di.get(`${p.giorno}|${p.pda}`); if (z) { const y = (penali[z] ??= { quante: 0, euro: 0 }); y.quante++; y.euro += p.euro; } }
  const targhe = [...new Set(uscite.flatMap((u) => (u.targa ? [u.targa] : [])))], chi = new Set(uscite.map((u) => u.chi));
  const tipi = Object.fromEntries((await db.vehicle.findMany({ where: { targa: { in: targhe }, tipoMezzo: { not: null } }, select: { targa: true, tipoMezzo: true } })).map((v) => [v.targa, v.tipoMezzo!]));
  return { dal, al, uscite, rotte: conZona(rotte, uscite), nomi: Object.fromEntries([...nomi].filter(([k]) => chi.has(k))), localita, tipi, penali: pen && penali };
}

const soglia = async (k: "titolare" | "sostituto" | "jolly") => { const x = await getConfigNumber(`gls.zone.${k}`).catch(() => NaN); return x > 0 && x <= 100 ? x : SOGLIE[k]; };
const soglie = async (): Promise<Soglie> => { const [titolare, sostituto, jolly] = await Promise.all([soglia("titolare"), soglia("sostituto"), soglia("jolly")]); return { titolare, sostituto, jolly }; };

export type Scelta = { da: string; il: string };
export type RigaZona = ZonaChi & { nome: string | null; nomeCalcolato: string | null; scelta: (Scelta & { nome: string | null; titolare: string | null }) | null; volumi: Volumi; /** il mezzo che ci va più spesso */ gruppo: GruppoMezzo | null; parte: number | null; rientra: number | null; penali: { quante: number; euro: number } | null };
export type DatiZone = { dal: string; al: string; settimane: number; soglie: Soglie; zone: RigaZona[]; persone: (PersonaZone & { scelta: Scelta | null })[]; nomi: Record<string, string>; /** uscite del log senza una zona: giri di volume, ritiri, affiancamenti */ senzaZona: number; uscite: number; conPenali: boolean; base: Base };

/** Null = non c'è ancora nessun log. Quello che è scritto a mano si legge sempre fresco, il resto è in cache finché i dati non cambiano. */
export async function datiZone(settimane: number): Promise<DatiZone | null> {
  const [v, ultimo, s, scelte, ruoli] = await Promise.all([versioneDati(), db.glsLogGiro.aggregate({ _max: { data: true } }), soglie(), db.glsZonaScelta.findMany(), db.glsRuoloScelto.findMany()]), al = ultimo._max.data;
  if (!al) return null;
  const dal = giornoPiu(al, 1 - settimane * 7), base = await tieniSeCompleto([`zone-gls-${settimane}`, "1", al, v], () => calcola(dal, al), (x) => x.penali !== null, ["gls"]);
  const scritte = new Map(scelte.map((x) => [x.codice, x])), chi = chiNelleZone(base.uscite, s, new Map(scelte.flatMap((x) => (x.titolare ? [[x.codice, x.titolare] as const] : []))));
  // un titolare deciso a mano può non essere uscito nel periodo: il nome serve lo stesso
  const nomi = { ...base.nomi }, mancano = chi.flatMap((z) => (z.titolare && !nomi[z.titolare.chi] ? [z.titolare.chi] : []));
  if (mancano.length) { const tutti = await nomiAutisti(); for (const k of mancano) nomi[k] = tutti.get(k) ?? "Nome non trovato"; }
  const zone = chi.map((z): RigaZona => {
    const x = scritte.get(z.codice) ?? null, r = base.rotte.filter((y) => y.zona === z.codice), u = base.uscite.filter((y) => y.zone.includes(z.codice)), nomeCalcolato = nomeDaRitiri(base.localita[z.codice] ?? {}), g = new Map<GruppoMezzo, number>();
    for (const y of r) if (y.gruppo !== "NON ABBINATO") g.set(y.gruppo, (g.get(y.gruppo) ?? 0) + 1);
    return { ...z, nome: x?.nome ?? nomeCalcolato, nomeCalcolato, scelta: x && { nome: x.nome, titolare: x.titolare, da: x.da, il: x.il.toISOString() }, volumi: volumi(r), gruppo: [...g].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, parte: diMezzo(u, (y) => y.u1), rientra: diMezzo(u, (y) => y.e2), penali: base.penali && (base.penali[z.codice] ?? { quante: 0, euro: 0 }) };
  });
  const mano = new Map(ruoli.map((x) => [x.persona, x]));
  return { dal, al, settimane, soglie: s, zone, persone: ruoliPersone(base.uscite, chi, s, new Map(ruoli.map((x) => [x.persona, x.jolly]))).map((p) => { const m = mano.get(p.chi); return { ...p, scelta: m ? { da: m.da, il: m.il.toISOString() } : null }; }), nomi, senzaZona: base.uscite.filter((u) => !u.zone.length).length, uscite: base.uscite.length, conPenali: base.penali !== null, base };
}

export type SchedaZona = { d: DatiZone; zona: RigaZona; chi: { chi: string; giorni: number; quota: number; ultima: string; volumi: Volumi }[]; mezzi: { targa: string; tipo: string | null; giorni: number }[]; settimane: ({ settimana: string; dal: string; al: string } & Volumi)[]; tutte: Map<string, Volumi>; motivi: Conteggi; rotteConStampa: number; tipo: GiornataTipo | null; /** gli orari di mezzo di tutte le zone insieme */ tutteOrari: { parte: number | null; rientra: number | null } };
export async function datiZona(codice: string, settimane: number): Promise<SchedaZona | null> {
  const d = await datiZone(settimane), zona = d?.zone.find((z) => z.codice === codice);
  if (!d || !zona) return null;
  const rotte = d.base.rotte.filter((r) => r.zona === codice), mezzi = new Map<string, Set<string>>(), sett = (xs: readonly RottaAutista[]) => perSettimana(xs, chiaveWeek).map(({ settimana, xs: y }) => ({ settimana, dal: y[0].data, al: y[y.length - 1].data, ...volumi(y) }));
  for (const u of d.base.uscite) if (u.targa && u.zone.includes(codice)) mezzi.set(u.targa, (mezzi.get(u.targa) ?? new Set()).add(u.data));
  const mie = await giornateDi(rotte), zonate = d.base.uscite.filter((u) => u.zone.length);
  return {
    d, zona, chi: zona.presenze.map((p) => ({ ...p, volumi: volumi(rotte.filter((r) => r.chi === p.chi)) })), mezzi: [...mezzi].map(([targa, g]) => ({ targa, tipo: d.base.tipi[targa] ?? null, giorni: g.size })).sort((a, b) => b.giorni - a.giorni || a.targa.localeCompare(b.targa)),
    settimane: sett(rotte), tutte: new Map(sett(d.base.rotte).map((s) => [s.settimana, s])), motivi: motiviDi(rotte), rotteConStampa: rotte.filter((r) => r.motivi).length, tipo: giornataTipo(mie).find((x) => x.gruppo === "TOTALE") ?? null, tutteOrari: { parte: diMezzo(zonate, (u) => u.u1), rientra: diMezzo(zonate, (u) => u.e2) },
  };
}

export type DatiZonaPersona = ZonaPersona & { dal: string; al: string; nomi: Record<string, string> };
/** «Zona o persona» sulle ultime 26 settimane, mai prima che il log avesse le zone. Null = nessun log. Stessi pacchi e stessi autisti del resto della pagina. */
export async function datiZonaPersona(): Promise<DatiZonaPersona | null> {
  const [v, ultimo] = await Promise.all([versioneDati(), db.glsLogGiro.aggregate({ _max: { data: true } })]), al = ultimo._max.data;
  if (!al || al < DAL_LOG_ZONE) return null;
  const da26 = lunediGrafico(al), dal = da26 > DAL_LOG_ZONE ? da26 : DAL_LOG_ZONE;
  return tieniSeCompleto(["zona-persona-gls", "1", al, v], async () => {
    const [uscite, rotte, nomi] = await Promise.all([usciteLog(dal, al), rotteAutisti(dal, al), nomiAutisti()]);
    const r = zonaPersona(conZona(rotte, uscite).flatMap((x) => (x.chi ? [{ data: x.data, zona: x.zona, chi: x.chi, gruppo: x.gruppo, affidate: x.affidate, non: x.affidate - x.consegnate }] : [])));
    return { ...r, dal, al, nomi: Object.fromEntries(r.persone.map((p) => [p.chiave, nomi.get(p.chiave) ?? "Nome non trovato"])) };
  }, () => true, ["gls"]);
}
