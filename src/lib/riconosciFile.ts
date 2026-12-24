/**
 * Lettura nel browser di un file trascinato, per riconoscerlo (regole in src/domain/riconosciFile.ts): il file non lascia il PC.
 * Solo quanto basta: i fogli Excel, l'inizio di un CSV, la prima pagina di un PDF, un JSON piccolo.
 */
import { DESTINAZIONI, daNonCaricare, daNonCaricareDentro, riconosciLettura, type DaNonCaricare, type Lettura, type Riconosciuto } from "@/domain/riconosciFile";
import { classificaXlsx } from "@/domain/gls/lettoriXlsx";
import type { SheetGrid } from "@/domain/presenze/grid";

/** File troppo grandi per una seconda lettura: si riconoscono dalla pagina, come prima. */
const MASSIMO = 25 * 1024 * 1024;

export type Esito = { file: File; r: Riconosciuto | null; nonServe: DaNonCaricare | null; errore?: string };

/**
 * I fogli di un Excel. Il log di GLS (un foglio da un milione di righe) e lo «Stato parco» (ha i PIN delle carte) si
 * riconoscono dal nome dei fogli: il contenuto non si apre. Se la lettura solita non riesce (i file passati da SharePoint
 * hanno commenti che non sempre legge) si leggono le celle direttamente, come fa la pagina del censimento SIM.
 */
async function fogliExcel(buf: ArrayBuffer): Promise<SheetGrid[]> {
  const { fogliDelFile, matriceFoglio } = await import("@/lib/fatture/xlsxStream");
  const nomi = await fogliDelFile(buf);
  const foglio = (name: string, rows: SheetGrid["rows"]): SheetGrid => ({ name, rows, formulas: new Set(), notes: new Map() });
  if (classificaXlsx(nomi, [])) return nomi.map((n) => foglio(n, []));
  try {
    const { workbookToGrids } = await import("@/lib/presenze/excelGrid");
    return await workbookToGrids(buf);
  } catch {
    return Promise.all(nomi.map(async (n) => foglio(n, await matriceFoglio(buf, n))));
  }
}

export async function riconosciFile(file: File): Promise<Esito> {
  const nonServe = daNonCaricare(file.name);
  if (nonServe) return { file, r: null, nonServe };
  if (file.size > MASSIMO) return { file, r: null, nonServe: null, errore: "file troppo grande per riconoscerlo qui" };
  try {
    const buf = await file.arrayBuffer();
    const testa = new Uint8Array(buf.slice(0, 5));
    const zip = testa[0] === 0x50 && testa[1] === 0x4b;
    const pdf = String.fromCharCode(...testa) === "%PDF-";
    const l: Lettura = { nome: file.name };
    if (zip && /\.(xlsx|xlsm)$/i.test(file.name)) {
      l.fogli = await fogliExcel(buf);
    } else if (pdf) {
      const { pagineDaPdf } = await import("@/lib/fatture/pdf");
      l.pdf = (await pagineDaPdf(buf)).slice(0, 2).map((p) => p.map((x) => x.str).join(" ")).join("\n");
    } else if (zip) {
      // zip di PDF (il preferito delle fatture li scarica così)
      const { default: JSZip } = await import("jszip");
      const z = await JSZip.loadAsync(buf);
      if (Object.keys(z.files).some((n) => /Service Details Report.*\.csv$/i.test(n))) return { file, r: { ...DESTINAZIONI.harmony, periodo: null, station: null, perche: "dentro c'è il «Service Details Report» del report settimanale di Harmony" }, nonServe: null };
      if (Object.keys(z.files).some((n) => /\.pdf$/i.test(n))) return { file, r: { ...DESTINAZIONI.fatture, periodo: null, station: null, perche: "è uno zip di PDF, come quello del preferito delle fatture" }, nonServe: null };
    } else if (/\.json$/i.test(file.name)) {
      l.json = JSON.parse(new TextDecoder("utf-8").decode(buf));
    } else {
      l.csv = new TextDecoder("utf-8").decode(buf.slice(0, 65536));
    }
    const scarto = daNonCaricareDentro(l);
    return { file, r: scarto ? null : riconosciLettura(l), nonServe: scarto };
  } catch {
    return { file, r: null, nonServe: null, errore: "il file non si legge (non è un Excel, un CSV, un PDF o un JSON valido)" };
  }
}
