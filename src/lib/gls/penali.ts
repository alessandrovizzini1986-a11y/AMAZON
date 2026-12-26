import "server-only";
import { gunzipSync } from "node:zlib";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { SOCIETA_NOSTRA, SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { finestra, nonTornano, numeriDaNota, pezzi, stimaPenali, tracciaDi, type NonTorna, type Pezzo, type RigaStampa, type StimaPenali, type Traccia } from "@/domain/gls/penali";
import { righeCercate } from "@/domain/gls/penaliStampe";

/** Le penali di GLS: quelle del mandato con il giorno vero, e quanto costano in media (regole in `src/domain/gls/penali.ts`). */

const sanzioni = async () => (await db.mandatoSanzione.findMany({ where: { societaCod: SOCIETA_NOSTRA }, select: { data: true, causale: true, quantita: true, totale: true, note: true }, orderBy: [{ data: "asc" }, { rigaFile: "asc" }] })).map((s) => ({ ...s, totale: Number(s.totale) }));

export type DatiPenali = {
  pezzi: Pezzo[]; stima: StimaPenali | null; guardare: NonTorna[]; /** le righe del mandato: una può valere due penali */ righe: number;
  /** su quanti numeri scritti nel mandato si è trovato il giorno */ trovati: number; cercati: number; /** l'ultimo mandato con le penali (AAAA-MM) */ ultimo: string | null;
};
export async function datiPenaliGls(): Promise<DatiPenali> {
  const [san, tr, giorni] = await Promise.all([
    sanzioni(), db.glsPenaleTrovata.findMany(),
    db.$queryRaw<{ data: string }[]>`select distinct data from "MandatoRiga" where gg > 0 and pda <> 0 and societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) order by data`,
  ]);
  const p = pezzi(san, new Map(tr.map((t) => [t.chiave, t.giorno ? (t as unknown as Traccia) : null]))), perMese = new Map<string, number>(), ultimo = san[san.length - 1]?.data.slice(0, 7) ?? null;
  const feriale = (g: string) => { const d = new Date(`${g}T12:00:00Z`).getUTCDay(); return d >= 1 && d <= 5; };
  for (const { data } of giorni) if (feriale(data)) perMese.set(data.slice(0, 7), (perMese.get(data.slice(0, 7)) ?? 0) + 1);
  const conNumero = p.filter((x) => x.chiave);
  return {
    pezzi: [...p].sort((a, b) => (b.traccia?.giorno ?? b.mese).localeCompare(a.traccia?.giorno ?? a.mese)), stima: ultimo ? stimaPenali(p, perMese, ultimo) : null, righe: san.length,
    guardare: nonTornano(p),
    trovati: conNumero.filter((x) => x.traccia).length, cercati: conNumero.length, ultimo,
  };
}

export type GiornoDaChiudere = { data: string; ritiri: number; nonFatti: number; senzaEsito: number; senzaMotivo: number };
/** Gli ultimi giorni con la stampa dei ritiri: quanti non fatti, e quanti chiusi male. È lì che nascono le penali dei ritiri. */
export async function ritiriDaChiudere(giorni = 10): Promise<GiornoDaChiudere[]> {
  return db.$queryRaw<GiornoDaChiudere[]>`
    select data, sum(ritiri)::int as ritiri, sum(ritiri - fatti)::int as "nonFatti", sum(coalesce((motivi->>'senzaEsito')::int, 0))::int as "senzaEsito", sum(coalesce((motivi->>'senzaMotivo')::int, 0))::int as "senzaMotivo"
    from "GlsRitiriZona" group by data order by data desc limit ${giorni}`;
}

/** Le stampe si aprono poche alla volta: mezzo megabyte l'una, una volta al mese (quando arriva il mandato con le penali). */
const INSIEME = 4;
/**
 * Dopo un mandato: se porta penali con numeri mai cercati, li cerca nelle stampe di consegne e ritiri dei mesi che contano e
 * scrive giorno, palmare, ora ed esito. Chi non si trova resta scritto senza giorno e si riprova con i mandati dei tre mesi
 * dopo: una stampa può arrivare più tardi. Una stampa che non si apre si salta, e allora nessun numero si segna «non trovato».
 */
export async function cercaPenaliGls(): Promise<{ cercati: number; trovati: number } | null> {
  const [san, gia] = await Promise.all([sanzioni(), db.glsPenaleTrovata.findMany({ select: { chiave: true, giorno: true } })]);
  const fatte = new Map(gia.map((g) => [g.chiave, g.giorno])), tutti = san.flatMap((s) => numeriDaNota(s.note).map((n) => ({ ...n, mandato: s.data.slice(0, 7) })));
  const nuovi = tutti.filter((n) => !fatte.has(n.chiave));
  if (!nuovi.length) return null;
  const da = finestra(nuovi.map((n) => n.mandato).sort()[0]).dal.slice(0, 7), cerco = new Map(tutti.filter((n) => !fatte.get(n.chiave) && n.mandato >= da).map((n) => [n.chiave, n]));
  const fin = [...new Set([...cerco.values()].map((n) => n.mandato))].map(finestra), dal = fin.map((f) => f.dal).sort()[0], al = fin.map((f) => f.al).sort().at(-1)!;
  const file = await db.glsFile.findMany({ where: { stato: "VALIDO", tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] }, dal: { gte: dal, lte: al } }, select: { id: true, tipo: true } });
  const righe = new Map<string, RigaStampa[]>(), numeri = new Set(cerco.keys());
  let saltati = 0;
  for (let i = 0; i < file.length; i += INSIEME) await Promise.all(file.slice(i, i + INSIEME).map(async (f) => { try {
    const parti = await db.glsFileParte.findMany({ where: { fileId: f.id }, orderBy: { n: "asc" }, select: { dati: true } });
    const bytes = new Uint8Array(gunzipSync(Buffer.concat(parti.map((x) => Buffer.from(x.dati)))));
    for (const r of righeCercate(bytes, f.tipo as "CONSEGNE" | "RITIRI_ORARIO", numeri)) righe.set(r.chiave, [...(righe.get(r.chiave) ?? []), r]);
  } catch (e) { saltati++; console.error("[penali GLS] stampa saltata", f.id, e); } }));
  let trovati = 0;
  for (const n of cerco.values()) {
    const q = finestra(n.mandato), t = tracciaDi(n.chiave, n.tipo, (righe.get(n.chiave) ?? []).filter((r) => r.giorno >= q.dal && r.giorno <= q.al));
    if (!t && saltati) continue;
    if (t) trovati++;
    const dati = { ...(t ?? { tipo: n.tipo }), mandato: n.mandato, cercataIl: new Date() };
    await db.glsPenaleTrovata.upsert({ where: { chiave: n.chiave }, create: { ...dati, chiave: n.chiave }, update: dati });
  }
  return { cercati: cerco.size, trovati };
}
