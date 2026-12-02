import { leggiZtl, type PermessoZtl } from "@/domain/costi/fo";

/** Legge TARGHE_ZTL_RIMINI_CESENA.xlsx nel browser: prende il foglio con più permessi. */
export async function leggiFileZtl(f: File): Promise<PermessoZtl[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load(await f.arrayBuffer());
  let permessi: PermessoZtl[] = [];
  for (const ws of wb.worksheets) {
    const righe: unknown[][] = [];
    ws.eachRow({ includeEmpty: true }, (r, n) => { righe[n - 1] = (r.values as unknown[]).slice(1).map((v) => (v && typeof v === "object" && !(v instanceof Date) && "result" in v ? (v as { result: unknown }).result : v)); });
    const p = leggiZtl(Array.from(righe, (r) => r ?? []));
    if (p.length > permessi.length) permessi = p;
  }
  return permessi;
}
