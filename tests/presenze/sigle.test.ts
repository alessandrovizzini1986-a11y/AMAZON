import { describe, it, expect } from "vitest";
import type { Cell, SheetGrid } from "@/domain/presenze/grid";
import { controlloSettimanale, type TrackingInput } from "@/domain/presenze/controlloSettimanale";
import { eSigla, leggiRiposo, raccogliSigle, SIGLE_NOTE_DI_BASE } from "@/domain/presenze/sigle";

// Richiesta n. 9 del sito (21/12/2026): sigle combinate nella riga RIPOSO («P+VM») e sigle sconosciute. Dati inventati.
const codici = new Set(["VM", "C1+", "MEZZI", "SD"]);
const note = new Set(SIGLE_NOTE_DI_BASE);

describe("riga RIPOSO: una cella, più sigle", () => {
  it("«P+VM»: P non giustifica, VM sì, quindi la giornata è giustificata e non c'è niente da chiedere", () => {
    expect(leggiRiposo("P+VM", codici, note)).toEqual({ giust: "VM", ignote: [] });
    expect(leggiRiposo(" p + vm ", codici, note).giust).toBe("VM");
    expect(leggiRiposo("VM, P", codici, note).giust).toBe("VM");
  });
  it("«C1+» è una sigla, non una somma: la cella intera si prova per prima", () => {
    expect(leggiRiposo("C1+", codici, note)).toEqual({ giust: "C1+", ignote: [] });
  });
  it("un «+» in fondo fa parte della sigla e la barra non separa: «SD+» non è «SD», «SD/X» non è «SD»", () => {
    expect(leggiRiposo("SD+", codici, note)).toEqual({ giust: null, ignote: ["SD+"] });
    expect(leggiRiposo("SD/X", codici, note).giust).toBeNull();
    expect(leggiRiposo("C1+ + VM", codici, note).giust).toBe("C1+");
  });
  it("una sigla sconosciuta non decide niente: né giustifica né passa per conosciuta", () => {
    expect(leggiRiposo("XYZ", codici, note)).toEqual({ giust: null, ignote: ["XYZ"] });
    expect(leggiRiposo("P+XYZ", codici, note)).toEqual({ giust: null, ignote: ["XYZ"] });
  });
  it("le sigle di sempre (riposi, ferie, permessi) non giustificano e non si chiedono", () => {
    for (const s of ["R", "F", "P", "SB", "FERIE", "ROL"]) expect(leggiRiposo(s, codici, note), s).toEqual({ giust: null, ignote: [] });
  });
  it("una sigla imparata come «conosciuta, non giustifica» non si chiede più", () => {
    expect(leggiRiposo("XYZ", codici, new Set([...note, "XYZ"]))).toEqual({ giust: null, ignote: [] });
  });
  it("vuoto, numeri e frasi lunghe non sono sigle", () => {
    expect(leggiRiposo("", codici, note)).toEqual({ giust: null, ignote: [] });
    expect(eSigla("8")).toBe(false);
    expect(eSigla("7,5")).toBe(false);
    expect(eSigla("HA CAMBIATO TURNO CON IL COLLEGA")).toBe(false);
    expect(eSigla("VM2")).toBe(true);
  });
  it("le sigle trovate si raccolgono una per riga, con quante volte e tre esempi", () => {
    const r = raccogliSigle([
      { sigla: "xyz", station: "DER1", giorno: "2026-12-01", cella: "P+XYZ" }, { sigla: "XYZ", station: "DER1", giorno: "2026-12-02", cella: "XYZ" },
      { sigla: "XYZ", station: "DER2", giorno: "2026-12-03", cella: "XYZ" }, { sigla: "XYZ", station: "DER2", giorno: "2026-12-04", cella: "XYZ" },
      { sigla: "AB", station: "DER1", giorno: "2026-12-01", cella: "AB" },
    ]);
    expect(r.map((x) => [x.sigla, x.volte, x.esempi.length])).toEqual([["XYZ", 4, 3], ["AB", 1, 1]]);
  });
});

describe("controllo settimanale con le sigle", () => {
  const D = (iso: string) => new Date(iso + "T00:00:00Z");
  const grid = (name: string, rows: Cell[][]): SheetGrid => ({ name, rows, formulas: new Set(), notes: new Map() });
  const hdr: Cell[] = [null, "Tipo Contratto", "Lavoratore", "Driver ID", "Codice fiscale", "Codice Matricola", "Tipo", D("2026-10-05"), D("2026-10-06"), D("2026-10-07")];
  const blocco = (nome: string, id: string, ore: number[], trasf: number[], riposo: (string | null)[]) => [
    [null, "CTI", nome, id, "", "", "Standard", ...ore],
    [null, null, null, null, null, null, "Indennità Trasferta", ...trasf],
    [null, null, null, null, null, null, "RIPOSO", ...riposo],
  ] as Cell[][];
  // Rossi: il 5 in rotta; il 6 e il 7 ha 8 ore senza rotta su Amazon, con «P+VM» e con «XYZ» nella riga RIPOSO
  const sic = grid("10.26", [hdr, ...blocco("Rossi Mario", "ID1", [8, 8, 8], [1, 0, 0], [null, "P+VM", "XYZ"])]);
  const std = grid("10.26", [hdr, ...blocco("Neri Paolo", "ID9", [8, 8, 8], [1, 1, 1], [null, null, null])]);
  const trk: TrackingInput[] = [{ station: "DLO4", tipo: "SIC", fileName: "SIC.xlsx", sheets: [sic] }, { station: "DLO4", tipo: "STD", fileName: "STD.xlsx", sheets: [std] }];
  const f = (data: string, nome: string, id: string) => ({ station: "DLO4" as const, data, nome, driverId: id, pacchi: 120, spediti: 120 });
  const flex = [f("2026-10-05", "Mario Rossi", "ID1"), ...["2026-10-05", "2026-10-06", "2026-10-07"].map((d) => f(d, "Paolo Neri", "ID9"))];
  const p = { station: "DLO4" as const, da: "2026-10-05", a: "2026-10-07", dispatcher: [] };
  const giorno = (e: ReturnType<typeof controlloSettimanale>, d: string) => e.dettaglio.find((r) => r.driver === "Rossi Mario" && r.data === d)!;

  it("«P+VM» chiude la giornata; «XYZ» resta un errore e viene chiesta", () => {
    const e = controlloSettimanale(trk, flex, { ...p, giustificativi: ["VM"] });
    expect(giorno(e, "2026-10-06").categoria).toBe("");
    expect(giorno(e, "2026-10-06").nota).toMatch(/Giustificativo VM/);
    expect(giorno(e, "2026-10-06").sigleIgnote).toBeUndefined();
    expect(giorno(e, "2026-10-07").categoria).toBe("H");
    expect(giorno(e, "2026-10-07").sigleIgnote).toEqual(["XYZ"]);
  });
  it("dopo l'approvazione: se giustifica l'errore sparisce, se è solo «conosciuta» l'errore resta ma non si chiede più", () => {
    const si = controlloSettimanale(trk, flex, { ...p, giustificativi: ["VM", "XYZ"] });
    expect(giorno(si, "2026-10-07").categoria).toBe("");
    const no = controlloSettimanale(trk, flex, { ...p, giustificativi: ["VM"], sigleNote: ["XYZ"] });
    expect(giorno(no, "2026-10-07").categoria).toBe("H");
    expect(giorno(no, "2026-10-07").sigleIgnote).toBeUndefined();
  });
  it("senza VM tra i giustificativi «P+VM» non chiude niente, e VM viene chiesta (P no)", () => {
    const e = controlloSettimanale(trk, flex, { ...p, giustificativi: [] });
    expect(giorno(e, "2026-10-06").categoria).toBe("H");
    expect(giorno(e, "2026-10-06").sigleIgnote).toEqual(["VM"]);
  });
});
