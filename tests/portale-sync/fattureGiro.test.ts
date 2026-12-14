import { describe, it, expect } from "vitest";
import { sceltaFattureGiro, type FatturaPortale } from "@/lib/portale-sync/fatture";
import { lottiFatture } from "@/domain/fatture/daRegistrare";

// dati inventati
const f = (n: number, stato: FatturaPortale["stato"] = "COMPLETATA", draft = `D${n}`): FatturaPortale => ({ numero: `INV-TEST-${String(n).padStart(7, "0")}`, ds: "DXX1", data: null, importo: null, stato, draftInvoiceNumber: draft });

describe("quali fatture scarica il giro", () => {
  it("solo quelle che il sito non ha, mai quelle in revisione, dalla più vecchia", () => {
    const elenco = [f(105), f(101), f(102, "IN REVISIONE"), f(103), f(104, "DA ACCETTARE")];
    const r = sceltaFattureGiro(elenco, new Set([f(101).numero]), 100);
    expect(r.scarica.map((x) => x.numero)).toEqual([f(103).numero, f(104).numero, f(105).numero]);
    expect(r.inRevisione.map((x) => x.numero)).toEqual([f(102).numero]);
    expect(r.giaNelSito).toBe(1);
  });
  it("niente fatture più vecchie della prima fattura dell'anno nel registro", () => {
    const r = sceltaFattureGiro([f(50), f(99), f(100), f(120)], new Set(), 100);
    expect(r.scarica.map((x) => x.numero)).toEqual([f(100).numero, f(120).numero]);
    expect(r.vecchie).toBe(2);
  });
  it("le fatture in revisione dei primi anni non contano", () => {
    const r = sceltaFattureGiro([f(3, "IN REVISIONE"), f(45, "IN REVISIONE"), f(130, "IN REVISIONE")], new Set(), 100);
    expect(r.inRevisione.map((x) => x.numero)).toEqual([f(130).numero]);
  });
  it("al massimo N per giro, le altre al giro dopo; senza codice del PDF non si scarica", () => {
    const r = sceltaFattureGiro([f(1), f(2), f(3), f(4, "COMPLETATA", "")], new Set(), null, 2);
    expect(r.scarica).toHaveLength(2);
    expect(r.rimandate).toBe(1);
  });
});

describe("lotti di fatture", () => {
  it("non supera le righe per lotto e non spezza una fattura", () => {
    const x = (n: number) => ({ righe: Array.from({ length: n }) });
    const l = lottiFatture([x(300), x(150), x(100), x(600)], 500);
    expect(l.map((g) => g.map((y) => y.righe.length))).toEqual([[300, 150], [100], [600]]);
  });
});
