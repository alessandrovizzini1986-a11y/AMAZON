import "server-only";
import { db } from "@/lib/db";
import { assentiIl, confrontoTracking, copertura, estremiMese, freschezza, meseCoperto, nonAncoraInBusta, type Certificato, type TipoCertificato } from "@/domain/personale/certificati";
import { controlloGiorni, totaleGiorni, type ControlloGiorni, type GiorniStation, type PersonaGiorni } from "@/domain/personale/malattiaTracking";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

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

/** Il tracking di un mese (quello salvato con Presenze Amazon → Fine mese, SIC) contro i certificati. */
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

/** I mesi di cui il sito ha i giorni del tracking (mandati dal browser quando si fa un controllo delle presenze), dal più nuovo. */
export async function mesiGiorniTracking(quanti = 4): Promise<string[]> {
  const r = await db.trackingGiorni.groupBy({ by: ["mese"], orderBy: { mese: "desc" }, take: quanti });
  return r.map((x) => x.mese);
}

export type FileGiorni = { station: string; nomeFile: string; finoAl: string | null; aggiornatoIl: Date };
/**
 * Tracking contro certificati, giorno per giorno (regole in src/domain/personale/malattiaTracking.ts). Null se per quel
 * mese il sito non ha ancora i giorni del tracking. Si leggono solo i certificati che toccano il mese.
 */
export async function controlloGiorniMese(mese: string): Promise<(ControlloGiorni & { file: FileGiorni[] }) | null> {
  const { primo, ultimo } = estremiMese(mese);
  const [righe, cert, imp] = await Promise.all([
    db.trackingGiorni.findMany({ where: { mese }, orderBy: { station: "asc" } }),
    db.certificatoMalattia.findMany({ where: { inizio: { lte: ultimo }, OR: [{ fine: { gte: primo } }, { fine: null, inizio: { gte: primo } }] } }),
    db.certificatiImport.findMany({ select: { rilascioDa: true, rilascioA: true } }),
  ]);
  if (!righe.length) return null;
  const stazioni: GiorniStation[] = righe.map((r) => ({ station: r.station, finoAl: r.finoAl, senzaCf: r.senzaCf, persone: (r.persone as unknown as PersonaGiorni[]) ?? [] }));
  const certificati: Certificato[] = cert.map((c) => ({ numero: c.numero, cf: c.cf, nome: c.nome, matricola: c.matricola, station: c.station, inizio: c.inizio, fine: c.fine, rilascio: c.rilascio, prognosiClinica: c.prognosiClinica, tipo: c.tipo as TipoCertificato }));
  const reg = copertura(imp.map((f) => ({ da: f.rilascioDa, a: f.rilascioA })));
  return { ...controlloGiorni(mese, stazioni, certificati, reg, DS_FATTURATO), file: righe.map((r) => ({ station: r.station, nomeFile: r.nomeFile, finoAl: r.finoAl, aggiornatoIl: r.aggiornatoIl })) };
}

/** Il confronto giorno per giorno in pochi numeri (semaforo dei Controlli, riquadro di Fine mese). */
export function sintesiGiorni(c: ControlloGiorni) {
  return {
    mese: c.mese, senzaCertificato: c.senzaCertificato.length, giorniSenza: totaleGiorni(c.senzaCertificato), lavoro: c.lavoroConCertificato.length, giorniLavoro: totaleGiorni(c.lavoroConCertificato),
    altra: c.altraAssenza.length, giorniAltra: totaleGiorni(c.altraAssenza), conMalattia: c.copertura.conMalattia, giorniMalattia: c.copertura.giorniMalattia, nonGiudicabili: c.copertura.nonGiudicabili,
    giudicatoFinoAl: c.copertura.giudicatoFinoAl, station: c.copertura.station.length, stationSenzaTracking: c.copertura.stationSenzaTracking, persone: c.copertura.persone, senzaCf: c.copertura.senzaCf,
  };
}
export type SintesiGiorni = ReturnType<typeof sintesiGiorni>;

/**
 * Per il semaforo dei Controlli. Se il sito ha i giorni del tracking (dell'ultimo mese letto in un controllo delle
 * presenze) il confronto è giorno per giorno (`giorni`); altrimenti resta quello sulle ore del mese dell'ultimo tracking
 * salvato con Fine mese. Null se manca il registro o non c'è nessun tracking.
 */
export async function trackingSenzaCertificato() {
  if (!(await db.certificatiImport.count())) return null;
  const [meseGiorni] = await mesiGiorniTracking(1);
  const g = meseGiorni ? await controlloGiorniMese(meseGiorni) : null;
  if (g) return { mese: meseGiorni, coperto: true, conMalattia: g.copertura.conMalattia, senzaCertificato: g.senzaCertificato.length, senzaOre: 0, giorni: sintesiGiorni(g) };
  const [mese] = await mesiTracking(1);
  if (!mese) return null;
  const r = await trackingControCertificati(mese);
  return { mese, coperto: r.coperto, conMalattia: r.conMalattia, senzaCertificato: r.senzaCertificato.length, senzaOre: r.senzaOre.length, giorni: null as SintesiGiorni | null };
}
