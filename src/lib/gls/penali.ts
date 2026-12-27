import "server-only";
import { cache } from "react";
import { gunzipSync } from "node:zlib";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { SOCIETA_NOSTRA, SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { finestra, nonTornano, numeriDaNota, pezzi, stimaPenali, tracciaDi, type NonTorna, type Pezzo, type Prova, type RigaStampa, provaDa, type StimaPenali, type Traccia } from "@/domain/gls/penali";
import { righeCercate } from "@/domain/gls/penaliStampe";

/** Le penali di GLS: quelle del mandato con il giorno vero, e quanto costano in media (regole in `src/domain/gls/penali.ts`). */

const sanzioni = async () => (await db.mandatoSanzione.findMany({ where: { societaCod: SOCIETA_NOSTRA }, select: { data: true, causale: true, quantita: true, totale: true, note: true, fileId: true, rigaFile: true }, orderBy: [{ data: "asc" }, { rigaFile: "asc" }] })).map((s) => ({ ...s, totale: Number(s.totale) }));

export type DatiPenali = {
  pezzi: Pezzo[]; stima: StimaPenali | null; guardare: NonTorna[]; /** le righe del mandato: una può valere due penali */ righe: number;
  /** su quanti numeri scritti nel mandato si è trovato il giorno */ trovati: number; cercati: number; /** l'ultimo mandato con le penali (AAAA-MM) */ ultimo: string | null;
};
/** Le penali del mandato una per una, ognuna con quello che dicono le stampe. */
export const pezziPenali = cache(async () => {
  const [san, trovate] = await Promise.all([sanzioni(), db.glsPenaleTrovata.findMany()]);
  return { san, trovate, pezzi: pezzi(san, new Map(trovate.map((t) => [t.chiave, t.giorno ? (t as unknown as Traccia) : null]))) };
});
/** `letti` = le penali già lette da chi chiama: fuori da una pagina `cache` di React non tiene niente. */
export async function datiPenaliGls(letti?: Awaited<ReturnType<typeof pezziPenali>>): Promise<DatiPenali> {
  const [{ san, pezzi: p }, giorni] = await Promise.all([
    letti ?? pezziPenali(),
    db.$queryRaw<{ data: string }[]>`select distinct data from "MandatoRiga" where gg > 0 and pda <> 0 and societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) order by data`,
  ]);
  const perMese = new Map<string, number>(), ultimo = san[san.length - 1]?.data.slice(0, 7) ?? null;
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
type ConFile = RigaStampa & { file: string };
async function righeDi(file: readonly { id: string; tipo: string }[], numeri: ReadonlySet<string>): Promise<{ righe: Map<string, ConFile[]>; rotte: string[] }> {
  const righe = new Map<string, ConFile[]>(); const rotte: string[] = [];
  for (let i = 0; i < file.length; i += INSIEME) await Promise.all(file.slice(i, i + INSIEME).map(async (f) => { try {
    const parti = await db.glsFileParte.findMany({ where: { fileId: f.id }, orderBy: { n: "asc" }, select: { dati: true } });
    const bytes = new Uint8Array(gunzipSync(Buffer.concat(parti.map((x) => Buffer.from(x.dati)))));
    for (const r of righeCercate(bytes, f.tipo as "CONSEGNE" | "RITIRI_ORARIO", numeri)) righe.set(r.chiave, [...(righe.get(r.chiave) ?? []), { ...r, file: f.id }]);
  } catch (e) { rotte.push(f.id); console.error("[penali GLS] stampa saltata", f.id, e); } }));
  return { righe, rotte };
}
/** `intera` = false: qualche stampa non si è aperta, la prova può essere a metà. Resta vuota, e si rifà al prossimo mandato. */
async function scrivi(cli: Prisma.TransactionClient, n: { chiave: string; tipo: "CONSEGNA" | "RITIRO"; mandato: string }, mie: ConFile[], intera: boolean): Promise<boolean> {
  const t = tracciaDi(n.chiave, n.tipo, mie), vuota = { giorno: null, pda: null, zona: null, fatto: null, motivo: null, ora: null, ultimo: null, ultimoFatto: null, ultimaOra: null, volte: 0 };
  const dati = { tipo: n.tipo, ...vuota, ...t, mandato: n.mandato, righe: intera ? (provaDa(mie) as unknown as Prisma.InputJsonValue) : Prisma.DbNull, cercataIl: new Date() };
  await cli.glsPenaleTrovata.upsert({ where: { chiave: n.chiave }, create: { ...dati, chiave: n.chiave }, update: dati });
  return !!t;
}
const numeriPenali = async () => (await sanzioni()).flatMap((s) => numeriDaNota(s.note).map((n) => ({ ...n, mandato: s.data.slice(0, 7) })));

/**
 * Dopo un mandato: se porta penali con numeri mai cercati, o cercati a metà, li cerca nelle stampe di consegne e ritiri dei mesi
 * che contano e scrive giorno, palmare, ora, esito e righe. Una stampa che arriva dopo la guarda `aggiornaPenaliDaStampe`.
 */
export async function cercaPenaliGls(): Promise<{ cercati: number; trovati: number } | null> {
  const [tutti, gia] = await Promise.all([numeriPenali(), db.glsPenaleTrovata.findMany({ select: { chiave: true, righe: true } })]);
  const fatte = new Set(gia.filter((g) => g.righe !== null).map((g) => g.chiave)), cerco = new Map(tutti.filter((n) => !fatte.has(n.chiave)).map((n) => [n.chiave, n]));
  if (!cerco.size) return null;
  const fin = [...new Set([...cerco.values()].map((n) => n.mandato))].map(finestra), dal = fin.map((f) => f.dal).sort()[0], al = fin.map((f) => f.al).sort().at(-1)!;
  const elenco = (cli: Prisma.TransactionClient) => cli.glsFile.findMany({ where: { stato: "VALIDO", tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] }, dal: { gte: dal, lte: al } }, select: { id: true, tipo: true } });
  const numeri = new Set(cerco.keys()), righe = new Map<string, ConFile[]>(), lette = new Set<string>(), rotte = new Set<string>();
  const leggi = async (file: { id: string; tipo: string }[]) => { const nuovi = file.filter((f) => !lette.has(f.id)), r = await righeDi(nuovi, numeri); nuovi.forEach((f) => lette.add(f.id)); r.rotte.forEach((id) => rotte.add(id)); for (const [k, x] of r.righe) righe.set(k, [...(righe.get(k) ?? []), ...x]); };
  await leggi(await elenco(db));
  let trovati = 0;
  // mentre cercava può essere arrivata un'altra stampa: si rilegge l'elenco prima di scrivere, con lo stesso lucchetto di chi aggiorna
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`select pg_advisory_xact_lock(918273)`;
    const ora = await elenco(tx), valide = new Set(ora.map((f) => f.id)); await leggi(ora);
    const intera = ![...rotte].some((id) => valide.has(id));
    for (const n of cerco.values()) { const q = finestra(n.mandato); if (await scrivi(tx, n, (righe.get(n.chiave) ?? []).filter((r) => valide.has(r.file) && r.giorno >= q.dal && r.giorno <= q.al), intera)) trovati++; }
  }, { timeout: 40_000, maxWait: 20_000 });
  return { cercati: cerco.size, trovati };
}
/**
 * Dopo una stampa di consegne o ritiri, nuova o al posto di una vecchia: le penali già scritte nei mandati si cercano in quella
 * sola stampa, e le righe di quel giorno prendono il posto di quelle di prima. Così la prova arriva finché i 30 giorni corrono.
 */
export async function aggiornaPenaliDaStampe(quale: { id: string } | { tipo: string; dal: string }): Promise<number> {
  const f = await db.glsFile.findFirst({ where: { AND: [quale, { stato: "VALIDO", tipo: { in: ["CONSEGNE", "RITIRI_ORARIO"] } }] }, orderBy: { caricatoIl: "desc" }, select: { id: true, tipo: true, dal: true } });
  if (!f?.dal) return 0;
  const tipo = f.tipo === "CONSEGNE" ? "CONSEGNA" as const : "RITIRO" as const, giorno = f.dal;
  const miei = new Map((await numeriPenali()).filter((n) => { const q = finestra(n.mandato); return n.tipo === tipo && giorno >= q.dal && giorno <= q.al; }).map((n) => [n.chiave, n]));
  if (!miei.size) return 0;
  const { righe, rotte } = await righeDi([f], new Set(miei.keys()));
  if (rotte.length) return 0;
  // una alla volta: chi carica più giorni insieme cambierebbe la stessa penale da due parti
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`select pg_advisory_xact_lock(918273)`;
    let cambiate = 0;
    for (const g of await tx.glsPenaleTrovata.findMany({ where: { chiave: { in: [...miei.keys()] } }, select: { chiave: true, righe: true } })) {
      if (!g.righe) continue; // cercata a metà: la rifà tutta il prossimo mandato
      const prima = g.righe as unknown as Prova[], nuove = righe.get(g.chiave) ?? [];
      if (!nuove.length && !prima.some((r) => r.giorno === giorno)) continue;
      await scrivi(tx, miei.get(g.chiave)!, [...prima.filter((r) => r.giorno !== giorno).map((r) => ({ ...r, chiave: g.chiave })), ...nuove], true); cambiate++;
    }
    return cambiate;
  }, { timeout: 30_000, maxWait: 20_000 });
}
