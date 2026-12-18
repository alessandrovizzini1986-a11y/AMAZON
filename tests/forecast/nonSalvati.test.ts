import { describe, expect, it } from "vitest";
import { forecastNonSalvati } from "@/domain/forecast/nonSalvati";

const t = (hash: string, nome: string, quando: string) => ({ hash, nome, quando, da: "Utente di prova" });
const s = (sha256: string, linea: string, caricatoIl: string) => ({ sha256, linea, caricatoIl });
const ADESSO = "2026-12-18T16:00:00.000Z";

describe("forecast letti e non salvati", () => {
  it("un file trascinato e mai salvato è da salvare, anche se il same day della stessa settimana è salvato", () => {
    const r = forecastNonSalvati([t("a", "PROF_52_next.xlsx", "2026-12-18T11:15:00.000Z"), t("b", "PROF_52_same.xlsx", "2026-12-17T13:30:00.000Z")], [s("b", "SD", "2026-12-17T13:31:00.000Z"), s("x", "ND", "2026-12-11T08:41:00.000Z")], ADESSO);
    expect(r.map((x) => [x.nome, x.linea])).toEqual([["PROF_52_next.xlsx", "ND"]]);
  });
  it("un file salvato non compare, nemmeno se è stato trascinato due volte", () => {
    expect(forecastNonSalvati([t("a", "PROF_52_next.xlsx", "2026-12-18T11:15:00.000Z"), t("a", "PROF_52_next.xlsx", "2026-12-18T12:00:00.000Z")], [s("a", "ND", "2026-12-18T12:01:00.000Z")], ADESSO)).toEqual([]);
  });
  it("non conta più quando dopo è stato salvato un altro file della stessa linea", () => {
    const tr = [t("a", "PROF_51_next.xlsx", "2026-12-11T08:00:00.000Z")];
    expect(forecastNonSalvati(tr, [s("z", "ND", "2026-12-18T12:00:00.000Z")], ADESSO)).toEqual([]);
    // un same day salvato dopo non lo supera: è un'altra linea
    expect(forecastNonSalvati(tr, [s("z", "SD", "2026-12-18T12:00:00.000Z")], ADESSO)).toHaveLength(1);
  });
  it("senza linea nel nome basta un forecast qualsiasi salvato dopo", () => {
    const tr = [t("a", "PROF.xlsx", "2026-12-17T08:00:00.000Z")];
    expect(forecastNonSalvati(tr, [], ADESSO).map((x) => x.linea)).toEqual([null]);
    expect(forecastNonSalvati(tr, [s("z", "SD", "2026-12-17T09:00:00.000Z")], ADESSO)).toEqual([]);
  });
  it("dopo tre settimane non si ripropone più", () => {
    expect(forecastNonSalvati([t("a", "PROF_48_next.xlsx", "2026-11-20T08:00:00.000Z")], [], ADESSO)).toEqual([]);
  });
  it("lo stesso file trascinato più volte compare una volta, con l'ultima data", () => {
    const r = forecastNonSalvati([t("a", "PROF_52_next.xlsx", "2026-12-17T08:00:00.000Z"), t("a", "PROF_52_next.xlsx", "2026-12-18T11:15:00.000Z")], [], ADESSO);
    expect(r).toHaveLength(1);
    expect(r[0].quando).toBe("2026-12-18T11:15:00.000Z");
  });
});
