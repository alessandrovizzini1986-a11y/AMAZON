import "server-only";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { db } from "@/lib/db";
import { FRASE_PIN, MAX_FILE, PEZZO, eCategoria, erroreFile, haStatoParco, ordinaFile, stessoNome } from "@/domain/gls/tariffa";

/**
 * La pagina «Tariffa» di GLS: file e appunti della trattativa (docs/gls/PROMPT_tariffa.md). Solo il titolare: chi chiama ha già
 * passato `requireSuperAdmin`. Il sito non legge questi file e non fa conti: li tiene e li ridà identici.
 */
const PARTI_MAX = Math.ceil(MAX_FILE / PEZZO) + 2;

export async function datiTariffa() {
  const [file, note] = await Promise.all([
    db.tariffaFile.findMany({ where: { pronto: true }, select: { id: true, nome: true, categoria: true, nota: true, dimensione: true, caricatoIl: true, caricatoDa: true, sostituitoIl: true, toltoIl: true } }),
    db.tariffaNota.findMany({ where: { toltaIl: null }, orderBy: [{ ordine: "asc" }, { scrittaIl: "asc" }] }),
  ]);
  return { ...ordinaFile(file), note };
}

/** I fogli di un Excel e i file di uno zip: serve solo a riconoscere lo Stato parco. Un file che non si apre non è uno zip. */
async function contieneStatoParco(bytes: Uint8Array): Promise<boolean> {
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) return false;
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes).catch(() => null);
  if (!zip) return false;
  const nomi = Object.keys(zip.files), libro = await zip.file("xl/workbook.xml")?.async("string");
  const fogli = libro ? [...libro.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1]) : [];
  if (haStatoParco(fogli, libro ? [] : nomi)) return true;
  // dentro uno zip il file può avere un altro nome: si guardano i fogli di ogni Excel
  if (!libro) for (const x of nomi.filter((f) => /\.xls[xm]$/i.test(f)).slice(0, 60)) if (await contieneStatoParco(await zip.file(x)!.async("uint8array"))) return true;
  return false;
}

export type EsitoTariffa = { fileId: string } | { ok: true; frase: string } | { ok: false; frase: string };
export async function riceviParteTariffa(x: { fileId: string | null; sha256: string; nome: string; categoria: string; nota: string; dimensione: number; n: number; parti: number; dati: Uint8Array }, chi: string): Promise<EsitoTariffa> {
  if (!/^[0-9a-f]{64}$/.test(x.sha256) || !Number.isInteger(x.n) || !Number.isInteger(x.parti) || x.parti < 1 || x.parti > PARTI_MAX || x.n < 0 || x.n >= x.parti || !x.dati.length || !eCategoria(x.categoria)) return { ok: false, frase: "Il file non è arrivato bene: trascinalo di nuovo." };
  const nome = x.nome.replace(/[\u0000-\u001f/\\]/g, " ").trim().slice(0, 200), no = erroreFile(nome, x.dimensione);
  if (no) return { ok: false, frase: no };
  let fileId = x.fileId;
  if (x.n === 0) {
    const gia = await db.tariffaFile.findFirst({ where: { sha256: x.sha256, pronto: true, toltoIl: null, sostituitoIl: null }, select: { nome: true } });
    if (gia) return { ok: true, frase: gia.nome === nome ? "C'era già: è lo stesso identico file." : `C'era già, con il nome «${gia.nome}».` };
    // un invio rimasto a metà si butta: non era ancora un file dell'archivio
    await db.tariffaFile.deleteMany({ where: { pronto: false, OR: [{ sha256: x.sha256 }, { caricatoIl: { lt: new Date(Date.now() - 864e5) } }] } });
    fileId = (await db.tariffaFile.create({ data: { sha256: x.sha256, nome, categoria: x.categoria, nota: x.nota.trim().slice(0, 400), dimensione: x.dimensione, caricatoDa: chi }, select: { id: true } })).id;
  }
  const riga = fileId ? await db.tariffaFile.findFirst({ where: { id: fileId, pronto: false, sha256: x.sha256 }, select: { id: true } }) : null;
  if (!riga) return { ok: false, frase: "Il caricamento è scaduto: trascina di nuovo il file." };
  await db.tariffaFileParte.upsert({ where: { fileId_n: { fileId: riga.id, n: x.n } }, create: { fileId: riga.id, n: x.n, dati: Buffer.from(x.dati) }, update: { dati: Buffer.from(x.dati) } });
  if (x.n < x.parti - 1) return { fileId: riga.id };

  const scarta = async (frase: string): Promise<EsitoTariffa> => { await db.tariffaFile.delete({ where: { id: riga.id } }).catch(() => null); return { ok: false, frase }; };
  const parti = await db.tariffaFileParte.findMany({ where: { fileId: riga.id }, orderBy: { n: "asc" }, select: { dati: true } });
  if (parti.length !== x.parti) return scarta("Il file non è arrivato tutto: trascinalo di nuovo.");
  let bytes: Uint8Array;
  try { bytes = gunzipSync(Buffer.concat(parti.map((p) => Buffer.from(p.dati))), { maxOutputLength: MAX_FILE }); } catch { return scarta("Il file è arrivato rovinato: trascinalo di nuovo."); }
  if (bytes.length !== x.dimensione || createHash("sha256").update(bytes).digest("hex") !== x.sha256) return scarta("Il file è arrivato diverso da com'era partito: trascinalo di nuovo.");
  if (await contieneStatoParco(bytes)) return scarta(FRASE_PIN);
  const altri = await db.tariffaFile.findMany({ where: { pronto: true, sostituitoIl: null, toltoIl: null }, select: { id: true, nome: true, nota: true } });
  const prima = altri.filter((a) => stessoNome(a.nome, nome));
  await db.$transaction([
    db.tariffaFile.updateMany({ where: { id: { in: prima.map((p) => p.id) } }, data: { sostituitoIl: new Date() } }),
    // chi non riscrive a cosa serve tiene la spiegazione della versione di prima
    db.tariffaFile.update({ where: { id: riga.id }, data: { pronto: true, ...(x.nota.trim() || !prima.length ? {} : { nota: prima[0].nota }) } }),
  ]);
  return { ok: true, frase: prima.length ? "Salvato come versione nuova. Quella di prima resta qui sotto." : "Salvato." };
}

export const fileTariffa = (id: string) => db.tariffaFile.findFirst({ where: { id, pronto: true }, select: { id: true, nome: true, dimensione: true, _count: { select: { parti: true } } } });
/** I byte dell'originale, un pezzo alla volta: una risposta intera oltre i 4,5 MB il sito non la può dare. */
export function corpoTariffa(id: string, parti: number): ReadableStream<Uint8Array> {
  let k = 0;
  const gz = new ReadableStream<Uint8Array>({
    async pull(c) {
      if (k >= parti) return c.close();
      const p = await db.tariffaFileParte.findUnique({ where: { fileId_n: { fileId: id, n: k++ } }, select: { dati: true } });
      if (!p) return c.error(new Error("Manca un pezzo del file"));
      c.enqueue(new Uint8Array(p.dati));
    },
  });
  return gz.pipeThrough(new DecompressionStream("gzip") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
}
