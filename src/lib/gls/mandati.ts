import "server-only";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getConfigNumberArray } from "@/lib/config";
import { NUM_DIST, NUM_MAG, controlliMandato, decodificaMandato, giorniDaScrivere, leggiMandato, valoriControllo, type Mandato } from "@/domain/gls/mandato";
import { PDA_FUORI, SOCIETA_NOSTRA, SOCIETA_NOSTRE, rotteMese, type MezzoGiorno, type RotteMese, type TipoRotta } from "@/domain/gls/rotte";

/**
 * Mandati GLS E3 nel database (docs/gls/MANDATI_E3_formato.md, sezione 10): un file che non passa i controlli non scrive
 * niente; lo stesso file non si ricarica; per ogni giorno vale il file con il periodo che finisce più tardi (a parità,
 * l'ultimo caricato): così il mandato del 10 sostituisce quello del 5 e il mensile sostituisce i giornalieri.
 */

/** Per ogni giorno già nel database, il `periodoAl` del file da cui viene (il più lungo, se righe, sanzioni e magazzino differiscono). */
export async function giorniCaricati(giorni: string[]): Promise<Map<string, string>> {
  if (!giorni.length) return new Map();
  const r = await db.$queryRaw<{ data: string; al: string }[]>`
    select x.data, max(f."periodoAl") as al
    from (select distinct data, "fileId" from "MandatoRiga" where data in (${Prisma.join(giorni)})
          union select distinct data, "fileId" from "MandatoSanzione" where data in (${Prisma.join(giorni)})
          union select distinct data, "fileId" from "MandatoMagazzino" where data in (${Prisma.join(giorni)})) x
    join "MandatoFile" f on f.id = x."fileId" group by x.data`;
  return new Map(r.map((x) => [x.data, x.al]));
}

const giorniDi = (o: Mandato) => [...new Set([...o.righe.map((r) => r.data), ...o.sanzioni.map((r) => r.data), ...o.magazzino.righe.map((r) => r.data)])].sort();
const it = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const elenco = (g: string[]) => (g.length <= 6 ? g.map(it).join(", ") : `${g.slice(0, 3).map(it).join(", ")} … ${it(g[g.length - 1])} (${g.length} giorni)`);

export type AnteprimaMandato = { giaCaricato: boolean; nuovi: string[]; sostituiti: string[]; saltati: string[] };
/** Cosa succederebbe caricando un file con questi giorni: serve all'anteprima, non scrive niente. */
export async function anteprimaMandato(sha256: string, giorni: string[], periodoAl: string): Promise<AnteprimaMandato> {
  const gia = await db.mandatoFile.findFirst({ where: { sha256, esito: "OK" }, select: { id: true } });
  return { giaCaricato: !!gia, ...giorniDaScrivere(giorni, periodoAl, await giorniCaricati(giorni)) };
}

export type EsitoImport =
  | { esito: "OK"; periodoDal: string; periodoAl: string; righe: number; nuovi: string[]; sostituiti: string[]; saltati: string[]; valori: ReturnType<typeof valoriControllo> }
  | { esito: "GIA_CARICATO" }
  | { esito: "ERRORE"; errori: string[] };

/**
 * Importa un mandato: hash, lettura, controlli (tutti bloccanti) e scrittura in una sola transazione. Di ogni giorno
 * accettato si cancellano tutte le righe (ogni società e PDA, sanzioni e magazzino compresi) e si scrivono quelle del file.
 */
export async function importaMandato(bytes: Uint8Array, nomeFile: string, utente: string): Promise<EsitoImport> {
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (await db.mandatoFile.findFirst({ where: { sha256, esito: "OK" }, select: { id: true } })) return { esito: "GIA_CARICATO" };
  const { testo, codifica } = decodificaMandato(bytes);
  const nome = nomeFile.slice(0, 160);
  const fallito = async (errori: string[], o?: Mandato): Promise<EsitoImport> => {
    await db.mandatoFile.create({ data: { nomeFile: nome, sha256, stato: o?.stato ?? "", filiale: o?.filiale ?? "", periodoDal: o?.periodo_dal ?? "", periodoAl: o?.periodo_al ?? "", codifica, caricatoDa: utente, esito: "ERRORE", dettaglio: errori.join("\n").slice(0, 4000) } });
    return { esito: "ERRORE", errori };
  };
  let o: Mandato;
  try { o = leggiMandato(testo, nome); } catch (e) { return fallito([`C0: ${e instanceof Error ? e.message : "il file non si legge"}`]); }
  const c = controlliMandato(o);
  if (!c.ok) return fallito(c.errori, o);

  const giorni = giorniDi(o), periodoAl = o.periodo_al!;
  const { nuovi, sostituiti, saltati } = giorniDaScrivere(giorni, periodoAl, await giorniCaricati(giorni));
  const scrivo = new Set([...nuovi, ...sostituiti]);
  const valori = valoriControllo(o);
  const dettaglio = [
    `Controlli C0–C8 passati. ${o.righe.length} righe giornaliere, ${o.blocchi.length} blocchi, ${o.sanzioni.length} sanzioni, ${o.magazzino.righe.length} giorni di magazzino.`,
    nuovi.length ? `Giorni nuovi: ${elenco(nuovi)}.` : "", sostituiti.length ? `Giorni sostituiti: ${elenco(sostituiti)}.` : "",
    saltati.length ? `Giorni non toccati, perché già caricati da un mandato che arriva più avanti: ${elenco(saltati)}.` : "",
  ].filter(Boolean).join(" ");
  const mag = o.magazzino;
  await db.$transaction(async (tx) => {
    const f = await tx.mandatoFile.create({ data: {
      nomeFile: nome, sha256, stato: o.stato ?? "", filiale: o.filiale ?? "", periodoDal: o.periodo_dal!, periodoAl, codifica, caricatoDa: utente, esito: "OK", dettaglio,
      magazzino: { cooperativa_cod: mag.cooperativa_cod, cooperativa: mag.cooperativa, contratto: mag.contratto, n_giorni: mag.n_giorni, ...mag.riepilogo, totale: mag.totale },
    } });
    await tx.mandatoFileTesto.create({ data: { fileId: f.id, gzip: gzipSync(Buffer.from(bytes)) } });
    await tx.mandatoSocieta.createMany({ data: o.societa.map((s) => ({ fileId: f.id, societaCod: s.cod, societaNome: s.nome, perConsegne: s.riepilogo.per_consegne ?? null, perRitiri: s.riepilogo.per_ritiri ?? null, totaleSanzioni: s.riepilogo.totale_sanzioni ?? null, totaleImponibile: s.riepilogo.totale_imponibile ?? null })) });
    await tx.mandatoBlocco.createMany({ data: o.blocchi.map((b) => ({ fileId: f.id, rigaFile: b.riga_file, societaCod: b.societa_cod, pda: b.pda, descrizione: b.descrizione, nRighe: b.n_righe, perConsegne: b.per_consegne, perRitiri: b.per_ritiri, totale: b.totale ?? {} })) });
    const gg = [...scrivo];
    if (gg.length) {
      await tx.mandatoRiga.deleteMany({ where: { data: { in: gg } } });
      await tx.mandatoSanzione.deleteMany({ where: { data: { in: gg } } });
      await tx.mandatoMagazzino.deleteMany({ where: { data: { in: gg } } });
    }
    const righe = o.righe.filter((r) => scrivo.has(r.data)).map((r) => ({ data: r.data, societa_cod: r.societa_cod, pda: r.pda, descrizione: r.descrizione, tipo_tariffa: r.tipo_tariffa, ...Object.fromEntries(NUM_DIST.map((k) => [k, r[k]])), fileId: f.id, riga_file: r.riga_file })) as Prisma.MandatoRigaCreateManyInput[];
    for (let i = 0; i < righe.length; i += 500) await tx.mandatoRiga.createMany({ data: righe.slice(i, i + 500) });
    const sanzioni = o.sanzioni.filter((r) => scrivo.has(r.data)).map((s) => ({ data: s.data, societaCod: s.societa_cod, causale: s.causale, quantita: s.quantita, unitario: s.unitario, totale: s.totale, note: s.note, fileId: f.id, rigaFile: s.riga_file }));
    if (sanzioni.length) await tx.mandatoSanzione.createMany({ data: sanzioni });
    const magazzino = mag.righe.filter((r) => scrivo.has(r.data)).map((r) => ({ data: r.data, ...Object.fromEntries(NUM_MAG.map((k) => [k, r[k]])), fileId: f.id, riga_file: r.riga_file })) as Prisma.MandatoMagazzinoCreateManyInput[];
    if (magazzino.length) await tx.mandatoMagazzino.createMany({ data: magazzino });
  }, { timeout: 55_000, maxWait: 10_000 });
  return { esito: "OK", periodoDal: o.periodo_dal!, periodoAl, righe: o.righe.filter((r) => scrivo.has(r.data)).length, nuovi, sostituiti, saltati, valori };
}

/** I PDA fuori dalle rotte: dalla Configurazione, altrimenti quelli della specifica. */
export const pdaFuori = () => getConfigNumberArray("gls.rotte.pdaFuori").catch(() => PDA_FUORI);

/** Le targhe con alimentazione elettrica nella scheda del mezzo (anche i mezzi già usciti: le rotte sono del passato). */
export async function targheElettriche(): Promise<string[]> {
  return [...new Set((await db.vehicle.findMany({ where: { alimentazione: "ELETTRICO" }, select: { targa: true } })).map((v) => v.targa.toUpperCase().replace(/[^A-Z0-9]/g, "")))];
}

/**
 * Rotte GLS mese per mese, divise in elettriche, normali e senza targa (regole in src/domain/gls/rotte.ts). Il conto lo fa
 * il database: al sito arrivano poche righe per mese.
 */
export async function rotteGls(da?: string, a?: string): Promise<RotteMese[]> {
  const [fuori, elettriche] = await Promise.all([pdaFuori(), targheElettriche()]);
  const dal = `${da ?? "0000-00"}-00`, al = `${a ?? "9999-99"}-99`;
  const fuoriSql = fuori.length ? Prisma.sql`and r.pda not in (${Prisma.join(fuori)})` : Prisma.empty;
  const elSql = elettriche.length ? Prisma.sql`m.targa in (${Prisma.join(elettriche)})` : Prisma.sql`false`;
  const righe = await db.$queryRaw<{ mese: string; tipo: TipoRotta; rotte: number }[]>`
    with r as (select r.data, r.pda from "MandatoRiga" r where r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) and r.pda <> 0 and r.gg > 0 and r.data >= ${dal} and r.data <= ${al} ${fuoriSql}),
    t as (select r.data, r.pda, count(m.targa) as targhe, coalesce(bool_or(${elSql}), false) as el from r left join "GlsMezzoGiorno" m on m.giorno = r.data and m.pda = r.pda group by r.data, r.pda)
    select left(data, 7) as mese, case when targhe = 0 then 'senzaTarga' when el then 'elettrica' else 'normale' end as tipo, count(*)::int as rotte from t group by 1, 2`;
  const giorni = await db.$queryRaw<{ mese: string; giorni: number; primo: string; ultimo: string }[]>`
    select left(r.data, 7) as mese, count(distinct r.data)::int as giorni, min(r.data) as primo, max(r.data) as ultimo
    from "MandatoRiga" r where r.societa_cod in (${Prisma.join(SOCIETA_NOSTRE)}) and r.pda <> 0 and r.gg > 0 and r.data >= ${dal} and r.data <= ${al} ${fuoriSql} group by 1`;
  return rotteMese(righe, new Map(giorni.map((g) => [g.mese, g])));
}

export type VolumiMese = { mese: string; affidate: number; consegnate: number; nonConsegnate: number; ritiriFatti: number; ritiriNonFatti: number; gg: number; sanzioni: number; nSanzioni: number };
/** Volumi del mandato mese per mese, tutta la società nostra (definizioni della specifica, sezione 11.2). */
export async function volumiGls(): Promise<VolumiMese[]> {
  const [v, s] = await Promise.all([
    db.$queryRaw<{ mese: string; affidate: number; consegnate: number; non: number; rf: number; rn: number; gg: number }[]>`
      select left(data, 7) as mese, sum(cons_affid)::int as affidate, sum(cons_fatte + cons_shop)::int as consegnate, sum(cons_non_fatte)::int as non,
             sum(rit_fatti)::int as rf, sum(rit_non_fatti)::int as rn, sum(gg)::float8 as gg
      from "MandatoRiga" where societa_cod = ${SOCIETA_NOSTRA} group by 1 order by 1`,
    db.$queryRaw<{ mese: string; tot: number; n: number }[]>`select left(data, 7) as mese, sum(totale)::float8 as tot, count(*)::int as n from "MandatoSanzione" where "societaCod" = ${SOCIETA_NOSTRA} group by 1`,
  ]);
  const sz = new Map(s.map((x) => [x.mese, x]));
  return v.map((x) => ({ mese: x.mese, affidate: x.affidate, consegnate: x.consegnate, nonConsegnate: x.non, ritiriFatti: x.rf, ritiriNonFatti: x.rn, gg: x.gg, sanzioni: Math.round((sz.get(x.mese)?.tot ?? 0) * 100) / 100, nSanzioni: sz.get(x.mese)?.n ?? 0 }));
}

/** I file caricati, dal più recente (senza il testo). */
export const fileMandati = () => db.mandatoFile.findMany({ orderBy: { caricatoIl: "desc" }, take: 60, select: { id: true, nomeFile: true, periodoDal: true, periodoAl: true, stato: true, esito: true, dettaglio: true, caricatoIl: true, caricatoDa: true } });

/** Cosa c'è del log dei mezzi: primo e ultimo giorno, quante righe. */
export async function statoLogMezzi() {
  const r = await db.glsMezzoGiorno.aggregate({ _min: { giorno: true }, _max: { giorno: true, caricatoIl: true }, _count: true });
  return { righe: r._count, dal: r._min.giorno, al: r._max.giorno, caricatoIl: r._max.caricatoIl };
}

/** Salva il furgone di ogni PDA giorno per giorno: i giorni del file sostituiscono quelli di prima, gli altri restano. */
export async function salvaLogMezzi(righe: MezzoGiorno[]): Promise<{ giorni: number; righe: number }> {
  const giorni = [...new Set(righe.map((r) => r.giorno))];
  await db.$transaction(async (tx) => {
    await tx.glsMezzoGiorno.deleteMany({ where: { giorno: { in: giorni } } });
    for (let i = 0; i < righe.length; i += 2000) await tx.glsMezzoGiorno.createMany({ data: righe.slice(i, i + 2000), skipDuplicates: true });
  }, { timeout: 55_000, maxWait: 10_000 });
  return { giorni: giorni.length, righe: righe.length };
}
