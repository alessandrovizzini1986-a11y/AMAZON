import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { giornoSettimana, peggiore, perGiornoSettimana, perMese, perSettimana, perStation, pctTagliate, righeTagli, totaleTagli, type GruppoFattura } from "@/domain/fatture/tagli";
import { excelTagli, fileTagli } from "@/lib/fatture/tagliExcel";

// dati inventati: lunedì 2 e martedì 3 marzo 2026, domenica 8 marzo, mercoledì 1 aprile
const g = (data: string, ds: string, classe: string, quantita: number, avere = 0): GruppoFattura => ({ data, ds, classe, quantita, avere });
const GRUPPI = [
  g("2026-03-02", "DER1", "ND_STANDARD", 40), g("2026-03-02", "DER1", "EXTRA_ABORT", 4, 800),
  g("2026-03-02", "DLO2", "ND_STANDARD", 60), g("2026-03-02", "DLO2", "EXTRA_ABORT", 6, 1500), g("2026-03-02", "DLO2", "EXTRA_CARBURANTE", 1, 99),
  g("2026-03-03", "DER1", "ND_STANDARD", 38),
  g("2026-03-08", "DLO2", "ND_STANDARD", 20), g("2026-03-08", "DLO2", "EXTRA_ABORT", 1, 300),
  g("2026-04-01", "DER1", "ND_STANDARD", 45), g("2026-04-01", "DER1", "EXTRA_ABORT", 2, 400),
];

describe("tagli della mattina", () => {
  const righe = righeTagli(GRUPPI);

  it("dentro le next la riga dice cargo bike (2 blocchi = 1 rotta) e Micro: hanno una tariffa loro", () => {
    const dlo4 = righeTagli([g("2026-03-02", "DLO4", "ND_STANDARD", 50), g("2026-03-02", "DLO4", "ND_CARGOBIKE", 10), g("2026-03-02", "DLO4", "ND_MICRO", 1), g("2026-03-02", "DLO4", "SD_A", 3)])[0];
    expect(dlo4).toMatchObject({ fatturate: 59, tipi: { next: 56, mfn: 0, same: 3 }, dentroNext: { cargo: 5, micro: 1 } });
    expect(righe.every((r) => r.dentroNext.cargo === 0 && r.dentroNext.micro === 0)).toBe(true);
  });

  it("una riga per giorno e station in fattura, anche senza tagli; le altre voci non contano", () => {
    expect(righe).toHaveLength(5);
    expect(righe.find((r) => r.data === "2026-03-03")).toMatchObject({ data: "2026-03-03", ds: "DER1", tagliate: 0, importo: 0, fatturate: 38, tipi: { next: 38, mfn: 0, same: 0 } });
    // i tre tipi sommati danno sempre le rotte fatturate
    for (const r of righe) expect(r.tipi.next + r.tipi.mfn + r.tipi.same).toBeCloseTo(r.fatturate);
    expect(righe.find((r) => r.data === "2026-03-02" && r.ds === "DLO2")).toMatchObject({ data: "2026-03-02", ds: "DLO2", tagliate: 6, importo: 1500, fatturate: 60 });
  });

  it("il totale torna con ogni raggruppamento (prova del 9)", () => {
    const tot = totaleTagli(righe)!;
    expect([tot.tagliate, tot.volte, tot.giorni, tot.giorniTotali, tot.importo, tot.fatturate]).toEqual([13, 4, 3, 4, 3000, 203]);
    for (const gruppi of [perGiornoSettimana(righe), perMese(righe), perSettimana(righe), perStation(righe)]) {
      expect(gruppi.reduce((t, x) => t + x.tagliate, 0)).toBe(13);
      expect(gruppi.reduce((t, x) => t + x.volte, 0)).toBe(4);
      expect(gruppi.reduce((t, x) => t + x.fatturate, 0)).toBe(203);
    }
  });

  it("giorno più frequente, settimana e mese peggiore", () => {
    expect(giornoSettimana("2026-03-02")).toBe("lunedì");
    expect(peggiore(perGiornoSettimana(righe))!.nome).toBe("lunedì");
    expect(peggiore(perMese(righe))!.nome).toBe("marzo 2026");
    // la settimana Amazon va da domenica a sabato: lunedì 2 e martedì 3 stanno insieme, domenica 8 è la settimana dopo
    const sett = perSettimana(righe);
    expect(sett.map((s) => s.tagliate)).toEqual([10, 1, 2]);
    expect(peggiore(sett)!.tagliate).toBe(10);
    expect(peggiore(perStation(righe))!.nome).toBe("DLO2");
    expect(peggiore([])).toBeNull();
  });

  it("la percentuale è sulle rotte previste e non si inventa", () => {
    expect(pctTagliate(10, 90)).toBe(0.1);
    expect(pctTagliate(0, 0)).toBeNull();
    expect(perGiornoSettimana(righe).find((x) => x.nome === "lunedì")!.pct).toBeCloseTo(10 / 110);
  });

  it("l'Excel ha i dati riga per riga, i recap che tornano e i grafici", async () => {
    const d = { righe, periodo: "2026", fino: "2026-04-01", scaricatoIl: "2026-12-17T10:00:00Z" };
    const wb = excelTagli(d);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Recap", "Per mese", "Per settimana", "Per station", "Dati"]);
    expect(wb.getWorksheet("Dati")!.rowCount).toBe(1 + righe.length);
    const valore = (c: unknown) => (c && typeof c === "object" && "result" in c ? (c as { result: unknown }).result : c);
    for (const nome of ["Recap", "Per mese", "Per settimana", "Per station"]) {
      let tot: unknown = null;
      wb.getWorksheet(nome)!.eachRow((r) => { if (r.getCell(1).value === "Totale") tot = valore(r.getCell(2).value); });
      expect(tot).toBe(13);
    }
    const zip = await JSZip.loadAsync(await fileTagli(d));
    expect(Object.keys(zip.files).filter((f) => /^xl\/charts\/chart\d+\.xml$/.test(f))).toHaveLength(2);
    expect(await zip.file("xl/charts/chart1.xml")!.async("string")).toContain("<c:v>lunedì</c:v>");
  });
});
