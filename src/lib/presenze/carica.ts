/**
 * Dati per i controlli, presi dall'archivio locale (IndexedDB) e letti nel
 * browser. Gli Excel già letti restano in memoria per la sessione.
 */
import type { SheetGrid } from "@/domain/presenze/grid";
import type { FlexRow } from "@/domain/presenze/flex";
import type { Station } from "@/domain/presenze/regole";
import type { TrackingInput } from "@/domain/presenze/controlloSettimanale";
import { tuttiIFile } from "./archivioLocale";
import { workbookToGrids } from "./excelGrid";
import { leggiLavoratori, ultimoGiornoCompilato } from "@/domain/presenze/lavoratori";
import { avvisiIntestazione, findTrackingSheet } from "@/domain/presenze/tracking";
import type { FileLocale } from "./riconosci";

const cache = new Map<string, Promise<SheetGrid[]>>();
const grids = (f: FileLocale) => {
  if (!cache.has(f.hash)) cache.set(f.hash, workbookToGrids(f.buffer!));
  return cache.get(f.hash)!;
};

/** L'ultimo invio al sito dei giorni del tracking: chi vuole leggere il confronto con i certificati lo aspetta. */
let invioGiorni: Promise<void> = Promise.resolve();
export const giorniMandati = () => invioGiorni;

export type DatiMese = {
  tracking: TrackingInput[];
  zucchetti: { station: Station; sheets: SheetGrid[]; fileName: string }[];
  flex: FlexRow[];
  avvisi: string[];
};

/** Mese scritto in testa al nome del file ("11_Tracking…" → 11), o null. */
export const prefissoMese = (nome: string): number | null => { const m = /^(\d{2})_/.exec(nome); const n = m ? Number(m[1]) : 0; return n >= 1 && n <= 12 ? n : null; };

/**
 * Tracking e Zucchetti che coprono il mese (AAAA-MM), CSV Amazon tutti (deduplicati).
 * `soloLettura` = legge soltanto l'archivio di questo PC: non si collega al sito, non manda file né giorni del tracking e non
 * chiede i pacchi del portale. È per chi guarda e basta (l'esercizio dei Corsi); i controlli non la usano.
 */
export async function caricaDatiMese(mese: string, progress?: (msg: string) => void, solo?: import("./condivisi").SoloCondivisi, { soloLettura = false }: { soloLettura?: boolean } = {}): Promise<DatiMese> {
  // prima prende dal sito i file caricati da altri PC (e manda quelli che ha solo questo)
  // import al momento: questo modulo si usa anche nei test, dove le azioni del server non si caricano
  const sync = soloLettura ? null : await (await import("./condivisi")).sincronizzaCondivisi({ progress, solo });
  const files = await tuttiIFile();
  const avvisi: string[] = [];
  if (sync?.errore) avvisi.push(`File condivisi sul sito: ${sync.errore}. Il controllo usa i file di questo PC.`);
  const recenti = (a: FileLocale, b: FileLocale) => b.caricatoIl.localeCompare(a.caricatoIl);
  const tracking: TrackingInput[] = [];
  const sicLetti: FileLocale[] = [];
  const visti = new Set<string>();
  // Tra più file della stessa station e tipo vince quello il cui nome inizia con il mese chiesto ("11_Tracking…" per novembre),
  // poi quello che copre meno mesi, poi il più recente: un tracking di un altro mese non deve mai passare davanti a quello giusto.
  // i file con tutti i mesi dell'anno in fogli diversi (nome mai cambiato, es. "08_Tracking…" con dentro ottobre) non si giudicano dal nome
  const delMese = (f: FileLocale) => { const p = prefissoMese(f.nome); return p === Number(mese.slice(5)) ? 0 : p === null || f.mesi.length >= 3 ? 1 : 2; };
  const trk = files.filter((f) => f.kind === "TRACKING" && f.mesi.includes(mese)).sort((a, b) => delMese(a) - delMese(b) || recenti(a, b));
  // più versioni dello stesso tracking (stessa station, tipo e priorità di nome): vince quella compilata più avanti nel mese,
  // non la più recente (una copia vecchia caricata dopo non deve passare davanti a quella completa)
  const fino = new Map<FileLocale, string>();
  const [anno, mm] = mese.split("-").map(Number);
  const pari = (a: FileLocale, b: FileLocale) => a.station === b.station && a.tipo === b.tipo && delMese(a) === delMese(b);
  for (const f of trk) {
    if (trk.filter((g) => pari(f, g)).length < 2) continue;
    try { fino.set(f, ultimoGiornoCompilato(leggiLavoratori(await grids(f), anno, mm).lavoratori) ?? ""); } catch { fino.set(f, ""); }
  }
  const chiave = (f: FileLocale) => `${f.station}|${f.tipo}`;
  trk.sort((a, b) => delMese(a) - delMese(b) || chiave(a).localeCompare(chiave(b)) || (fino.get(b) ?? "").localeCompare(fino.get(a) ?? "") || recenti(a, b));
  for (const [i, f] of trk.entries()) {
    const k = `${f.station}|${f.tipo}`;
    if (visti.has(k)) { avvisi.push(`${f.station} ${f.tipo}: più file per lo stesso mese, uso ${tracking.find((t) => t.station === f.station && t.tipo === f.tipo)?.fileName ?? "il più recente"} (ignoro ${f.nome})`); continue; }
    // un file con il mese sbagliato nel nome, usato perché non ce n'è un altro: va detto
    if (delMese(f) === 2) avvisi.push(`${f.station} ${f.tipo}: per ${mese.slice(5)}/${mese.slice(0, 4)} sto leggendo ${f.nome}, che dal nome è di un altro mese. Carica il tracking giusto.`);
    visti.add(k);
    progress?.(`Lettura tracking ${i + 1}/${trk.length}: ${f.nome}`);
    const fogli = await grids(f);
    tracking.push({ station: f.station!, tipo: f.tipo!, fileName: f.nome, sheets: fogli });
    // date dell'intestazione scritte male (corrette dal lettore) o giorni del mese che mancano: chi fa il controllo lo deve sapere
    try { for (const a of avvisiIntestazione(findTrackingSheet(fogli, anno, mm), anno, mm)) avvisi.push(`${f.station} ${f.tipo}: nel file ${f.nome} ${a}`); } catch { /* il foglio del mese non c'è: lo dicono i controlli */ }
    if (f.tipo === "SIC") sicLetti.push(f);
  }
  // i giorni del tracking SIC (lavoro, malattia, ferie…: una lettera per persona e giorno) vanno al sito, che li incrocia
  // con i certificati di malattia. Il file resta qui. Non blocca e non rallenta il controllo: se non riesce, pazienza
  // in sola lettura non parte niente, e `giorniMandati` resta l'invio di prima
  if (!soloLettura) invioGiorni = (async () => {
    try {
      const { giorniDaTracking } = await import("@/domain/personale/malattiaTracking");
      const righe = [];
      for (const f of sicLetti) {
        try { const g = giorniDaTracking(leggiLavoratori(await grids(f), anno, mm).lavoratori, mese, f.station!); if (g.persone.length) righe.push({ mese, station: f.station!, hash: f.hash, nomeFile: f.nome.slice(0, 200), finoAl: g.finoAl, senzaCf: g.senzaCf, persone: g.persone }); } catch { /* foglio del mese non leggibile: lo dice già il controllo */ }
      }
      if (righe.length) await (await import("@/app/(app)/presenze/giorniTracking")).registraGiorniTracking(righe as never);
    } catch { /* fuori dal sito (test) o senza permesso: niente */ }
  })();
  // file che hanno il mese solo in parte: non entrano nel controllo, e va detto chiaro (altrimenti si legge "manca il tracking"
  // oppure, peggio, si usa un file vecchio)
  const itg = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
  for (const f of files.filter((x) => x.kind === "TRACKING" && !x.mesi.includes(mese)).sort(recenti)) {
    const p = f.parziali?.find((x) => x.mese === mese);
    if (!p) continue;
    const usato = tracking.find((t) => t.station === f.station && t.tipo === f.tipo);
    // se per quel mese si sta già leggendo un file caricato dopo questo, il file parziale è solo un vecchio avanzo: niente avviso
    const fileUsato = usato ? files.find((x) => x.kind === "TRACKING" && x.nome === usato.fileName && x.station === f.station && x.tipo === f.tipo && x.mesi.includes(mese)) : undefined;
    if (fileUsato && fileUsato.caricatoIl > f.caricatoIl) continue;
    avvisi.push(`${f.station} ${f.tipo}: nel file ${f.nome} il foglio "${p.foglio}" contiene solo ${p.giorni} giorni (dal ${itg(p.dal)} al ${itg(p.al)}), non il mese intero: non lo uso. ${usato ? `Sto leggendo ${usato.fileName}, che è più vecchio: ` : ""}Fatti rimandare il tracking con tutto il mese.`);
  }
  const zucchetti: DatiMese["zucchetti"] = [];
  for (const f of files.filter((x) => x.kind === "ZUCCHETTI" && x.mesi.includes(mese)).sort(recenti)) {
    if (zucchetti.some((z) => z.station === f.station)) continue;
    progress?.(`Lettura Zucchetti ${f.station}`);
    zucchetti.push({ station: f.station!, sheets: await grids(f), fileName: f.nome });
  }
  const flexMap = new Map<string, FlexRow>();
  for (const f of files.filter((x) => x.kind === "FLEX").sort((a, b) => a.caricatoIl.localeCompare(b.caricatoIl))) {
    for (const r of f.flexRows ?? []) flexMap.set(`${r.station}|${r.driverId}|${r.data}`, r);
  }
  // giorni e station senza CSV Amazon: si usano i pacchi del portale Amazon (Amazon → Rotte fatte), stesse colonne
  if (!soloLettura) try {
    const { righeAmazonPortaleMese } = await import("@/app/(app)/presenze/portaleAmazon");
    const conCsv = new Set([...flexMap.values()].map((r) => `${r.station}|${r.data}`));
    const aggiunti = new Set<string>();
    for (const r of await righeAmazonPortaleMese(mese)) {
      const k = `${r.station}|${r.data}`;
      if (conCsv.has(k)) continue;
      flexMap.set(`${r.station}|${r.driverId}|${r.data}`, r);
      aggiunti.add(k);
    }
    if (aggiunti.size) avvisi.push(`Per ${aggiunti.size} ${aggiunti.size === 1 ? "giornata" : "giornate"} (station e giorno) senza CSV Amazon uso i pacchi del portale Amazon, arrivati con il giro (Rotte fatte).`);
  } catch { /* fuori dal sito (test) o portale non raggiungibile: solo i CSV */ }
  return { tracking, zucchetti, flex: [...flexMap.values()], avvisi };
}
