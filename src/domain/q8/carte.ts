/**
 * Elenco delle carte dal portale Q8 (titolare 29/12/2026: «voglio che si aggiornino le carte nuove, bloccate eccetera»).
 * L'export del portale ha tutte le carte ATTIVE della società, anche degli altri clienti: qui restano solo quelle con la
 * punzonatura AMZ o GLS (regola del titolare: «vince il fatto che siano AMZ», anche se il centro di costo è un altro).
 * La station il portale non la sa: una carta nuova prende quella della carta con la stessa punzonatura, altrimenti resta
 * senza station e la pagina «Fuel card e Telepass» la chiede. Il PIN nel file non c'è e non si tocca.
 */
import { at, type SheetGrid } from "@/domain/presenze/grid";
import { pyStr, rigaTesto } from "@/domain/telepass/comune";

export type CartaQ8 = { pan: string; numeroCarta: string | null; identificativo: string; targa: string | null; centroCosto: string | null; bloccata: boolean; dataBlocco: string | null };
export type CartaSito = { pan: string; identificativo: string | null; targa: string | null; centroCosto: string | null; bloccata: string | null; ds: string | null; ordine: number };

export const eNostra = (identificativo: string | null | undefined) => /^(AMZ|GLS)/i.test((identificativo ?? "").trim());
const iso = (t: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(t); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const vuoto = (t: string) => (t === "" ? null : t);

/** Le carte nostre dell'export «Carte» del portale; `altre` = righe di altri clienti, solo contate. Null se il file non è quello. */
export function carteDaExport(sheets: SheetGrid[]): { carte: CartaQ8[]; altre: number } | null {
  for (const ws of sheets) {
    for (let r = 0; r < Math.min(4, ws.rows.length); r++) {
      const testa = rigaTesto(ws, r).map((x) => x.trim().toLowerCase());
      const col = (inizio: string) => testa.findIndex((x) => x.startsWith(inizio));
      const c = { pan: testa.indexOf("pan"), id: col("nominativo driver"), targa: testa.indexOf("targa"), bl: testa.indexOf("bloccata"), dbl: col("data blocco"), cdc: col("centro di costo"), num: col("n. carta") };
      if (c.pan < 0 || c.id < 0 || c.bl < 0) continue;
      const carte: CartaQ8[] = [], visti = new Set<string>();
      let altre = 0;
      for (let i = r + 1; i < ws.rows.length; i++) {
        const t = (k: number) => (k < 0 ? "" : pyStr(at(ws, i, k)).trim());
        const pan = t(c.pan).replace(/\D/g, "");
        if (pan.length < 12 || visti.has(pan)) continue;
        visti.add(pan);
        if (!eNostra(t(c.id))) { altre++; continue; }
        carte.push({ pan, numeroCarta: vuoto(t(c.num)), identificativo: t(c.id).toUpperCase(), targa: vuoto(t(c.targa).toUpperCase()), centroCosto: vuoto(t(c.cdc)), bloccata: /^s/i.test(t(c.bl)), dataBlocco: iso(t(c.dbl)) });
      }
      return { carte, altre };
    }
  }
  return null;
}

/** Una riga di CSV con il separatore dato; le virgolette doppie proteggono il separatore. */
function rigaCsv(riga: string, sep: string): string[] {
  const out: string[] = []; let cella = "", dentro = false;
  for (let i = 0; i < riga.length; i++) {
    const ch = riga[i];
    if (ch === '"') { if (dentro && riga[i + 1] === '"') { cella += '"'; i++; } else dentro = !dentro; }
    else if (ch === sep && !dentro) { out.push(cella); cella = ""; }
    else cella += ch;
  }
  out.push(cella);
  return out;
}

/**
 * Lo stesso elenco quando il portale lo dà come testo: il CSV con il punto e virgola, o una tabella HTML salvata con
 * il nome di un Excel (il 29/12/2026 «export/xls» non ha dato un file Excel vero). Null se non è l'elenco delle carte.
 */
export function carteDaTesto(testo: string): { carte: CartaQ8[]; altre: number } | null {
  const t = testo.replace(/^\uFEFF/, "");
  let rows: string[][];
  if (/<table[\s>]/i.test(t)) {
    const pulisci = (x: string) => x.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();
    rows = [...t.matchAll(/<tr[\s>][\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => pulisci(c[1])));
  } else {
    const righe = t.split(/\r?\n/).filter((r) => r.trim() !== "");
    if (!righe.length) return null;
    const sep = [";", "\t", ","].find((s) => /(^|[;\t,])"?PAN"?([;\t,]|$)/i.test(righe[0]) && righe[0].includes(s)) ?? ";";
    rows = righe.map((r) => rigaCsv(r, sep));
  }
  return carteDaExport([{ name: "Carte", rows, formulas: new Set(), notes: new Map() }]);
}

/** Come si presenta un file che non si è capito, senza numeri: da incollare a chi deve capire cosa ha mandato il portale. */
export function ritrattoFile(buf: ArrayBuffer, contenuto: string | undefined): string {
  const b = new Uint8Array(buf.slice(0, 60));
  const firma = [...b.slice(0, 4)].map((x) => x.toString(16).padStart(2, "0")).join(" ");
  const inizio = [...b].map((x) => (x >= 32 && x < 127 ? String.fromCharCode(x) : "·")).join("").replace(/\d/g, "#");
  return `tipo «${contenuto || "non detto"}», ${buf.byteLength} byte, firma ${firma}, comincia con «${inizio}»`;
}

export type PianoCarte = {
  nuove: (CartaQ8 & { ds: string | null; appalto: string })[];
  /** attive nel sito, non più tra le attive di Q8 */
  bloccate: { pan: string; identificativo: string | null; dataBlocco: string }[];
  /** bloccate nel sito, attive su Q8 */
  sbloccate: { pan: string; identificativo: string | null }[];
  cambiate: { pan: string; identificativo: string; targa: string | null; centroCosto: string | null; cosa: string[] }[];
};

/** Sotto queste soglie l'elenco di Q8 non si usa: un elenco a metà segnerebbe bloccate carte che non lo sono. */
export const MIN_CARTE = 200, QUOTA_RITROVATE = 0.8;

/** Cosa cambiare nel sito perché le carte tornino con Q8. `{ errore }` se l'elenco non sembra intero. */
export function pianoCarte(sito: CartaSito[], q8: CartaQ8[], oggi: string): PianoCarte | { errore: string } {
  if (q8.length < MIN_CARTE) return { errore: `l'elenco di Q8 ha solo ${q8.length} carte nostre: non mi fido e non cambio niente` };
  const per = new Map(q8.map((c) => [c.pan, c])), nelSito = new Map(sito.map((c) => [c.pan, c]));
  const attiveSito = sito.filter((c) => eNostra(c.identificativo) && c.bloccata !== "SI");
  if (attiveSito.length) {
    const ritrovate = attiveSito.filter((c) => per.has(c.pan)).length;
    if (ritrovate < attiveSito.length * QUOTA_RITROVATE) return { errore: `nell'elenco di Q8 ritrovo solo ${ritrovate} delle ${attiveSito.length} carte attive del sito: non mi fido e non cambio niente` };
  }
  const stationDi = new Map<string, string>();
  for (const c of [...sito].sort((a, b) => a.ordine - b.ordine)) {
    const id = (c.identificativo ?? "").toUpperCase(), ds = (c.ds ?? "").trim();
    if (id && ds && !/^da verificare$/i.test(ds) && !stationDi.has(id)) stationDi.set(id, ds);
  }
  const piano: PianoCarte = { nuove: [], bloccate: [], sbloccate: [], cambiate: [] };
  for (const c of q8) {
    const s = nelSito.get(c.pan);
    if (!s) { piano.nuove.push({ ...c, ds: stationDi.get(c.identificativo) ?? null, appalto: c.identificativo.startsWith("GLS") ? "GLS" : "AMZ" }); continue; }
    if (c.bloccata && s.bloccata !== "SI") piano.bloccate.push({ pan: c.pan, identificativo: s.identificativo, dataBlocco: c.dataBlocco ?? oggi });
    if (!c.bloccata && s.bloccata === "SI") piano.sbloccate.push({ pan: c.pan, identificativo: s.identificativo });
    const cosa = [
      (s.identificativo ?? "").toUpperCase() !== c.identificativo ? "punzonatura" : "",
      c.targa && (s.targa ?? "").toUpperCase() !== c.targa ? "targa" : "",
      c.centroCosto && s.centroCosto !== c.centroCosto ? "centro di costo" : "",
    ].filter(Boolean);
    if (cosa.length) piano.cambiate.push({ pan: c.pan, identificativo: c.identificativo, targa: c.targa ?? s.targa, centroCosto: c.centroCosto ?? s.centroCosto, cosa });
  }
  for (const s of attiveSito) if (!per.has(s.pan)) piano.bloccate.push({ pan: s.pan, identificativo: s.identificativo, dataBlocco: oggi });
  return piano;
}

const n = (x: number, uno: string, tanti: string) => (x === 1 ? uno : `${x} ${tanti}`);
/** Il piano in una frase, per la finestra dello scarico. */
export function fraseCarte(p: { nuove: number; senzaStation: number; bloccate: number; sbloccate: number; cambiate: number }): string {
  const pezzi = [
    p.nuove ? `${n(p.nuove, "una carta nuova", "carte nuove")}${p.senzaStation ? ` (${n(p.senzaStation, "una senza station", "senza station")}: va detta in Fuel card e Telepass)` : ""}` : "",
    p.bloccate ? n(p.bloccate, "una segnata bloccata", "segnate bloccate") : "",
    p.sbloccate ? n(p.sbloccate, "una tornata attiva", "tornate attive") : "",
    p.cambiate ? n(p.cambiate, "una con punzonatura, targa o centro di costo cambiati", "con punzonatura, targa o centro di costo cambiati") : "",
  ].filter(Boolean);
  return pezzi.length ? `Carte: ${pezzi.join(", ")}.` : "Carte: nessun cambio.";
}
