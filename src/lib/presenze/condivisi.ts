/**
 * Sincronizza l'archivio del browser con i file Presenze condivisi sul sito:
 * scarica quelli caricati da altri PC, manda al sito quelli che ha solo questo PC,
 * toglie quelli che qualcuno ha tolto dal sito. Scarica solo ciò che manca.
 */
import { caricaParteCondivisa, elencoCondivisi, togliCondiviso } from "./condivisiServer";
import { eliminaFile, salvaFile, tuttiIFile } from "./archivioLocale";
import { sha256, type FileLocale } from "./riconosci";
import { daCondividere, dividi, unisci } from "@/domain/presenze/condivisi";
import { comprimi, comprimibile, decomprimi } from "@/lib/compressione";

export type SulSito = { hash: string; nome: string; caricatoDa: string; caricatoIl: string; scadeIl: string };
export type EsitoSync = { scaricati: number; caricati: number; tolti: number; sito: SulSito[]; errore?: string };

const vuoto = (errore: string): EsitoSync => ({ scaricati: 0, caricati: 0, tolti: 0, sito: [], errore });
const schede = (file: { hash: string; nome: string; caricatoDa: string; caricatoIl: string; scadeIl: string }[]): SulSito[] =>
  file.map(({ hash, nome, caricatoDa, caricatoIl, scadeIl }) => ({ hash, nome, caricatoDa, caricatoIl, scadeIl }));


let ultima = 0;
let ultimoEsito: EsitoSync | null = null;
let inCorso: Promise<EsitoSync> | null = null;

/** Al massimo una volta al minuto, salvo `forza` (dopo un caricamento). Non lancia mai errori: li mette in `errore`. */
/** Cosa scaricare: solo un tipo di file e solo quelli che hanno almeno uno di questi mesi (es. i tracking del fine mese). */
export type SoloCondivisi = { kind?: string; mesi?: string[] };

export function sincronizzaCondivisi(opts: { forza?: boolean; progress?: (msg: string) => void; solo?: SoloCondivisi } = {}): Promise<EsitoSync> {
  if (inCorso) return inCorso;
  // un risultato in memoria vale solo per una sincronizzazione completa
  if (!opts.forza && !opts.solo && ultimoEsito && Date.now() - ultima < 60_000) return Promise.resolve(ultimoEsito);
  if (opts.solo) {
    inCorso = esegui(opts.progress, opts.solo)
      .catch((e): EsitoSync => vuoto(e instanceof Error ? e.message : "sincronizzazione non riuscita"))
      .then((r) => { inCorso = null; return r; });
    return inCorso;
  }
  inCorso = esegui(opts.progress)
    .catch((e): EsitoSync => vuoto(e instanceof Error ? e.message : "sincronizzazione non riuscita"))
    .then((r) => { ultima = Date.now(); ultimoEsito = r; inCorso = null; return r; });
  return inCorso;
}

async function esegui(progress?: (msg: string) => void, solo?: SoloCondivisi): Promise<EsitoSync> {
  if (typeof indexedDB === "undefined" || !comprimibile()) return vuoto("questo browser non può tenere l'archivio condiviso");
  const sito = await elencoCondivisi();
  const locali = await tuttiIFile();
  const qui = new Set(locali.map((f) => f.hash));
  const tolti = new Set(sito.tolti);
  const esito: EsitoSync = { scaricati: 0, caricati: 0, tolti: 0, sito: schede(sito.file) };

  for (const f of locali.filter((x) => tolti.has(x.hash))) { await eliminaFile(f.hash); esito.tolti++; }

  const mancanti = sito.file.filter((f) => !qui.has(f.hash) && (!solo?.kind || f.kind === solo.kind) && (!solo?.mesi || f.mesi.some((m) => solo.mesi!.includes(m))));
  for (const [i, f] of mancanti.entries()) {
    progress?.(`Scarico dal sito ${i + 1}/${mancanti.length}: ${f.nome}`);
    try {
      const parti: Uint8Array[] = [];
      for (let n = 0; n < f.parti; n++) {
        const r = await fetch(`/api/presenze/condivisi/${f.hash}/${n}`, { cache: "no-store" });
        if (!r.ok) throw new Error(`parte ${n + 1}: ${r.status}`);
        parti.push(new Uint8Array(await r.arrayBuffer()));
      }
      const dati = await decomprimi(unisci(parti));
      const meta = f.meta as Omit<FileLocale, "buffer" | "flexRows">;
      const loc: FileLocale = { ...meta, hash: f.hash, nome: f.nome, caricatoIl: f.caricatoIl };
      if (f.formato === "FILE") {
        const buf = dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength) as ArrayBuffer;
        if ((await sha256(buf)) !== f.hash) throw new Error("file arrivato rovinato");
        loc.buffer = buf;
      } else {
        loc.flexRows = JSON.parse(new TextDecoder().decode(dati));
      }
      await salvaFile(loc);
      esito.scaricati++;
    } catch (e) {
      esito.errore = `${f.nome}: ${e instanceof Error ? e.message : "non scaricato"}`;
    }
  }

  if (sito.puoCaricare) {
    const ora = new Date();
    const sulSito = new Set(sito.file.map((f) => f.hash));
    const daMandare = locali.filter((f) => !sulSito.has(f.hash) && !tolti.has(f.hash) && daCondividere(f.mesi, ora) && (f.buffer || f.flexRows));
    for (const [i, f] of daMandare.entries()) {
      progress?.(`Metto sul sito ${i + 1}/${daMandare.length}: ${f.nome}`);
      try {
        if (await manda(f)) esito.caricati++;
      } catch (e) {
        esito.errore = `${f.nome}: ${e instanceof Error ? e.message : "non mandato al sito"}`;
      }
    }
    if (esito.caricati) esito.sito = schede((await elencoCondivisi()).file);
  }
  return esito;
}

/** Comprime, divide e manda un file. True se ora è sul sito. */
async function manda(f: FileLocale): Promise<boolean> {
  const { buffer, flexRows, ...meta } = f;
  const grezzo = buffer ? new Uint8Array(buffer) : new TextEncoder().encode(JSON.stringify(flexRows ?? []));
  const compresso = await comprimi(grezzo);
  const parti = dividi(compresso);
  const testata = JSON.stringify({
    hash: f.hash, nome: f.nome, kind: f.kind, station: f.station ?? null, tipo: f.tipo ?? null, mesi: f.mesi,
    formato: buffer ? "FILE" : "RIGHE", parti: parti.length, size: compresso.length, meta,
  });
  for (const [n, p] of parti.entries()) {
    const fd = new FormData();
    fd.set("testata", testata);
    fd.set("n", String(n));
    fd.set("dati", new Blob([p as BlobPart]));
    const r = await caricaParteCondivisa(fd);
    if (r.stato === "tolto") return false;
    if (r.stato === "gia" || r.stato === "completo") return true;
  }
  return true;
}

/** Toglie un file da questo PC e dal sito (se chi lo toglie può farlo). */
export async function togliFile(hash: string, anche: { sito: boolean }): Promise<void> {
  if (anche.sito) await togliCondiviso(hash);
  await eliminaFile(hash);
}
