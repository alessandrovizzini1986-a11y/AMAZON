import "server-only";
import { gunzipSync } from "node:zlib";
import { cache } from "react";
import { db } from "@/lib/db";
import { conBolla, contestazioni, lettera, type Contestazione } from "@/domain/gls/contestaPenali";
import { entroIl, nonTornano, type Prova } from "@/domain/gls/penali";
import { righeCoperte, decodificaGls } from "@/domain/gls/lettoriTxt";
import { SOCIETA_NOSTRA } from "@/domain/gls/rotte";
import { originaleGls } from "./file";
import { pezziPenali } from "./penali";
import { faiPacchetto, excelPenali, testoEstratti, type Estratto } from "./pacchettoPenali";

/** Le penali di GLS da contestare, ognuna con la sua prova e il testo pronto (regole in `src/domain/gls/contestaPenali.ts`). */
export const datiContestazioni = cache(async (letti?: Awaited<ReturnType<typeof pezziPenali>>): Promise<{ xs: Contestazione[]; societa: string; /** penali con il numero non ancora cercato in tutte le stampe: non si sa se tornano, e si dice. Il giorno è l'ultimo per contestarle */ senzaProva: string[]; /** gli stessi numeri */ nonCercate: string[] }> => {
  const { pezzi, trovate } = letti ?? (await pezziPenali()), guardare = nonTornano(pezzi), chiavi = new Set(guardare.map((x) => x.chiave));
  const righe = new Map(trovate.filter((t) => chiavi.has(t.chiave)).map((t) => [t.chiave, (t.righe ?? []) as unknown as Prova[]]));
  const cercate = new Set(trovate.filter((t) => t.righe !== null).map((t) => t.chiave));
  const mandati = [...new Set(guardare.flatMap((x) => x.sanzione.fileId ?? []))], stampe = [...new Set([...righe.values()].flat().map((r) => r.file))];
  const [m, g, soc] = await Promise.all([
    db.mandatoFile.findMany({ where: { id: { in: mandati } }, select: { id: true, nomeFile: true } }), db.glsFile.findMany({ where: { id: { in: stampe } }, select: { id: true, nome: true } }),
    db.mandatoSocieta.findFirst({ where: { societaCod: SOCIETA_NOSTRA }, orderBy: { fileId: "desc" }, select: { societaNome: true } }),
  ]);
  const xs = contestazioni(guardare, pezzi, righe, new Map([...m.map((x) => [x.id, x.nomeFile] as const), ...g.map((x) => [x.id, x.nome] as const)]));
  return { xs, senzaProva: pezzi.filter((p) => p.chiave && !cercate.has(p.chiave)).map((p) => entroIl(p.mandato)), nonCercate: pezzi.flatMap((p) => (p.chiave && !cercate.has(p.chiave) ? [p.chiave] : [])), societa: soc?.societaNome.trim() ?? "La nostra società" };
});

/** Un file dell'archivio che non si apre: il pacchetto non parte senza la sua prova. */
export class FileNonAperto extends Error { constructor(nome: string) { super(`Non riesco ad aprire «${nome || "un file"}» dall'archivio: riprova tra poco.`); } }
/** Le righe vere dei file: quella del mandato com'è, quelle delle stampe con i dati delle persone coperti. */
async function estratti(xs: readonly Contestazione[]): Promise<Estratto[]> {
  const testi = new Map<string, Promise<string[] | null>>(), stampe = new Map<string, Promise<Uint8Array | null>>();
  const mandato = (id: string) => { if (!testi.has(id)) testi.set(id, db.mandatoFileTesto.findUnique({ where: { fileId: id } }).then((t) => (t ? decodificaGls(new Uint8Array(gunzipSync(Buffer.from(t.gzip)))).testo.split(/\r\n|\n|\r/) : null))); return testi.get(id)!; };
  const stampa = (id: string) => { if (!stampe.has(id)) stampe.set(id, originaleGls(id).then((o) => o?.bytes ?? null)); return stampe.get(id)!; };
  return Promise.all(xs.map(async (x): Promise<Estratto> => {
    const quali = [...new Set([x.tipo === "doppia" ? x.origine.altraRiga : null, x.origine.riga].filter((n): n is number => !!n))].sort((a, b) => a - b);
    const righe = x.origine.fileId ? await mandato(x.origine.fileId).catch(() => null) : null;
    // le righe devono parlare proprio di quel numero: altrimenti la numerazione non è quella del file
    if (!righe || !quali.length || quali.some((n) => !righe[n - 1]?.includes(x.numero.slice(3)))) throw new FileNonAperto(x.origine.file);
    return {
      id: x.id, mandato: { file: x.origine.file, righe: quali.map((n) => ({ riga: n, testo: righe[n - 1].replace(/\f/g, "").trimEnd() })) },
      stampe: await Promise.all(x.prove.map(async (p) => {
        const b = await stampa(p.file).catch(() => null), r = b ? righeCoperte(b, p.stampa.includes("Ritiri") ? "RITIRI_ORARIO" : "CONSEGNE", [p.riga]) : [];
        if (!r[0]?.testo.includes(x.numero.slice(3))) throw new FileNonAperto(p.nome);
        return { file: p.nome, stampa: p.stampa, giorno: p.giorno, pda: p.pda, righe: r };
      })),
    };
  }));
}

/** Le penali scelte, prima quelle in tempo come nella lettera. `bolle` = di queste il titolare ha la bolla firmata. */
async function scelte(ids: readonly string[], bolle: readonly string[], oggi: string) {
  const { xs, societa } = await datiContestazioni();
  return { societa, xs: xs.filter((x) => ids.includes(x.id)).map((x) => (bolle.includes(x.id) ? conBolla(x) : x)).sort((a, b) => Number(b.entro >= oggi) - Number(a.entro >= oggi)) };
}
/** Le righe dei file di una penale, da leggere in pagina. null = quella penale non c'è più. */
export async function righePenale(id: string, oggi: string): Promise<string | null> {
  const { xs } = await scelte([id], [], oggi);
  return xs.length ? testoEstratti(xs, await estratti(xs), true) : null;
}
/** Il pacchetto da allegare alla PEC (zip) o il solo Excel. `ids` = le penali scelte; null = nessuna di quelle chieste esiste. */
export async function pacchettoPenali(ids: readonly string[], bolle: readonly string[], formato: "zip" | "xlsx", oggi: string): Promise<{ nome: string; tipo: string; dati: Uint8Array; quante: number } | null> {
  const { xs, societa } = await scelte(ids, bolle, oggi);
  if (!xs.length) return null;
  const giorno = oggi.split("-").reverse().join("-"), excel = await excelPenali(xs, oggi);
  if (formato === "xlsx") return { nome: `Penali GLS E3 da contestare ${giorno}.xlsx`, tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", dati: excel, quante: xs.length };
  return { nome: `Contestazione penali GLS E3 ${giorno}.zip`, tipo: "application/zip", dati: await faiPacchetto(xs, lettera(xs, oggi, societa), societa, oggi, excel, await estratti(xs)), quante: xs.length };
}
