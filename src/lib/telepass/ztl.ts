import { leggiZtl, type PermessoZtl } from "@/domain/costi/fo";

/** Legge TARGHE_ZTL_RIMINI_CESENA.xlsx nel browser: prende il foglio con più permessi. */
export async function leggiFileZtl(f: File): Promise<PermessoZtl[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = await apri(ExcelJS, await f.arrayBuffer());
  let permessi: PermessoZtl[] = [];
  for (const ws of wb.worksheets) {
    const righe: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (r, n) => { righe[n - 1] = (r.values as unknown[]).slice(1).map((v) => (v && typeof v === "object" && !(v instanceof Date) && "result" in v ? (v as { result: unknown }).result : v)); });
    const p = leggiZtl(Array.from(righe, (r) => r ?? []));
    if (p.length > permessi.length) permessi = p;
  }
  return permessi;
}

/** Fogli di un .xlsx letti nel browser come righe di valori (le formule danno il risultato). */
export async function fogliDiFile(f: File): Promise<{ name: string; rows: unknown[][] }[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = await apri(ExcelJS, await f.arrayBuffer());
  return wb.worksheets.map((ws) => {
    const righe: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (r, i) => { righe[i - 1] = (r.values as unknown[]).slice(1).map(valore); });
    return { name: ws.name, rows: Array.from(righe, (r) => r ?? []) };
  });
}

/**
 * Apre il file; se la libreria si ferma su una tabella con un filtro che non conosce (es. filtro per colore),
 * riprova dopo aver tolto i filtri dalle tabelle: i dati delle celle non cambiano.
 */
async function apri(ExcelJS: typeof import("exceljs"), dati: ArrayBuffer) {
  try {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(dati); return wb;
  } catch {
    const JSZip = (await import("jszip")).default;
    const zip = await JSZip.loadAsync(dati);
    for (const nome of Object.keys(zip.files).filter((n) => /^xl\/tables\/.+\.xml$/.test(n))) {
      const xml = await zip.files[nome].async("string");
      zip.file(nome, xml.replace(/<autoFilter\b[^>]*\/>/g, "").replace(/<autoFilter\b[\s\S]*?<\/autoFilter>/g, "").replace(/<sortState\b[\s\S]*?<\/sortState>/g, ""));
    }
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await zip.generateAsync({ type: "arraybuffer" })); return wb;
  }
}

/** Valore di una cella: il risultato per le formule, il testo dell'errore (#N/A) per gli errori. */
function valore(v: unknown): unknown {
  if (!v || typeof v !== "object" || v instanceof Date) return v;
  if ("error" in v) return String((v as { error: unknown }).error);
  if ("result" in v) return valore((v as { result: unknown }).result);
  if ("richText" in v) return ((v as { richText: { text: string }[] }).richText ?? []).map((x) => x.text).join("");
  if ("text" in v) return (v as { text: unknown }).text;
  return "formula" in v || "sharedFormula" in v ? null : v;
}
