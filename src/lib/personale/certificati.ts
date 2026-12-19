import "server-only";
import { db } from "@/lib/db";
import { assentiIl, confrontoTracking, copertura, freschezza, meseCoperto, nonAncoraInBusta, type Certificato, type TipoCertificato } from "@/domain/personale/certificati";

/**
 * Il registro dei certificati di malattia (tabella `CertificatoMalattia`: solo le righe delle nostre station) e i file
 * caricati. Dati sulla salute: li legge solo chi è super admin (le pagine che chiamano queste funzioni lo controllano).
 * Regole in src/domain/personale/certificati.ts.
 */
export async function registroCertificati() {
  const [righe, file] = await Promise.all([
    db.certificatoMalattia.findMany({ orderBy: [{ inizio: "desc" }, { numero: "desc" }] }),
    db.certificatiImport.findMany({ orderBy: { caricatoIl: "desc" } }),
  ]);
  const certificati: Certificato[] = righe.map((c) => ({ numero: c.numero, cf: c.cf, nome: c.nome, matricola: c.matricola, station: c.station, inizio: c.inizio, fine: c.fine, rilascio: c.rilascio, prognosiClinica: c.prognosiClinica, tipo: c.tipo as TipoCertificato }));
  return { certificati, file, copertura: copertura(file.map((f) => ({ da: f.rilascioDa, a: f.rilascioA }))) };
}

/** Chi è in malattia oggi, per station, e se il registro è abbastanza fresco per dirlo. Null se il registro è vuoto. */
export async function assentiOggi(oggi: string) {
  const [righe, ult] = await Promise.all([
    // bastano i certificati che possono coprire oggi: finiti da oggi in poi, o senza fine e cominciati da poco
    db.certificatoMalattia.findMany({ where: { inizio: { lte: oggi }, OR: [{ fine: { gte: new Date(Date.parse(oggi) - 45 * 864e5).toISOString().slice(0, 10) } }, { fine: null }] } }),
    db.certificatiImport.aggregate({ _max: { rilascioA: true } }),
  ]);
  const finoAl = ult._max.rilascioA;
  if (!finoAl) return null;
  const assenti = assentiIl(righe.map((c) => ({ numero: c.numero, cf: c.cf, nome: c.nome, matricola: c.matricola, station: c.station, inizio: c.inizio, fine: c.fine, rilascio: c.rilascio, prognosiClinica: c.prognosiClinica, tipo: c.tipo as TipoCertificato })), oggi);
  return { assenti, finoAl, ...freschezza(finoAl, oggi) };
}

/** I mesi del tracking salvato (SIC) più recenti, dal più nuovo. */
export async function mesiTracking(quanti = 4): Promise<string[]> {
  const r = await db.trackingPersonaMese.groupBy({ by: ["mese"], where: { gruppo: "SIC" }, orderBy: { mese: "desc" }, take: quanti });
  return r.map((x) => x.mese);
}

/** Il tracking di un mese (quello salvato con Presenze → Fine mese, SIC) contro i certificati. */
export async function trackingControCertificati(mese: string) {
  const [tr, reg] = await Promise.all([
    db.trackingPersonaMese.findMany({ where: { mese, gruppo: "SIC" }, select: { cf: true, nome: true, station: true, oreMalattia: true } }),
    registroCertificati(),
  ]);
  return { mese, coperto: meseCoperto(reg.copertura.tratti, mese), ...confrontoTracking(tr, reg.certificati.filter((c) => c.station !== "GLS"), mese) };
}

/** L'ultimo mese di lavoro che le buste SIC coprono (il mese del calendario dell'ultima busta). */
export async function ultimoMeseInBusta(): Promise<string | null> {
  const r = await db.$queryRaw<{ m: string | null }[]>`select max(calendario->>'mese') as m from "BustaCedolino" where gruppo = 'SIC' and station <> 'GLS' and calendario is not null`;
  return r[0]?.m ?? null;
}

/** Le malattie nuove che non sono ancora in nessuna busta, per station. */
export async function malattieNonInBusta() {
  const [reg, ultimo] = await Promise.all([registroCertificati(), ultimoMeseInBusta()]);
  return { ultimo, ...nonAncoraInBusta(reg.certificati, ultimo) };
}

/** Per il semaforo dei Controlli: l'ultimo mese del tracking salvato contro i certificati. Null se manca uno dei due. */
export async function trackingSenzaCertificato() {
  const [mese] = await mesiTracking(1);
  if (!mese || !(await db.certificatiImport.count())) return null;
  const r = await trackingControCertificati(mese);
  return { mese, coperto: r.coperto, conMalattia: r.conMalattia, senzaCertificato: r.senzaCertificato.length, senzaOre: r.senzaOre.length };
}
