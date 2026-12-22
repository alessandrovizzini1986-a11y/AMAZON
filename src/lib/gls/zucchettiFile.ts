/**
 * Scrive gli orari dentro il file Zucchetti di GLS (.xlsm) senza rifarlo: si apre lo zip, si cambiano solo le celle
 * dell'orario nel foglio e si richiude. Tutto il resto resta com'è, byte per byte: macro, formati, formule, protezione.
 * (Una libreria che rilegge e riscrive il file perderebbe le macro.) Funziona nel browser e nei test.
 */
import JSZip from "jszip";
import type { CellaOrario } from "@/domain/gls/compilaZucchetti";

const lettere = (c: number) => { let s = ""; for (let n = c; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const numero = (col: string) => [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
/**
 * Minuti → frazione di giorno, come Excel tiene un orario (8:00 = 0,3333…). Con tutte le cifre: arrotondata prima, le 8:00
 * diventerebbero 7:59:59 per chi legge anche i secondi.
 */
const frazione = (minuti: number) => String(minuti / 1440);
const xmlDes = (t: string) => t.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Il file del foglio dentro lo zip, dal suo nome («ORARI» → xl/worksheets/sheet1.xml). */
async function fileDelFoglio(zip: JSZip, nome: string): Promise<string> {
  const wb = await zip.file("xl/workbook.xml")?.async("string"), rel = await zip.file("xl/_rels/workbook.xml.rels")?.async("string");
  if (!wb || !rel) throw new Error("il file non è un Excel che so aprire");
  const fogli = [...wb.matchAll(/<sheet\b[^>]*>/g)].map((m) => m[0]);
  const f = fogli.find((x) => xmlDes(/\bname="([^"]*)"/.exec(x)?.[1] ?? "") === nome) ?? (fogli.length === 1 ? fogli[0] : undefined);
  const id = f ? /\br:id="([^"]*)"/.exec(f)?.[1] : undefined;
  const r = id ? [...rel.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((x) => new RegExp(`\\bId="${id}"`).test(x)) : undefined;
  const target = r ? /\bTarget="([^"]*)"/.exec(r)?.[1] : undefined;
  if (!target) throw new Error(`nel file non trovo il foglio «${nome}»`);
  return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
}

export type EsitoScrittura = { file: Uint8Array; scritte: number; svuotate: number; totali: number; /** celle che nel file non c'erano e sono state aggiunte */ aggiunte: number };

/**
 * Scrive le celle dell'orario (`orari`: minuti, o null per lasciarla vuota) e aggiorna il valore dei totali del giorno
 * (`totali`: la formula resta quella del file). Righe e colonne come in Excel, da 1.
 */
export async function scriviOrariZucchetti(buffer: ArrayBuffer | Uint8Array, foglio: string, orari: readonly CellaOrario[], totali: readonly CellaOrario[] = []): Promise<EsitoScrittura> {
  const zip = await JSZip.loadAsync(buffer);
  const percorso = await fileDelFoglio(zip, foglio);
  const xml = await zip.file(percorso)?.async("string");
  if (!xml) throw new Error(`nel file non trovo il foglio «${foglio}»`);
  const perRiga = new Map<number, { orari: Map<number, number | null>; totali: Map<number, number> }>();
  const riga = (r: number) => { let x = perRiga.get(r); if (!x) { x = { orari: new Map(), totali: new Map() }; perRiga.set(r, x); } return x; };
  for (const c of orari) riga(c.r).orari.set(c.c, c.minuti);
  for (const c of totali) if (c.minuti !== null) riga(c.r).totali.set(c.c, c.minuti);
  let scritte = 0, svuotate = 0, nTotali = 0, aggiunte = 0;
  const viste = new Set<number>();
  const nuovo = xml.replace(/<row\b([^>]*)>([\s\S]*?)<\/row>/g, (tutto, attr: string, dentro: string) => {
    const n = Number(/\br="(\d+)"/.exec(attr)?.[1]);
    const x = perRiga.get(n);
    if (!x) return tutto;
    viste.add(n);
    const fatte = new Set<number>();
    let celle = dentro.replace(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g, (cella, a: string, corpo: string | undefined) => {
      const ref = /\br="([A-Z]+)\d+"/.exec(a)?.[1];
      const col = ref ? numero(ref) : 0;
      if (x.orari.has(col)) {
        fatte.add(col);
        const v = x.orari.get(col)!;
        // una cella con una formula non è una cella dell'orario: non si tocca
        if (corpo && /<f[\s>/]/.test(corpo)) return cella;
        const attributi = a.replace(/\s+t="[^"]*"/, "").replace(/\s+$/, "");
        if (v === null) { if (corpo !== undefined) svuotate++; return `<c${attributi}/>`; }
        scritte++;
        return `<c${attributi}><v>${frazione(v)}</v></c>`;
      }
      if (x.totali.has(col) && corpo && /<f[\s>/]/.test(corpo)) {
        nTotali++;
        const f = /<f\b[^>]*?(?:\/>|>[\s\S]*?<\/f>)/.exec(corpo)![0];
        return `<c${a.replace(/\s+t="[^"]*"/, "").replace(/\s+$/, "")}>${f}<v>${frazione(x.totali.get(col)!)}</v></c>`;
      }
      return cella;
    });
    // celle dell'orario che nella riga non c'erano (il modello di solito le ha tutte, vuote): si aggiungono al loro posto
    for (const [col, v] of [...x.orari].filter(([c, val]) => !fatte.has(c) && val !== null).sort((p, q) => p[0] - q[0])) {
      const cella = `<c r="${lettere(col)}${n}"><v>${frazione(v!)}</v></c>`;
      const dopo = [...celle.matchAll(/<c\b[^>]*?\br="([A-Z]+)\d+"/g)].find((m) => numero(m[1]) > col);
      celle = dopo ? celle.slice(0, dopo.index) + cella + celle.slice(dopo.index) : celle + cella;
      scritte++; aggiunte++;
    }
    return `<row${attr}>${celle}</row>`;
  });
  const mancanti = [...perRiga].filter(([n, x]) => !viste.has(n) && [...x.orari.values()].some((v) => v !== null)).map(([n]) => n);
  if (mancanti.length) throw new Error(`nel foglio «${foglio}» mancano le righe ${mancanti.slice(0, 5).join(", ")}: il file non è fatto come mi aspetto, non l'ho toccato`);
  zip.file(percorso, nuovo, { createFolders: false });
  // i totali li ricalcola Excel all'apertura: così non resta in memoria un valore vecchio da nessuna parte
  const wbXml = await zip.file("xl/workbook.xml")!.async("string");
  const conCalcolo = /<calcPr\b[^>]*\/>/.test(wbXml)
    ? wbXml.replace(/<calcPr\b([^>]*)\/>/, (_m, a: string) => `<calcPr${a.replace(/\s+fullCalcOnLoad="[^"]*"/, "")} fullCalcOnLoad="1"/>`)
    : wbXml;
  zip.file("xl/workbook.xml", conCalcolo, { createFolders: false });
  return { file: await zip.generateAsync({ type: "uint8array", compression: "DEFLATE" }), scritte, svuotate, totali: nTotali, aggiunte };
}

