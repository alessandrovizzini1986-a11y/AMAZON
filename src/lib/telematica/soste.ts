import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getConfigNumber, getConfigStringArray } from "@/lib/config";
import { SOGLIE_SOSTE, casaPersa, codiciStation, confrontaSoste, giorniDaRifare, giorniGuardati, giornoTarga, sosteDaSalvare, sosteDeiGiorni, type GiroLog, type RigaPercorso, type SoglieSoste, type SostaSalvata } from "@/domain/telematicaSoste";
import { personeGlsNote } from "@/lib/gls/autisti";
import { caseEOfficine } from "./giornata";
import { mappaLuoghi } from "./mappa";
import { targaPulita } from "./posizioni";

/** Station dove si cercano le soste durante il giro (AppConfig telematica.soste.station): di base solo GLS. */
export const stationSoste = () => getConfigStringArray("telematica.soste.station").then(codiciStation).catch(() => ["GLS"]);
export async function soglieSoste(): Promise<SoglieSoste> {
  const [casaMinuti, casaMetri, lungaMinuti] = await Promise.all((["casaMinuti", "casaMetri", "lungaMinuti"] as const).map((k) => getConfigNumber(`telematica.soste.${k}`).catch(() => SOGLIE_SOSTE[k])));
  return { casaMinuti, casaMetri, lungaMinuti };
}

/**
 * Cerca le soste di alcuni giorni e le salva (SostaGiro), senza toccare stato e nota di quelle già viste. Chi guidava lo dice
 * il log di GLS, che arriva dopo la telematica: per questo il giro della notte rifà gli ultimi giorni. Per le station Amazon
 * l'autista non è noto, quindi lì si trovano solo le soste lunghe. Le vie si prendono da quelle già sulla mappa, senza cercarne.
 */
export async function registraSoste(giorni: string[]): Promise<number> {
  const [stations, soglie] = await Promise.all([stationSoste(), soglieSoste()]);
  const viste = new Set<string>(); // un furgone passato di station conta una volta sola, prima per GLS (lì c'è il log)
  let n = 0;
  for (const station of [...stations].sort((a, b) => Number(b === "GLS") - Number(a === "GLS"))) {
    const gls = station === "GLS";
    const [mezzi, luoghi, abitazioni, persone] = await Promise.all([
      db.vehicle.findMany({ where: { stato: { not: "DISMESSO" }, station: { code: station } }, select: { targa: true } }),
      db.telematicaLuogo.findMany({ where: { station }, select: { luogo: true, tipo: true, nota: true } }),
      gls ? db.casaLavoratore.findMany({ where: { station }, select: { chiave: true, luogo: true } }) : [],
      gls ? personeGlsNote() : [],
    ]);
    const { case_, officine } = await caseEOfficine(station, luoghi);
    const casaDi = new Map(abitazioni.map((c) => [c.chiave, c.luogo])), nomeDi = new Map(persone.map((p) => [p.chiave, p.nome]));
    const nostre = new Set(mezzi.map((m) => targaPulita(m.targa)));
    for (const mese of [...new Set(giorni.map((g) => g.slice(0, 7)))]) {
      const chiesti = new Set(giorni.filter((g) => g.startsWith(mese)));
      const log = gls ? await db.glsLogGiro.findMany({ where: { data: { startsWith: mese }, targa: { not: null } }, select: { data: true, targa: true, persona: true, autistaIgnoto: true, u1: true, e2: true } }) : [];
      const giri = new Map<string, GiroLog[]>();
      for (const { data, targa, ...g } of log) { const k = giornoTarga(data, targa!); giri.set(k, [...(giri.get(k) ?? []), g]); }
      const percorsi = await db.telematicaGiorno.findMany({ where: { giorno: { startsWith: mese }, targa: { in: [...new Set([...nostre, ...log.map((l) => l.targa!)])] }, km: { gte: 1 }, tappe: { not: Prisma.DbNull } }, select: { giorno: true, targa: true, km: true, tappe: true } });
      // un furgone che oggi non è più della station conta nei giorni in cui era nel log
      const righe = (percorsi as unknown as RigaPercorso[]).filter((r) => { const k = giornoTarga(r.giorno, r.targa); return (nostre.has(r.targa) || giri.has(k)) && !viste.has(k); });
      const { soste, parcheggi, lette } = sosteDeiGiorni({ righe, giorni: chiesti, luoghi, officine, case_ });
      for (const k of lette) viste.add(k);
      const mappa = casaDi.size && soglie.casaMetri > 0 ? await mappaLuoghi([...casaDi.values(), ...soste.flatMap((s) => (s.luogo && s.minuti >= soglie.casaMinuti ? [s.luogo] : []))]) : {};
      const trovate = sosteDaSalvare({ soste, parcheggi, giri, casaDi, nomeDi, mappa, soglie });
      const [salvate, primaGiorni] = await Promise.all([
        db.sostaGiro.findMany({ where: { giorno: { in: [...chiesti] } } }) as Promise<SostaSalvata[]>,
        db.sostaGiroGiorno.findMany({ where: { station, giorno: { in: [...chiesti] } }, select: { giorno: true, conCasa: true } }),
      ]);
      const { nuove, cambiate, togli } = confrontaSoste(trovate, salvate, lette, casaPersa(giri, casaDi));
      if (togli.length) await db.sostaGiro.deleteMany({ where: { id: { in: togli }, stato: "DA_VERIFICARE" } });
      for (const c of cambiate) await db.sostaGiro.update({ where: { id: c.id }, data: { ...c.dati, station } });
      if (nuove.length) await db.sostaGiro.createMany({ data: nuove.map((s) => ({ ...s, station })), skipDuplicates: true });
      for (const g of giorniGuardati(lette, giri, casaDi, new Map(primaGiorni.map((g) => [g.giorno, g.conCasa])))) { const dati = { viste: g.viste, conCasa: g.conCasa, calcolatoIl: new Date() }; await db.sostaGiroGiorno.upsert({ where: { giorno_station: { giorno: g.giorno, station } }, create: { giorno: g.giorno, station, ...dati }, update: dati }); }
      n += trovate.length;
    }
  }
  return n;
}

/**
 * I giorni di GLS più vecchi di una settimana rimasti indietro, se hanno ancora i percorsi (120 giorni): il log è arrivato tardi,
 * o è stato corretto e adesso di qualche uscita si sa chi guidava. (1) Le uscite che si possono guardare sono più di quelle
 * guardate; (2) una sosta ancora da verificare ha un autista diverso da quello che dice il log; se adesso il
 * nome non si riconosce più (un somministrato uscito dal file dell'agenzia) resta quello di prima. Rifatto il giorno, le due condizioni cadono:
 * quindi non si rifà ogni notte. Lo conta il database: qui arrivano solo i giorni.
 */
async function giorniArretrati(oggi: string): Promise<string[]> {
  if (!(await stationSoste()).includes("GLS")) return [];
  const righe = await db.$queryRaw<{ giorno: string }[]>`
    select l.data as giorno from "GlsLogGiro" l
      where l.data < ${oggi} and exists (select 1 from "CasaLavoratore" c where c.station = 'GLS' and c.chiave = l.persona)
        and exists (select 1 from "TelematicaGiorno" t where t.targa = l.targa and t.giorno = l.data and t.km >= 1 and t.tappe is not null)
      group by l.data having count(*) > coalesce((select g."conCasa" from "SostaGiroGiorno" g where g.giorno = l.data and g.station = 'GLS'), 0)
    union
    select s.giorno from "SostaGiro" s join "GlsLogGiro" l on l.data = s.giorno and l.targa = s.targa
      where s.station = 'GLS' and s.stato = 'DA_VERIFICARE' and s.giorno < ${oggi}
        and exists (select 1 from "TelematicaGiorno" t where t.targa = s.targa and t.giorno = s.giorno and t.km >= 1 and t.tappe is not null)
      group by s.id, s.giorno, s.persona
      having case when s.persona is null then count(distinct l.persona) = 1 and count(l.persona) = count(*) else count(l.persona) = count(*) and not bool_or(l.persona = s.persona) end`;
  return righe.map((r) => r.giorno);
}

/** Ogni notte e a ogni log di GLS caricato: gli ultimi 7 giorni scaricati (chi guidava si sa anche giorni dopo) e gli arretrati. */
export async function registraSosteRecenti(oggi: string): Promise<number> {
  const [recenti, arretrati] = await Promise.all([
    db.telematicaScarico.findMany({ where: { giorno: { lt: oggi } }, orderBy: { giorno: "desc" }, take: 7, select: { giorno: true } }),
    giorniArretrati(oggi).catch(() => []),
  ]);
  const giorni = giorniDaRifare(recenti.map((g) => g.giorno), arretrati);
  return giorni.length ? registraSoste(giorni) : 0;
}

export type GiornoSoste = {
  giorno: string;
  /** righe del log: un palmare e un giro */ uscite: number;
  /** di queste, quante con il percorso del GPS */ viste: number;
  /** con chi guidava riconosciuto */ note: number;
  /** con un nome che il sito non riconosce */ ignoti: number;
  /** viste dal GPS, con chi guidava riconosciuto e la sua casa conosciuta, adesso */ daGuardare: number;
  /** le stesse, quando le soste di quel giorno sono state cercate: 0 = non ancora cercate */ conCasa: number;
};

/** Tutto quello che serve alla pagina «Soste del giro» per un mese. Le soste non si ricalcolano qui. */
export async function datiSoste(mese: string) {
  const [soste, log, guardati, scarichi, ignoti, conCasa, primo, stations, soglie] = await Promise.all([
    db.sostaGiro.findMany({ where: { giorno: { startsWith: mese } }, orderBy: [{ giorno: "desc" }, { dalle: "asc" }] }),
    db.$queryRaw<Omit<GiornoSoste, "conCasa">[]>`
      select data as giorno, count(*)::int as uscite, count(*) filter (where vista)::int as viste, count(*) filter (where persona is not null)::int as note,
        count(*) filter (where vista and casa)::int as "daGuardare", count(*) filter (where "autistaIgnoto")::int as ignoti
      from (select l.data, l.persona, l."autistaIgnoto", exists (select 1 from "TelematicaGiorno" t where t.targa = l.targa and t.giorno = l.data and t.fonte = 'TARGA' and t.km >= 1) as vista,
          exists (select 1 from "CasaLavoratore" c where c.station = 'GLS' and c.chiave = l.persona) as casa
        from "GlsLogGiro" l where l.data like ${`${mese}-%`}) x group by data order by data`,
    db.sostaGiroGiorno.findMany({ where: { giorno: { startsWith: mese } }, select: { giorno: true, station: true, conCasa: true } }),
    db.telematicaScarico.findMany({ where: { giorno: { startsWith: mese } }, select: { giorno: true } }),
    db.glsLogGiro.findMany({ where: { data: { startsWith: mese }, autistaIgnoto: true }, select: { data: true, targa: true, pda: true }, orderBy: [{ data: "asc" }, { pda: "asc" }] }),
    db.casaLavoratore.findMany({ where: { station: "GLS" }, select: { chiave: true } }),
    db.sostaGiro.aggregate({ _min: { giorno: true } }),
    stationSoste(), soglieSoste(),
  ]);
  const cercati = new Map(guardati.filter((g) => g.station === "GLS").map((g) => [g.giorno, g.conCasa]));
  const giorni: GiornoSoste[] = log.map((g) => ({ ...g, conCasa: cercati.get(g.giorno) ?? 0 }));
  return { soste, giorni, cercate: guardati.length > 0, scaricati: scarichi.map((s) => s.giorno), ignoti, conCasa: conCasa.map((c) => c.chiave), primoMese: primo._min.giorno?.slice(0, 7) ?? null, stations, soglie };
}
