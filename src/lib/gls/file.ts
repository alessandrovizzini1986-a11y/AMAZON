import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { redirect } from "next/navigation";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireUser, type SessionUser } from "@/lib/auth";
import { bloccato } from "@/components/navModel";
import { getConfigStringArray } from "@/lib/config";
import { audit } from "@/lib/audit";
import { festiviAnno } from "@/domain/costi/festivi";
import { classificaTesto, decodificaGls } from "@/domain/gls/lettoriTxt";
import { CASELLE, DA_QUANDO_GLS, FRASE_NON_RICONOSCIUTO, FRASE_STAMPA_SBAGLIATA, FRASE_STATO_PARCO, NOME_TIPO, caselleDeiGiorni, chiaveAssente, eCumulativo, eDiUnGiorno, erroreAssente, fraseNomeDiverso, giorniAttesi, lunga, periodoScritto, ultimiGiorniAttesi, type Casella, type GiornoFile, type TipoFile, type Verdetto } from "@/domain/gls/fileGls";
import { addGiorni } from "@/lib/costo-pacco/periods";
import { mesiTra } from "@/lib/mesi";
import { importaMandato } from "./mandati";
import { leggiFileGls, type Letto } from "./leggiFile";
import { personeGlsNote } from "./autisti";

/**
 * I file di GLS E3 caricati in GLS → File GLS (docs/gls/SPECIFICA.md, punti 3 e 4). Il file arriva intero (compresso,
 * a pezzi), il sito lo riconosce **dal contenuto**, lo rilegge e lo ricontrolla da capo, e solo allora scrive: quello che ha
 * detto il browser non conta. L'originale resta per sempre in archivio; un file nuovo per lo stesso giorno prende il posto
 * del vecchio, che resta in archivio come «sostituito». Un file che non passa i suoi controlli resta «da verificare» e non
 * entra nei numeri finché il titolare non lo conferma.
 */

/** Chi carica i file di GLS: il titolare e gli utenti di AppConfig `gls.file.utenti` (deciso dal titolare il 23/12/2026). */
export async function puoCaricareGls(user: Pick<SessionUser, "id" | "superAdmin">): Promise<boolean> {
  if (user.superAdmin) return true;
  return (await getConfigStringArray("gls.file.utenti").catch(() => [] as string[])).includes(user.id);
}
/** Può arrivarci da un collegamento o portarci un file: è tra chi carica e la pagina non gli è stata nascosta (chi non può tiene la zona dov'è). */
export const apreFileGls = async (user: Pick<SessionUser, "id" | "superAdmin" | "nascosti">): Promise<boolean> => !bloccato("/gls/file", user.nascosti ?? []) && (await puoCaricareGls(user));
export async function requireFileGls(): Promise<SessionUser> {
  const user = await requireUser();
  if (!(await puoCaricareGls(user))) redirect("/");
  return user;
}

const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const quando = (d: Date) => d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const eZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const spezza = <T,>(xs: T[], k: number) => Array.from({ length: Math.ceil(xs.length / k) }, (_, i) => xs.slice(i * k, i * k + k));


const verdetto = (v: Partial<Verdetto> & Pick<Verdetto, "esito" | "nome" | "frasi">): Verdetto => ({ tipo: null, dal: null, al: null, giorni: 0, righe: 0, ...v });

/** I file validi che quello nuovo sostituisce: stesso tipo e stesso giorno; per log e report, tutti quelli di prima. */
async function daSostituire(tx: Prisma.TransactionClient, l: Letto, fileId: string) {
  if (eCumulativo(l.tipo)) return tx.glsFile.findMany({ where: { tipo: l.tipo, stato: "VALIDO", id: { not: fileId } }, select: { id: true, righe: true, nome: true } });
  if (eDiUnGiorno(l.tipo) && l.dal) return tx.glsFile.findMany({ where: { tipo: l.tipo, stato: "VALIDO", dal: l.dal, id: { not: fileId } }, select: { id: true, righe: true, nome: true } });
  return [];
}

/**
 * Le persone GLS per riconoscere chi guidava: solo per il log, e prima di cominciare a scrivere. Se in quel momento non si
 * leggono il log entra lo stesso, con gli autisti «non riconosciuti»: il log del giorno dopo li rimette tutti a posto.
 */
const personePerLog = (l: Letto) => (l.tipo === "LOG_GIORNALIERO" ? personeGlsNote().catch(() => []) : Promise.resolve([]));

/**
 * Riconosce, rilegge, controlla e salva un file arrivato per intero. `fileId` è la riga di `GlsFile` in cui stanno le sue
 * parti: resta se il file va in archivio, sparisce negli altri casi (già caricato, non riconosciuto, mandato, che ha il suo
 * archivio).
 */
export async function elaboraFileGls(bytes: Uint8Array, nome: string, utente: Pick<SessionUser, "id" | "name">, fileId: string): Promise<Verdetto> {
  const via = async () => { await db.glsFile.delete({ where: { id: fileId } }).catch(() => null); };
  const hash = sha(bytes);
  const gia = await db.glsFile.findFirst({ where: { sha256: hash, id: { not: fileId }, stato: { not: "IN_ARRIVO" } }, select: { caricatoIl: true, tipo: true, dal: true, al: true, stato: true } });
  if (gia) {
    await via();
    return verdetto({ esito: "GIA_CARICATO", nome, tipo: gia.tipo as TipoFile, dal: gia.dal, al: gia.al, frasi: [`Già caricato il ${quando(gia.caricatoIl)}: è lo stesso identico file, non cambia niente.${gia.stato === "DA_VERIFICARE" ? " È ancora «da verificare»." : ""}`] });
  }
  let l: Awaited<ReturnType<typeof leggiFileGls>>;
  try { l = await leggiFileGls(bytes); }
  catch (e) {
    // riconosciuto ma illeggibile (colonne diverse da quelle attese): resta in archivio, fuori dai numeri
    const tipo = eZip(bytes) ? null : classificaTesto(decodificaGls(bytes.subarray(0, 12000)).testo);
    const perche = e instanceof Error ? e.message : "il file non si legge";
    await db.glsFile.update({ where: { id: fileId }, data: { stato: "DA_VERIFICARE", tipo: tipo && tipo !== "MANDATO" && tipo !== "RITIRI_ALTRA_STAMPA" ? tipo : "ILLEGGIBILE", dettaglio: { falliti: [perche], note: [] } } });
    return verdetto({ esito: "DA_VERIFICARE", nome, frasi: [`Non riesco a leggerlo: ${perche}. È in archivio, ma non entra nei numeri.`] });
  }
  if (l === "NON_RICONOSCIUTO") { await via(); return verdetto({ esito: "NON_RICONOSCIUTO", nome, frasi: [FRASE_NON_RICONOSCIUTO] }); }
  if (l === "STAMPA_SBAGLIATA") { await via(); return verdetto({ esito: "STAMPA_SBAGLIATA", nome, tipo: "RITIRI_ORARIO", frasi: [FRASE_STAMPA_SBAGLIATA] }); }
  if (l === "STATO_PARCO") { await via(); return verdetto({ esito: "NON_CONSERVATO", nome, frasi: [FRASE_STATO_PARCO] }); }
  if (l === "MANDATO") {
    await via(); // il mandato ha il suo archivio (MandatoFile e MandatoFileTesto)
    const r = await importaMandato(bytes, nome, utente.name);
    if (r.esito === "GIA_CARICATO") return verdetto({ esito: "GIA_CARICATO", nome, tipo: "MANDATO", frasi: ["Questo mandato è già stato caricato: è lo stesso identico file, non cambia niente."] });
    if (r.esito === "ERRORE") return verdetto({ esito: "NON_ENTRATO", nome, tipo: "MANDATO", frasi: ["Il mandato non è entrato: nel sito resta tutto com'era.", ...r.errori.slice(0, 6)] });
    const frasi = [`Mandato ${periodoScritto(r.periodoDal, r.periodoAl)}: ${n(r.righe)} righe.`];
    if (r.nuovi.length) frasi.push(`${r.nuovi.length === 1 ? "Un giorno nuovo" : `${r.nuovi.length} giorni nuovi`}.`);
    if (r.sostituiti.length) frasi.push(`${r.sostituiti.length === 1 ? "Un giorno aveva già un mandato" : `${r.sostituiti.length} giorni avevano già un mandato`}: vale questo, quello di prima resta in archivio.`);
    if (r.saltati.length) frasi.push(`${r.saltati.length === 1 ? "Un giorno non l'ho toccato" : `${r.saltati.length} giorni non li ho toccati`}: c'è già un mandato che arriva più avanti.`);
    const diverso = r.periodoDal === r.periodoAl ? fraseNomeDiverso(nome, r.periodoAl) : null;
    if (diverso) frasi.push(diverso);
    return verdetto({ esito: r.sostituiti.length && !r.nuovi.length ? "SOSTITUITO" : "CARICATO", nome, tipo: "MANDATO", dal: r.periodoDal, al: r.periodoAl, giorni: r.nuovi.length + r.sostituiti.length, righe: r.righe, frasi });
  }
  const letto = l;
  const base = { tipo: letto.tipo, dal: letto.dal, al: letto.al, giorni: letto.giorni, righe: letto.righe, dettaglio: { falliti: letto.falliti, note: letto.note } };
  const testa = `${NOME_TIPO[letto.tipo]} ${periodoScritto(letto.dal, letto.al)}: ${letto.riassunto}.`.replace("  ", " ");
  const coda = [eDiUnGiorno(letto.tipo) ? fraseNomeDiverso(nome, letto.dal) : null, letto.note.length ? `Da sapere: ${letto.note.join("; ")}.` : null].filter((x): x is string => !!x);
  if (letto.falliti.length) {
    await db.glsFile.update({ where: { id: fileId }, data: { ...base, stato: "DA_VERIFICARE" } });
    return verdetto({ esito: "DA_VERIFICARE", nome, tipo: letto.tipo, dal: letto.dal, al: letto.al, giorni: letto.giorni.length, righe: letto.righe, frasi: [`${testa} È in archivio, ma non entra nei numeri finché il titolare non lo conferma:`, ...letto.falliti, ...coda] });
  }
  const persone = await personePerLog(letto);
  const prima = await db.$transaction(async (tx) => {
    const vecchi = await daSostituire(tx, letto, fileId);
    if (vecchi.length) await tx.glsFile.updateMany({ where: { id: { in: vecchi.map((v) => v.id) } }, data: { stato: "SOSTITUITO" } });
    await letto.scrivi(tx, fileId, persone);
    await tx.glsFile.update({ where: { id: fileId }, data: { ...base, stato: "VALIDO" } });
    return vecchi;
  }, { timeout: 55_000, maxWait: 10_000 });
  const frasi = [testa];
  // per i file di un giorno: il confronto con quello che c'era (log e report crescono: lì il file di prima è la norma)
  if (prima.length && eDiUnGiorno(letto.tipo)) frasi.push(`Per questo giorno c'era già un file con ${n(prima[0].righe)} righe: ora vale questo, con ${n(letto.righe)}. Quello di prima resta in archivio.`);
  return verdetto({ esito: prima.length && eDiUnGiorno(letto.tipo) ? "SOSTITUITO" : "CARICATO", nome, tipo: letto.tipo, dal: letto.dal, al: letto.al, giorni: letto.giorni.length, righe: letto.righe, frasi: [...frasi, ...coda] });
}

const MAX_BYTE = 40_000_000, MAX_PARTI = 24;
/**
 * Riceve una parte del file compresso; all'ultima lo rimette insieme, controlla che sia proprio quello annunciato (sha256)
 * e lo elabora. Ritorna il verdetto, o l'id della riga in attesa delle altre parti.
 */
export async function riceviParteGls(x: { fileId: string | null; sha256: string; nome: string; dimensione: number; n: number; parti: number; dati: Uint8Array }, utente: Pick<SessionUser, "id" | "name">): Promise<{ fileId: string } | Verdetto> {
  if (!/^[0-9a-f]{64}$/.test(x.sha256) || !Number.isInteger(x.n) || !Number.isInteger(x.parti) || x.parti < 1 || x.parti > MAX_PARTI || x.n < 0 || x.n >= x.parti || !(x.dimensione > 0) || x.dimensione > MAX_BYTE || !x.dati.length) throw new Error("File non valido.");
  const nome = x.nome.slice(0, 200);
  let fileId = x.fileId;
  if (x.n === 0) {
    // un invio rimasto a metà (lo stesso file, o roba vecchia di oltre un giorno) si butta: non era ancora un originale
    await db.glsFile.deleteMany({ where: { stato: "IN_ARRIVO", OR: [{ sha256: x.sha256 }, { caricatoIl: { lt: new Date(Date.now() - 864e5) } }] } });
    fileId = (await db.glsFile.create({ data: { sha256: x.sha256, nome, tipo: "", stato: "IN_ARRIVO", dimensione: x.dimensione, size: 0, giorni: [], caricatoDa: utente.name, caricatoDaId: utente.id }, select: { id: true } })).id;
  }
  const riga = fileId ? await db.glsFile.findFirst({ where: { id: fileId, stato: "IN_ARRIVO", sha256: x.sha256, caricatoDaId: utente.id }, select: { id: true } }) : null;
  if (!riga) throw new Error("Il caricamento di questo file è scaduto: trascinalo di nuovo.");
  await db.glsFileParte.upsert({ where: { fileId_n: { fileId: riga.id, n: x.n } }, create: { fileId: riga.id, n: x.n, dati: Buffer.from(x.dati) }, update: { dati: Buffer.from(x.dati) } });
  if (x.n < x.parti - 1) return { fileId: riga.id };
  const parti = await db.glsFileParte.findMany({ where: { fileId: riga.id }, orderBy: { n: "asc" }, select: { n: true, dati: true } });
  const scarta = async (frase: string) => { await db.glsFile.delete({ where: { id: riga.id } }).catch(() => null); return verdetto({ esito: "NON_RICONOSCIUTO", nome, frasi: [frase] }); };
  if (parti.length !== x.parti) return scarta("Il file non è arrivato tutto: trascinalo di nuovo.");
  let bytes: Uint8Array;
  try { bytes = gunzipSync(Buffer.concat(parti.map((p) => Buffer.from(p.dati))), { maxOutputLength: MAX_BYTE }); } catch { return scarta("Il file è arrivato rovinato: trascinalo di nuovo."); }
  if (sha(bytes) !== x.sha256 || bytes.length !== x.dimensione) return scarta("Il file è arrivato diverso da com'era partito: trascinalo di nuovo.");
  await db.glsFile.update({ where: { id: riga.id }, data: { size: parti.reduce((t, p) => t + p.dati.length, 0) } });
  return elaboraFileGls(bytes, nome, utente, riga.id);
}

/** L'originale di un file in archivio (solo il titolare: consegne e ritiri hanno nomi e indirizzi dei destinatari). */
export async function originaleGls(id: string): Promise<{ nome: string; bytes: Uint8Array } | null> {
  const f = await db.glsFile.findFirst({ where: { id, stato: { not: "IN_ARRIVO" } }, select: { nome: true, parti: { orderBy: { n: "asc" }, select: { dati: true } } } });
  if (!f?.parti.length) return null;
  return { nome: f.nome, bytes: gunzipSync(Buffer.concat(f.parti.map((p) => Buffer.from(p.dati)))) };
}

/**
 * Il titolare conferma un file «da verificare»: il sito lo rilegge dall'archivio e lo fa entrare nei numeri così com'è.
 * Un file che non si riesce proprio a leggere non si può confermare: va ricaricato quello giusto.
 */
export async function confermaFileGls(id: string): Promise<{ ok: true } | { ok: false; errore: string }> {
  const f = await db.glsFile.findFirst({ where: { id, stato: "DA_VERIFICARE" }, select: { id: true } });
  const o = f ? await originaleGls(f.id) : null;
  if (!f || !o) return { ok: false, errore: "Questo file non è più da verificare." };
  let l: Awaited<ReturnType<typeof leggiFileGls>>;
  try { l = await leggiFileGls(o.bytes); } catch { return { ok: false, errore: "Questo file non si riesce a leggere: non posso farlo entrare nei numeri. Va ricaricato il file giusto." }; }
  if (typeof l === "string") return { ok: false, errore: "Questo file non è di un tipo che entra nei numeri." };
  const letto = l;
  if (!letto.giorni.length) return { ok: false, errore: "Nel file non trovo il giorno: non posso farlo entrare nei numeri." };
  const persone = await personePerLog(letto);
  await db.$transaction(async (tx) => {
    const vecchi = await daSostituire(tx, letto, f.id);
    if (vecchi.length) await tx.glsFile.updateMany({ where: { id: { in: vecchi.map((v) => v.id) } }, data: { stato: "SOSTITUITO" } });
    await letto.scrivi(tx, f.id, persone);
    await tx.glsFile.update({ where: { id: f.id }, data: { stato: "VALIDO", dal: letto.dal, al: letto.al, giorni: letto.giorni, righe: letto.righe } });
  }, { timeout: 55_000, maxWait: 10_000 });
  return { ok: true };
}

/** Prima di caricare: per ogni file (dal suo sha256) dice se il sito ce l'ha già. Non scrive niente. */
export async function giaCaricatiGls(hash: string[]): Promise<string[]> {
  const h = [...new Set(hash.filter((x) => /^[0-9a-f]{64}$/.test(x)))].slice(0, 2000);
  if (!h.length) return [];
  const [a, b] = await Promise.all([
    db.glsFile.findMany({ where: { sha256: { in: h }, stato: { not: "IN_ARRIVO" } }, select: { sha256: true } }),
    db.mandatoFile.findMany({ where: { sha256: { in: h }, esito: "OK" }, select: { sha256: true } }),
  ]);
  return [...new Set([...a, ...b].map((x) => x.sha256))];
}

export type FileInArchivio = { id: string; mandato: boolean; nome: string; tipo: string; dal: string | null; al: string | null; stato: string; righe: number | null; frasi: string[]; caricatoDa: string | null; caricatoIl: Date };
export type StatoFileGls = {
  mese: string; giorni: ReturnType<typeof caselleDeiGiorni>; completi: number; mancanti: number;
  /** i file segnati a mano «non c'è» nel mese (solo quelli che non sono poi arrivati), con chi li ha segnati */
  segnati: { giorno: string; tipo: Casella; da: string | null }[];
  forecastFinoAl: string | null; mandatiFinoAl: string | null;
  daVerificare: FileInArchivio[]; recenti: FileInArchivio[]; inArchivio: number;
};

/** Quali caselle hanno il loro file tra due giorni, e quali sono state segnate «non c'è»: solo i giorni, niente dentro i file. */
async function leggiCaselle(da: string, a: string) {
  const [mandato, file, log, report, assenti] = await Promise.all([
    db.mandatoRiga.groupBy({ by: ["data"], where: { data: { gte: da, lte: a } } }),
    db.glsFile.findMany({ where: { stato: "VALIDO", tipo: { in: ["CONSEGNE", "RITIRI_ORARIO", "RITIRI_PANNELLO"] }, dal: { gte: da, lte: a } }, select: { tipo: true, dal: true } }),
    db.glsLogGiro.groupBy({ by: ["data"], where: { data: { gte: da, lte: a } } }),
    db.glsReportGiorno.findMany({ where: { data: { gte: da, lte: a }, OR: [{ giri_report: { gt: 0 } }, { tot_autisti: { gt: 0 } }] }, select: { data: true } }),
    db.glsFileAssente.findMany({ where: { giorno: { gte: da, lte: a } } }),
  ]);
  const presenti = Object.fromEntries(CASELLE.map((c) => [c, new Set<string>()])) as Record<Casella, Set<string>>;
  for (const r of mandato) presenti.MANDATO.add(r.data);
  for (const f of file) if (f.dal) presenti[f.tipo as Casella].add(f.dal);
  for (const r of log) presenti.LOG_GIORNALIERO.add(r.data);
  for (const r of report) presenti.REPORT_GIORNALIERO.add(r.data);
  return { presenti, conFile: new Set(CASELLE.flatMap((c) => [...presenti[c]])), assenti };
}
/** I festivi in cui GLS non esce (i semifestivi sì). */
export const festiviGls = (anno: number) => new Set(festiviAnno(anno).filter((f) => (f.station === "TUTTE" || f.station === "GLS") && !/semifestiv/i.test(f.descrizione)).map((f) => f.data));

/** Le caselle degli ultimi 7 giorni attesi, anche a cavallo di due mesi, per Da fare: le stesse regole della pagina, con meno letture. */
export async function ultimiFileGls(oggi: string): Promise<GiornoFile[]> {
  // tre settimane bastano sempre per sette giorni attesi, anche con i festivi di fine anno
  const { presenti, conFile, assenti } = await leggiCaselle(addGiorni(oggi, -21), oggi), anno = Number(oggi.slice(0, 4));
  return caselleDeiGiorni(ultimiGiorniAttesi(oggi, conFile, new Set([...festiviGls(anno - 1), ...festiviGls(anno)])), presenti, new Set(assenti.map((x) => chiaveAssente(x.giorno, x.tipo))));
}

/** I giorni attesi di un mese che non hanno il mandato (e che nessuno ha segnato «non c'è»), per i passi del mese di GLS: la stessa regola di File GLS. */
export async function giorniSenzaMandato(mese: string, oggi: string): Promise<string[]> {
  const { presenti, conFile, assenti } = await leggiCaselle(`${mese}-01`, `${mese}-31`);
  const giorni = caselleDeiGiorni(giorniAttesi(mese, oggi, conFile, festiviGls(Number(mese.slice(0, 4)))), presenti, new Set(assenti.map((x) => chiaveAssente(x.giorno, x.tipo))));
  return giorni.filter((g) => g.manca.includes("MANDATO")).map((g) => g.giorno);
}

/** Le caselle di tutti i giorni attesi dal giorno da cui i file di GLS si contano (o da `da`, se è dopo) fino a ieri, per il registro di completezza. */
export async function fileGlsDal(da: string, oggi: string): Promise<{ giorni: GiornoFile[]; festivi: Set<string> }> {
  const dal = da > DA_QUANDO_GLS ? da : DA_QUANDO_GLS, anno = Number(oggi.slice(0, 4));
  // anche l'anno dopo: a fine dicembre la scadenza cade a gennaio
  const festivi = new Set([anno - 1, anno, anno + 1].flatMap((a) => [...festiviGls(a)]));
  const { presenti, conFile, assenti } = await leggiCaselle(dal, oggi);
  const attesi = mesiTra(dal.slice(0, 7), oggi.slice(0, 7)).flatMap((m) => giorniAttesi(m, oggi, conFile, festivi));
  return { giorni: caselleDeiGiorni(attesi, presenti, new Set(assenti.map((x) => chiaveAssente(x.giorno, x.tipo)))), festivi };
}

/** Cosa c'è e cosa manca nel mese, giorno per giorno, e gli ultimi file arrivati. `oggi` = AAAA-MM-GG a Roma. */
export async function statoFileGls(mese: string, oggi: string): Promise<StatoFileGls> {
  const [{ presenti, conFile, assenti }, fc, ultimoMandato, recentiGls, recentiMandati, daVer, quanti] = await Promise.all([
    leggiCaselle(`${mese}-01`, `${mese}-31`),
    db.glsForecastGiorno.aggregate({ _max: { data: true } }),
    db.mandatoRiga.aggregate({ _max: { data: true } }),
    db.glsFile.findMany({ where: { stato: { not: "IN_ARRIVO" } }, orderBy: { caricatoIl: "desc" }, take: 40, select: { id: true, nome: true, tipo: true, dal: true, al: true, stato: true, righe: true, dettaglio: true, caricatoDa: true, caricatoIl: true } }),
    db.mandatoFile.findMany({ orderBy: { caricatoIl: "desc" }, take: 15, select: { id: true, nomeFile: true, periodoDal: true, periodoAl: true, esito: true, dettaglio: true, caricatoDa: true, caricatoIl: true } }),
    db.glsFile.findMany({ where: { stato: "DA_VERIFICARE" }, orderBy: { caricatoIl: "desc" }, take: 50, select: { id: true, nome: true, tipo: true, dal: true, al: true, stato: true, righe: true, dettaglio: true, caricatoDa: true, caricatoIl: true } }),
    db.glsFile.count({ where: { stato: { not: "IN_ARRIVO" } } }),
  ]);
  const giorni = caselleDeiGiorni(giorniAttesi(mese, oggi, conFile, festiviGls(Number(mese.slice(0, 4)))), presenti, new Set(assenti.map((x) => chiaveAssente(x.giorno, x.tipo))));
  const chi = new Map(assenti.map((x) => [chiaveAssente(x.giorno, x.tipo), x.segnatoDa]));
  const frasiDi = (d: unknown): string[] => { const x = d as { falliti?: string[]; note?: string[] } | null; return [...(x?.falliti ?? []), ...(x?.note ?? [])]; };
  const daGls = (f: (typeof recentiGls)[number]): FileInArchivio => ({ id: f.id, mandato: false, nome: f.nome, tipo: f.tipo, dal: f.dal, al: f.al, stato: f.stato, righe: f.righe, frasi: frasiDi(f.dettaglio), caricatoDa: f.caricatoDa, caricatoIl: f.caricatoIl });
  const recenti = [...recentiGls.map(daGls), ...recentiMandati.map((f): FileInArchivio => ({ id: f.id, mandato: true, nome: f.nomeFile, tipo: "MANDATO", dal: f.periodoDal || null, al: f.periodoAl || null, stato: f.esito === "OK" ? "VALIDO" : "NON_ENTRATO", righe: null, frasi: f.esito === "OK" ? [] : f.dettaglio.split("\n").slice(0, 3), caricatoDa: f.caricatoDa, caricatoIl: f.caricatoIl }))]
    .sort((x, y) => y.caricatoIl.getTime() - x.caricatoIl.getTime()).slice(0, 40);
  return {
    mese, giorni, completi: giorni.filter((g) => !g.manca.length).length, mancanti: giorni.reduce((t, g) => t + g.manca.length, 0),
    segnati: giorni.flatMap((g) => g.nonCe.map((tipo) => ({ giorno: g.giorno, tipo, da: chi.get(chiaveAssente(g.giorno, tipo)) ?? null }))).reverse(),
    forecastFinoAl: fc._max.data ?? null, mandatiFinoAl: ultimoMandato._max.data ?? null,
    daVerificare: daVer.map(daGls), recenti, inArchivio: quanti,
  };
}

export { lunga };

/**
 * Segna (o toglie) «questo file non c'è» per un giorno: il giorno non risulta più incompleto per quei file. Non tocca nessun
 * file e nessun numero; se il file poi arriva, vale il file. Chi carica i file può farlo; ogni volta resta nel registro.
 */
export async function segnaAssentiGls(giorno: string, tipi: string[], assente: boolean, user: SessionUser, oggi: string): Promise<{ ok: true } | { ok: false; errore: string }> {
  const errore = erroreAssente(giorno, tipi, oggi);
  if (errore) return { ok: false, errore };
  if (assente) await db.glsFileAssente.createMany({ data: tipi.map((tipo) => ({ giorno, tipo, segnatoDa: user.name })), skipDuplicates: true });
  else await db.glsFileAssente.deleteMany({ where: { giorno, tipo: { in: tipi } } });
  await audit({ userId: user.id, action: "gls.file.assente", entity: "GlsFileAssente", entityId: giorno, meta: { giorno, tipi, assente } });
  return { ok: true };
}
