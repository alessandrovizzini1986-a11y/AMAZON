import { describe, expect, it } from "vitest";
import { doveArchivio } from "../src/app/(app)/personale-buste/archivio/filtro";

const base = { mese: "2026-03", gruppo: "SIC", station: "", q: "" };

describe("doveArchivio", () => {
  it("con il codice dei collegamenti cerca il codice esatto, non quelli che lo contengono", () => {
    const w = doveArchivio({ ...base, q: "45", codice: "45" });
    expect(w).toEqual({ OR: [{ codice: "45" }, { matricola: "45" }] });
  });
  it("con il codice e il gruppo cerca solo in quel gruppo", () => {
    expect(doveArchivio({ ...base, q: "45", codice: "45", gruppoCodice: "STD" })).toEqual({ OR: [{ codice: "45" }, { matricola: "45" }], gruppo: "STD" });
  });
  it("la ricerca libera resta per parte del nome o del codice", () => {
    const w = doveArchivio({ ...base, q: "45" }) as { OR: unknown[] };
    expect(w.OR).toContainEqual({ codice: { contains: "45", mode: "insensitive" } });
  });
  it("senza ricerca filtra mese, gruppo e station", () => {
    expect(doveArchivio(base)).toEqual({ meseBusta: "2026-03", gruppo: "SIC" });
  });
});
