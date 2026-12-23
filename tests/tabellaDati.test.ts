import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cellaExcel, formatoExcel, nomeFile, numeroDaTesto, righeFoglio } from "@/domain/tabellaDati";

describe("i numeri di un grafico da scaricare in Excel", () => {
  it("un testo scritto come numero italiano diventa un numero", () => {
    expect(numeroDaTesto("1.234,50 €")).toBe(1234.5);
    expect(numeroDaTesto("9.251")).toBe(9251);
    expect(numeroDaTesto("−12")).toBe(-12);
    expect(numeroDaTesto("-3,5")).toBe(-3.5);
    expect(numeroDaTesto("315,88\u00a0€")).toBe(315.88);
    expect(numeroDaTesto("0")).toBe(0);
  });
  it("percentuali, date, sigle e stime restano testo", () => {
    for (const t of ["12,5%", "21/12/2026", "2026-11", "DER1", "≈ 1.200 €, provvisorio", "1.200 € (4,1%)", "12 di 31", "1.23", "007", "0612345678"]) expect(numeroDaTesto(t)).toBeNull();
  });
  it("mancante resta vuoto, mai zero", () => {
    expect(cellaExcel(null)).toBeNull();
    expect(cellaExcel(undefined)).toBeNull();
    expect(cellaExcel("—")).toBeNull();
    expect(cellaExcel("")).toBeNull();
    expect(cellaExcel(Number.NaN)).toBeNull();
    expect(cellaExcel(0)).toBe(0);
    expect(cellaExcel("Gennaio *")).toBe("Gennaio *");
    expect(cellaExcel("268,40 €")).toBe(268.4);
  });
  it("il foglio ha tante celle quante le colonne, e il totale in fondo", () => {
    const f = righeFoglio(["Mese", "Rotte", "Costo"], [["Gennaio", 100, "268,40 €"], ["Febbraio *", 90], ["Marzo", null, "—"]], [null, 190, 270.1]);
    expect(f.intestazione).toEqual(["Mese", "Rotte", "Costo"]);
    expect(f.righe).toEqual([["Gennaio", 100, 268.4], ["Febbraio *", 90, null], ["Marzo", null, null]]);
    expect(f.totale).toEqual(["Totale", 190, 270.1]);
    expect(righeFoglio(["A"], [["x"]]).totale).toBeNull();
    expect(righeFoglio(["A", "B"], [], ["Totale dei mesi buoni (11)", 5]).totale).toEqual(["Totale dei mesi buoni (11)", 5]);
  });
  it("il formato di Excel segue quello del grafico", () => {
    expect(formatoExcel("euro2")).toContain("0.00");
    expect(formatoExcel("euro")).toBe('#,##0 "€"');
    expect(formatoExcel("numero")).toBe("#,##0");
    expect(formatoExcel(null)).toBeUndefined();
  });
  it("il nome del file è pulito", () => {
    expect(nomeFile("Costo per rotta: Amazon 2026")).toBe("Costo_per_rotta_Amazon_2026");
    expect(nomeFile("Carburante elettricità pedaggi GLS 2026")).toBe("Carburante_elettricita_pedaggi_GLS_2026");
    expect(nomeFile("///")).toBe("dati");
  });
});

describe("ogni «Vedi i numeri» si scarica", () => {
  const src = readFileSync("src/components/panoramica/Grafici.tsx", "utf8");
  it("la tabella sotto un grafico ha il pulsante di Excel", () => {
    const vedi = src.slice(src.indexOf("export function VediNumeri"), src.indexOf("export function Legenda"));
    expect(vedi).toContain("<ScaricaExcel");
  });
  it("la libreria di Excel si carica solo quando serve", () => {
    expect(src).not.toMatch(/^import .*exceljs/m);
    expect(src).toContain('await import("@/lib/xlsxTabella")');
  });
});

describe("Quanto costa una rotta: mese per mese con i grafici", () => {
  const pagina = readFileSync("src/app/(app)/conto-economico/rotta/page.tsx", "utf8");
  it("le ancore a cui puntano le altre pagine ci sono ancora", () => {
    for (const id of ['id="mesi"', 'id="energia"', 'id="energia-mesi"', 'id="euro"', 'id="voci"']) expect(pagina).toContain(id);
  });
  it("ogni sezione mese per mese ha un grafico, i numeri e il file", () => {
    expect(pagina.match(/<LineeMese/g)?.length).toBe(3);
    expect(pagina.match(/<ColonnePezzi/g)?.length).toBe(1);
    expect(pagina.match(/<VediNumeri/g)?.length).toBe(4);
    expect(pagina.match(/<ScaricaExcel/g)?.length).toBe(2);
  });
  it("il costo di una rotta si vede per ogni mese, e non c'è più un «tutto il resto» che nasconde le voci", () => {
    expect(pagina).toContain("<CostoPerMese");
    expect(pagina).not.toContain("Tutto il resto");
    const barra = readFileSync("src/app/(app)/conto-economico/rotta/CostoPerMese.tsx", "utf8");
    expect(barra).toContain("cosa c&apos;è dentro"); // gli altri costi si aprono
    expect(barra).toContain("Costo di {cosa}"); expect(barra).toContain('cosa = "una rotta"'); // la riga del totale
  });
});
