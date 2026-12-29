/**
 * Sincronizza l'archivio del browser con i file Presenze condivisi sul sito:
 * scarica quelli caricati da altri PC, manda al sito quelli che ha solo questo PC,
 * toglie quelli che qualcuno ha tolto dal sito. Scarica solo ciò che manca.
 */
import { caricaParteCondivisa, elencoCondivisi, togliCondiviso } from "./condivisiServer";
import { eliminaFile, salvaFile, tuttiIFile } from "./archivioLocale";
import { sha256, type FileLocale } from "./riconosci";
import { daCondividere, dividi, unisci } from "@/domain/presenze/condivisi";
import { fileDiOperations } from "@/domain/presenze/operations";
import { comprimi, comprimibile, decomprimi } from "@/lib/compressione";

export type SulSito = { hash: string; nome: string; caricatoDa: string; caricatoIl: string; scadeIl: string };
export type EsitoSync = { scaricati: number; caricati: number; tolti: number; sito: SulSito[]; errore?: string; /** file appena trascinati che il sito non ha preso (tolti a mano dall'ufficio): nomi */ rifiutati?: string[]; /** chi è entrato può mettere file sul sito (assente = il sito non ha risposto) */ puoCaricare?: boolean; /** il sito non si è letto, o un suo file non si è scaricato: quello che manca su questo PC può esserci di là */ nonLetti?: boolean };

const vuoto = (errore: string): EsitoSync => ({ scaricati: 0, caricati: 0, tolti: 0, sito: [], errore, nonLetti: true });
const schede = (file: { hash: string; nome: string; caricatoDa: string; caricatoIl: string; scadeIl: string }[]): SulSito[] =>
  file.map(({ hash, nome, caricatoDa, caricatoIl, scadeIl }) => ({ hash, nome, caricatoDa, caricatoIl, scadeIl }));


let ultima = 0;
let ultimoEsito: EsitoSync | null = null;
let inCorso: Promise<EsitoSync> | null = null;

const NON_LETTO = "Non riesco a leggere i file del sito: vedi solo quelli di questo computer.";
/** Al massimo una volta al minuto, salvo `forza` (dopo un caricamento). Non lancia mai errori: li mette in `errore`, una frase intera da mostrare così com'è. */
/** Cosa scaricare: solo un tipo di file e solo quelli che hanno almeno uno di questi mesi (es. i tracking del fine mese). */
export type SoloCondivisi = { kind?: string; mesi?: string[] };

export async function sincronizzaCondivisi(opts: { forza?: boolean; progress?: (msg: string) => void; solo?: SoloCondivisi; /** impronte dei file appena trascinati dall'utente: vanno mandati anche se il sito li aveva segnati sostituiti */ appena?: string[]; /** l'utente ha premuto «Caricalo lo stesso»: i file in `appena` tornano anche se erano stati tolti a mano */ rimetti?: boolean } = {}): Promise<EsitoSync> {
  // una sincronizzazione già partita (la fa l'apertura della pagina) non sa dei file appena trascinati: si aspetta che
  // finisca e se ne fa una nuova, altrimenti quei file resterebbero fuori senza che nessuno lo dica
  if (opts.appena?.length) while (inCorso) await inCorso;
  if (inCorso) return inCorso;
  // un risultato in memoria vale solo per una sincronizzazione completa
  if (!opts.forza && !opts.solo && ultimoEsito && Date.now() - ultima < 60_000) return ultimoEsito;
  if (opts.solo) {
    inCorso = esegui(opts.progress, opts.solo, opts.appena, opts.rimetti)
      .catch((): EsitoSync => vuoto(NON_LETTO))
      .then((r) => { inCorso = null; return r; });
    return inCorso;
  }
  inCorso = esegui(opts.progress, undefined, opts.appena, opts.rimetti)
    .catch((): EsitoSync => vuoto(NON_LETTO))
    .then((r) => { ultima = Date.now(); ultimoEsito = r; inCorso = null; return r; });
  return inCorso;
}

async function esegui(progress?: (msg: string) => void, solo?: SoloCondivisi, appena: string[] = [], rimetti = false): Promise<EsitoSync> {
  if (typeof indexedDB === "undefined" || !comprimibile()) return vuoto("Questo browser non può tenere i file del sito: usa Chrome o Edge aggiornati.");
  const inizio = new Date().toISOString();
  const sito = await elencoCondivisi();
  const locali = await tuttiIFile();
  const qui = new Set(locali.map((f) => f.hash));
  const tolti = new Set(sito.tolti);
  // un file che l'utente ha appena trascinato non si butta perché «tolto»: si prova a rimandarlo, e decide il sito
  const freschi = new Set(appena);
  const esito: EsitoSync = { scaricati: 0, caricati: 0, tolti: 0, sito: schede(sito.file), puoCaricare: sito.puoCaricare };

  // …e nemmeno uno trascinato mentre questa sincronizzazione era già in corso: lo guarda quella dopo, che lo conosce
  for (const f of locali.filter((x) => tolti.has(x.hash) && !freschi.has(x.hash) && x.caricatoIl < inizio)) { await eliminaFile(f.hash); esito.tolti++; }

  const mancanti = sito.file.filter((f) => !qui.has(f.hash) && (!solo?.kind || f.kind === solo.kind) && (!solo?.mesi || f.mesi.some((m) => solo.mesi!.includes(m))));
  for (const [i, f] of mancanti.entries()) {
    progress?.(`Scarico dal sito ${i + 1}/${mancanti.length}: ${f.nome}`);
    try {
      const parti: Uint8Array[] = [];
      for (let n = 0; n < f.parti; n++) {
        const r = await fetch(`/api/presenze/condivisi/${f.hash}/${n}`, { cache: "no-store" });
        if (!r.ok) throw new Error(`non scaricato (${r.status})`);
        parti.push(new Uint8Array(await r.arrayBuffer()));
      }
      const dati = await decomprimi(unisci(parti));
      const meta = f.meta as Omit<FileLocale, "buffer" | "flexRows">;
      // tipo, station e mesi sono quelli che il sito ha controllato, non quelli scritti nella scheda del file
      const loc: FileLocale = { ...meta, kind: f.kind as FileLocale["kind"], station: (f.station ?? undefined) as FileLocale["station"], tipo: (f.tipo ?? undefined) as FileLocale["tipo"], mesi: f.mesi, hash: f.hash, nome: f.nome, caricatoIl: f.caricatoIl };
      if (f.formato === "FILE") {
        const buf = dati.buffer.slice(dati.byteOffset, dati.byteOffset + dati.byteLength) as ArrayBuffer;
        if ((await sha256(buf)) !== f.hash) throw new Error("file arrivato rovinato");
        loc.buffer = buf;
      } else {
        loc.flexRows = JSON.parse(new TextDecoder().decode(dati));
      }
      await salvaFile(loc);
      esito.scaricati++;
    } catch {
      esito.errore = `Non riesco a scaricare «${f.nome}». Ricarica la pagina; se succede ancora, trascinalo di nuovo qui.`;
      esito.nonLetti = true;
    }
  }

  if (sito.puoCaricare) {
    const ora = new Date();
    const sulSito = new Set(sito.file.map((f) => f.hash));
    // un operations manda solo i tracking e gli export Zucchetti delle sue station (gli altri file di questo PC, se ce ne sono, restano qui)
    const mio = (f: FileLocale) => !sito.soloStation || fileDiOperations(f, sito.soloStation);
    // dal più vecchio al più nuovo: tra due versioni dello stesso tracking mai mandate vale quella trascinata per ultima
    const daMandare = locali.filter((f) => !sulSito.has(f.hash) && (!tolti.has(f.hash) || freschi.has(f.hash)) && daCondividere(f.mesi, ora) && (f.buffer || f.flexRows) && mio(f))
      .sort((a, b) => a.caricatoIl.localeCompare(b.caricatoIl));
    for (const [i, f] of daMandare.entries()) {
      progress?.(`Metto sul sito ${i + 1}/${daMandare.length}: ${f.nome}`);
      try {
        if (await manda(f, rimetti && freschi.has(f.hash))) esito.caricati++;
        // il sito non lo vuole (tolto a mano dall'ufficio): via da questo PC, e chi l'ha trascinato lo deve sapere
        else { await eliminaFile(f.hash); esito.tolti++; (esito.rifiutati ??= []).push(f.nome); }
      } catch {
        // l'invio può essere arrivato anche se la risposta no: non si dice «non mandato»
        esito.errore = `Non so se «${f.nome}» è arrivato sul sito. Ricarica la pagina: se manca, ci riprova da solo.`;
      }
    }
    if (esito.caricati) {
      const dopo = await elencoCondivisi();
      esito.sito = schede(dopo.file);
      // un tracking appena mandato può aver preso il posto di altri (stessa station, tipo e mesi): via anche da questo PC
      for (const h of dopo.tolti) if (qui.has(h) && !tolti.has(h)) { await eliminaFile(h); esito.tolti++; }
    }
  }
  return esito;
}

/** Comprime, divide e manda un file. True se ora è sul sito. */
async function manda(f: FileLocale, rimetti = false): Promise<boolean> {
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
    if (rimetti) fd.set("rimetti", "1");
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
