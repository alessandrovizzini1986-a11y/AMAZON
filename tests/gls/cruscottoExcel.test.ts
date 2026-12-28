import { describe, expect, it, vi } from "vitest";
import ExcelJS from "exceljs";
import JSZip from "jszip";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
import { giornoPiu, righeAutisti, topOffender, verso, type RottaAutista } from "@/domain/gls/autistiKpi";
import { excelCruscotto, fileCruscotto, type DatiExcelCruscotto } from "@/lib/gls/cruscottoExcel";
import { giornateXls } from "@/lib/gls/cruscottoExcelDati";

// dati inventati: due furgoni e una sponda, dieci giorni adesso e dieci prima, più una rotta senza autista
const DAL = "2026-12-01", rotta = (x: Partial<RottaAutista>): RottaAutista => ({ data: DAL, pda: 1, chi: "SIC:1", gruppo: "VAN", affidate: 100, consegnate: 90, ritiriFatti: 4, ritiriNon: 1, motivi: { rifiutata: 5, senzaMotivo: 5 }, inGiro: 480, ...x });
const fa = (chi: string, pda: number, gruppo: RottaAutista["gruppo"], ora: (i: number) => number, prima: (i: number) => number) => Array.from({ length: 10 }, (_, i) => [rotta({ chi, pda, gruppo, data: giornoPiu(DAL, i), consegnate: ora(i) }), rotta({ chi, pda, gruppo, data: giornoPiu(DAL, i - 14), consegnate: prima(i) })]).flat();
const ROTTE: RottaAutista[] = [
  ...fa("SIC:1", 1, "VAN", (i) => 70 + (i % 3), (i) => 88 + (i % 3)), ...fa("SIC:2", 2, "VAN", (i) => 94 + (i % 2), () => 80), ...fa("STD:3", 3, "SPONDA", () => 90, () => 90),
  rotta({ chi: null, pda: 9, gruppo: "NON ABBINATO", data: DAL, consegnate: 50, motivi: null, inGiro: null }),
  // lo stesso giorno con due palmari e due mezzi: una giornata sola
  rotta({ chi: "SIC:2", pda: 8, gruppo: "SPONDA", data: DAL, affidate: 20, consegnate: 10, motivi: null, inGiro: null }),
];
const ora = ROTTE.filter((r) => r.data >= DAL), prima = ROTTE.filter((r) => r.data < DAL), RIGHE = righeAutisti(ora, prima), somma = (xs: RottaAutista[], g: (r: RottaAutista) => number) => xs.reduce((s, r) => s + g(r), 0);
const perGiorno = [...new Set(ROTTE.map((r) => r.data))].sort().map((data) => { const xs = ROTTE.filter((r) => r.data === data); return { data, adesso: data >= DAL, affidate: somma(xs, (r) => r.affidate) + 7, consegnate: somma(xs, (r) => r.consegnate) + 5, altreAffidate: 7, altreConsegnate: 5 }; });
const D: DatiExcelCruscotto = {
  settimane: 2, dal: DAL, al: "2026-12-14", primaDal: "2026-11-17", primaAl: "2026-11-30", scaricatoIl: "2026-12-15T08:00:00Z", autisti: RIGHE.map((r) => ({ chi: r.chi, nome: r.chi === "SIC:1" ? "Uno Finto" : "Due Finto", gruppo: r.gruppo })), altriNomi: {}, top: topOffender(RIGHE).map((r) => r.chi),
  giornate: giornateXls(ROTTE, DAL), perSettimana: [{ nome: "settimana finta", rotte: 3, affidate: 300, consegnate: 270, ritiri: 15, ritiriFatti: 12 }], motivi: [{ nome: "Senza un motivo", noi: true, ora: 150, prima: 150 }, { nome: "Rifiutata", noi: false, ora: 150, prima: 150 }],
  penali: [{ giorno: "2026-12-02", numero: "E3 100", causale: "FINTA", chi: "SIC:1", palmare: 1, euro: 15 }, { giorno: "2026-12-02", numero: "E3 101", causale: "FINTA", chi: null, palmare: 9, euro: 25 }], mandato: perGiorno,
  sito: [{ voce: "Affidati", valore: somma(ora, (r) => r.affidate), di: "affidati" }, { voce: "Migliorano", valore: RIGHE.filter((r) => r.verso === "migliora").length, di: "migliorano" }, { voce: "Peggiorano", valore: RIGHE.filter((r) => r.verso === "peggiora").length, di: "peggiorano" }, { voce: "Penali", valore: 1, di: "penali" }],
};
const val = (ws: ExcelJS.Worksheet, c: string) => (ws.getCell(c).formula ? ws.getCell(c).result : ws.getCell(c).value);

describe("l'Excel del cruscotto GLS", () => {
  const wb = excelCruscotto(D), F = (n: string) => wb.getWorksheet(n)!;
  it("ha tutti i fogli, e ogni titolo di colonna ha la sua spiegazione", () => {
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Riepilogo", "Autisti", "Giornate", "Settimane", "Motivi", "Penali", "Regole", "Prova del nove", "Giorni", "Come si legge"]);
    const come = JSON.stringify(F("Come si legge").getSheetValues());
    for (const n of ["Autisti", "Giornate", "Settimane", "Motivi", "Penali", "Giorni"]) F(n).getRow(3).eachCell((c) => { expect(c.note, `${n}: ${c.value}`).toBeTruthy(); expect(come).toContain(JSON.stringify(c.value).slice(1, -1)); });
  });
  it("dà gli stessi numeri della pagina, autista per autista", () => {
    const a = F("Autisti");
    RIGHE.forEach((r, i) => {
      const n = 4 + i; expect([val(a, `C${n}`), val(a, `D${n}`), val(a, `E${n}`), val(a, `M${n}`), val(a, `O${n}`), val(a, `P${n}`)], r.chi).toEqual([r.giornate, r.affidate, r.consegnate, r.verso, r.ritiri, r.ritiriFatti]);
      expect(val(a, `F${n}`)).toBeCloseTo(r.resa!, 12); expect(val(a, `J${n}`)).toBeCloseTo(r.primaResa!, 12); expect(val(a, `N${n}`)).toBeCloseTo(r.inPiu, 9); expect(val(a, `S${n}`)).toBeCloseTo(r.allOra!, 9);
    });
    expect(RIGHE.map((r) => r.verso).sort()).toEqual(["migliora", "peggiora", "stabile"]);
  });
  it("ogni numero di un autista legge solo le sue righe, e due schede con lo stesso nome restano due", () => {
    const a = F("Autisti"), g = F("Giornate"), nomi = [4, 5, 6].map((n) => (a.getCell(`A${n}`).value as { text: string }).text); expect(new Set(nomi).size).toBe(3); expect(nomi.join()).toContain("Due Finto (2)");
    for (const n of [4, 5, 6]) { const [, da, fino] = /SUM\(Giornate!F(\d+):F(\d+)\)/.exec(a.getCell(`D${n}`).formula)!, chi = nomi[n - 4]; for (let r = Number(da); r <= Number(fino); r++) { expect(val(g, `A${r}`)).toBe(chi); expect(val(g, `C${r}`)).toBe("adesso"); } expect(val(g, `C${Number(fino) + 1}`)).toBe("prima"); }
  });
  it("il giudizio e le rese dei mezzi si rifanno dalle celle gialle; quello che manca resta vuoto", () => {
    expect(F("Autisti").getCell("L4").formula).toMatch(/Regole!\$B\$5.*Regole!\$B\$6/); expect(F("Autisti").getCell("M4").formula).toContain("Regole!$B$7"); expect([5, 6, 7].map((n) => val(F("Regole"), `B${n}`))).toEqual([1, 1.64, 6]);
    const g = F("Giornate"), ult = 3 + D.giornate.length; expect(val(g, `A${ult}`)).toBe("non si sa chi guidava"); expect(val(g, `N${ult}`)).toBeNull(); expect(val(g, `P${ult}`)).toBeNull();
  });
  it("la prova del nove torna, e se un numero del sito o del mandato non torna lo dice", () => {
    const p = F("Prova del nove"); expect(p.rowCount).toBe(4 + 4 + 4); for (let n = 5; n <= p.rowCount; n++) expect(val(p, `E${n}`), String(val(p, `A${n}`))).toBe("torna");
    expect(val(F("Riepilogo"), "B5")).toBe("Sì, tutti");
    const rotto = excelCruscotto({ ...D, sito: [{ ...D.sito[0], valore: 1 }] }); expect(val(rotto.getWorksheet("Riepilogo")!, "B5")).toContain("NO");
    const buco = excelCruscotto({ ...D, mandato: D.mandato.map((x, i) => (i ? x : { ...x, affidate: x.affidate + 1 })) }); expect(val(buco.getWorksheet("Giorni")!, "K4")).toBe("NON TORNA"); expect(val(buco.getWorksheet("Riepilogo")!, "B5")).toContain("NO");
  });
  it("la risposta in testa è quella della pagina", () => {
    const giorni = (xs: RottaAutista[]) => [...new Set(xs.map((r) => r.data))].map((d) => ({ affidate: somma(xs.filter((r) => r.data === d), (r) => r.affidate), consegnate: somma(xs.filter((r) => r.data === d), (r) => r.consegnate) }));
    const resa = (xs: RottaAutista[]) => { const g = giorni(xs), a = g.reduce((s, x) => s + x.affidate, 0), c = g.reduce((s, x) => s + x.consegnate, 0), n = g.length; return { giorni: n, affidate: a, consegnate: c, resa: c / a, varianza: (n / (n - 1)) * g.reduce((s, x) => s + (x.consegnate - (c / a) * x.affidate) ** 2, 0) / a ** 2 }; };
    expect(val(F("Riepilogo"), "B4")).toBe({ migliora: "Sì, stiamo migliorando", peggiora: "No, stiamo peggiorando", stabile: "Siamo stabili", pochi: "", manca: "" }[verso(resa(ora), resa(prima))]); expect(val(F("Riepilogo"), "A11")).toContain("Resa");
  });
  it("è leggero, non forza il ricalcolo, non ha errori e non nomina quello che non tutti possono vedere", async () => {
    const zip = await JSZip.loadAsync(await fileCruscotto(D)), testi = await Promise.all(Object.keys(zip.files).filter((n) => /\.xml$/.test(n)).map((n) => zip.files[n].async("string"))), tutto = testi.join("\n");
    expect(tutto).not.toMatch(/fullCalcOnLoad="1"|#REF!|#N\/A|#NAME|NaN|undefined/); expect(tutto).not.toMatch(/telemati|satellit|\bGPS\b|costo|stipendi/i); expect(tutto).not.toMatch(/<f>[^<]*<\/f><\/c>/);
    // nessuna formula di un autista legge tutto il foglio delle giornate
    F("Autisti").eachRow((r) => r.eachCell((c) => { if (c.formula) expect(c.formula).not.toMatch(/Giornate!\$/); }));
    for (const x of testi) for (const m of x.matchAll(/<f>([^<]*)<\/f>/g)) for (const t of m[1].matchAll(/"([^"]*)"/g)) expect(t[1].length).toBeLessThan(255);
  });
  it("senza penali lette e senza autisti il file si prepara lo stesso", async () => {
    expect(val(excelCruscotto({ ...D, penali: null }).getWorksheet("Autisti")!, "T4")).toBeNull();
    expect((await fileCruscotto({ ...D, autisti: [], top: [], giornate: [], mandato: [], motivi: [], perSettimana: [], sito: [] })).length).toBeGreaterThan(3000);
  });
});
