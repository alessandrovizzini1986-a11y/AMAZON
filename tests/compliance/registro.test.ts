import { describe, expect, it } from "vitest";
import { mesiDaCreare, nasceScaduto, passiDelMese } from "@/domain/compliance/registro";

const m = (anno: number, mese: number) => ({ anno, mese });

describe("Compliance: i mesi che nel registro non ci sono ancora", () => {
  it("solo mesi già finiti, dal secondo del registro in poi; due mesi che mancano escono tutti e due", () => {
    expect(mesiDaCreare([m(2026, 10), m(2026, 11)], "2026-12-23")).toEqual([]);
    expect(mesiDaCreare([m(2026, 10)], "2026-12-23")).toEqual([m(2026, 11)]);
    expect(mesiDaCreare([m(2026, 10)], "2027-01-02")).toEqual([m(2026, 11), m(2026, 12)]);
    // un buco in mezzo si vede anche se il mese dopo c'è
    expect(mesiDaCreare([m(2026, 10), m(2026, 12)], "2027-01-02")).toEqual([m(2026, 11)]);
  });
  it("prima del primo mese il registro non c'era, e un registro vuoto non chiede niente", () => {
    expect(mesiDaCreare([m(2026, 12)], "2026-12-23")).toEqual([]);
    expect(mesiDaCreare([], "2026-12-23")).toEqual([]);
  });
  it("dice quando qualche riga nascerebbe già scaduta (la prima scadenza è il 20 del mese dopo)", () => {
    expect(nasceScaduto(m(2026, 11), "2026-12-20")).toBe(false);
    expect(nasceScaduto(m(2026, 11), "2026-12-21")).toBe(true);
  });
});

describe("Compliance: i passi del mese", () => {
  const r = (stato: string, workflow = true) => ({ stato, workflow });
  it("ogni passo dice quello che manca, con gli stati del registro", () => {
    const p = passiDelMese([r("DA_RICHIEDERE"), r("RICHIESTO"), r("RICEVUTO"), r("RESPINTO"), r("CARICATO"), r("CARICATO", false), r("VALIDATO")], true);
    expect(p.map((x) => [x.id, x.conto, x.fatto])).toEqual([
      ["crea", "7 documenti", true], ["chiedi", "1 da chiedere", false], ["nome", "1 ricevuto, da caricare", false], ["carica", "4 da caricare", false], ["controlla", "1 respinto, 1 in validazione", false],
    ]);
  });
  it("tutto chiuso = tutti i passi fatti; un mese vuoto non è fatto", () => {
    expect(passiDelMese([r("VALIDATO"), r("CARICATO", false)], true).every((x) => x.fatto)).toBe(true);
    const vuoto = passiDelMese([], true);
    expect(vuoto.some((x) => x.fatto)).toBe(false);
    expect(vuoto[3].conto).toBe("—");
  });
  it("creare le righe e chiedere i documenti sono passi di chi gestisce", () => {
    expect(passiDelMese([r("RICEVUTO")], false).map((x) => x.id)).toEqual(["nome", "carica", "controlla"]);
  });
});
