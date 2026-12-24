import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { annoScelto, annoUltimoMeseFinito, apriAnno, fraseAnnoPrima } from "@/domain/annoDaAprire";
import { anniTagli, fraseSenzaTagli } from "@/domain/fatture/tagli";

/** Mesi completi per anno (inventati): il lettore finto dice anche quali anni ha letto. */
const apri = async (mesi: Record<string, string[]>, oggi: string, scelto: string | null = null, mesiFiniti = true) => {
  const leggi = vi.fn(async (a: string) => mesi[a] ?? []);
  const r = await apriAnno({ scelto, oggi, mesiFiniti, leggi, buono: (m) => m.length > 0 });
  return { ...r, letti: leggi.mock.calls.map((c) => c[0]) };
};

describe("quale anno apre la pagina", () => {
  it("con un mese buono nell'anno di oggi apre quello, senza leggere altro", async () => {
    expect(await apri({ "2026": ["2026-11"], "2025": ["2025-12"] }, "2026-12-23")).toEqual({ anno: "2026", dati: ["2026-11"], vuoto: null, letti: ["2026"] });
  });
  it("il 5 gennaio apre l'anno prima e non legge quello nuovo", async () => {
    expect(await apri({ "2026": ["2026-11"] }, "2027-01-05")).toEqual({ anno: "2026", dati: ["2026-11"], vuoto: "2027", letti: ["2026"] });
  });
  it("da febbraio guarda l'anno nuovo: se non ha ancora un mese buono apre quello prima, poi passa da solo", async () => {
    expect(await apri({ "2026": ["2026-11"] }, "2027-02-10")).toEqual({ anno: "2026", dati: ["2026-11"], vuoto: "2027", letti: ["2027", "2026"] });
    expect(await apri({ "2026": ["2026-11"], "2027": ["2027-01"] }, "2027-02-25")).toEqual({ anno: "2027", dati: ["2027-01"], vuoto: null, letti: ["2027"] });
  });
  it("l'anno scelto a mano resta, anche vuoto", async () => {
    expect(await apri({ "2026": ["2026-11"] }, "2027-01-05", "2027")).toEqual({ anno: "2027", dati: [], vuoto: null, letti: ["2027"] });
  });
  it("se manca anche l'anno prima resta quello di oggi, letto una volta sola", async () => {
    expect(await apri({}, "2027-01-05")).toEqual({ anno: "2027", dati: [], vuoto: null, letti: ["2026", "2027"] });
    expect(await apri({}, "2027-03-05")).toEqual({ anno: "2027", dati: [], vuoto: null, letti: ["2027", "2026"] });
  });
  it("i tagli cominciano dall'anno di oggi: a gennaio basta una fattura", async () => {
    expect((await apri({ "2026": ["x"], "2027": ["x"] }, "2027-01-12", null, false)).anno).toBe("2027");
    expect(await apri({ "2026": ["x"] }, "2027-01-05", null, false)).toMatchObject({ anno: "2026", vuoto: "2027", letti: ["2027", "2026"] });
  });
  it("l'anno scelto è quello scritto, o quello del mese scritto", () => {
    expect(annoScelto("2027", "2026-12")).toBe("2027");
    expect(annoScelto(undefined, "2026-12")).toBe("2026");
    for (const a of ["", "27", "tutti", undefined]) expect(annoScelto(a, "2026-13")).toBeNull();
  });
  it("l'anno dell'ultimo mese finito", () => {
    expect(["2026-12-31", "2027-01-01", "2027-01-31", "2027-02-01"].map(annoUltimoMeseFinito)).toEqual(["2026", "2026", "2026", "2027"]);
  });
  it("le frasi", () => {
    expect(fraseAnnoPrima("2027", "2026")).toBe("Nel 2027 non c'è ancora un mese completo: questi sono i numeri del 2026.");
    expect(fraseAnnoPrima("2027", "2026", "nessuna rotta in fattura")).toBe("Nel 2027 non c'è ancora nessuna rotta in fattura: questi sono i numeri del 2026.");
  });
});

describe("le pagine che ragionano per anno", () => {
  const pagina = (p: string) => readFileSync(`src/app/(app)/${p}/page.tsx`, "utf8");
  it("scelgono l'anno con la stessa funzione e dicono quando è quello prima", () => {
    for (const p of ["costo-pacco", "conto-economico/rotta", "gls/pacco", "fatture-amazon/tagli"]) { expect(pagina(p), p).toContain("await apriAnno({"); expect(pagina(p), p).toContain("<AnnoPrima "); }
    expect(pagina("cruscotto")).toContain("<AnnoPrima vuoto={cpp.vuoto}");
  });
  it("scrivono sempre l'anno nei collegamenti che lo cambiano: senza, chi tocca l'anno nuovo tornerebbe a quello prima", () => {
    for (const p of ["conto-economico/rotta", "gls/pacco"]) expect(pagina(p), p).not.toMatch(/anno === oggi|=== Number\(oggi\)/);
  });
  it("Costo di una rotta: cambiando cliente o station passa solo l'anno scelto a mano, perché l'anno buono può essere un altro", () => {
    const p = pagina("conto-economico/rotta");
    expect(p).toContain("const annoChiesto = annoScelto(sp.anno) ?? undefined;");
    expect(p.match(/anno: annoChiesto/g)).toHaveLength(3); // Amazon, GLS, station
  });
  it("Costo per pacco: passando a un altro anno restano la station e la vista", () => {
    expect(pagina("costo-pacco")).not.toMatch(/`\/costo-pacco\?anno=/);
  });
});

describe("tagli: «nessuna fattura» non è «nessun taglio»", () => {
  it("l'anno di oggi si può sempre scegliere, anche senza tagli", () => {
    expect(anniTagli([2026, 2025], 2027)).toEqual([2027, 2026, 2025]);
    expect(anniTagli([2026, 2025], 2026)).toEqual([2026, 2025]);
    expect(anniTagli([], 2027)).toEqual([2027]);
  });
  it("lo zero vero e il dato che manca", () => {
    expect(fraseSenzaTagli(12, 2027, 2027)).toBe("Nessuna rotta tagliata nelle fatture di questo periodo.");
    expect(fraseSenzaTagli(0, 2027, 2027)).toBe("Nel 2027 non c'è ancora nessuna rotta in fattura: non si può dire se Amazon ha tagliato.");
    expect(fraseSenzaTagli(0, 2024, 2027, "DER1")).toBe("Nel 2024 non c'è nessuna rotta in fattura per DER1: non si può dire se Amazon ha tagliato.");
    expect(fraseSenzaTagli(0, null, 2027)).toBe("Nel sito non c'è nessuna rotta in fattura: non si può dire se Amazon ha tagliato.");
  });
});
