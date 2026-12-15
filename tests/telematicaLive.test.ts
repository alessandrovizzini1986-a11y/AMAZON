import { describe, expect, it } from "vitest";
import { finestraLive, inMovimento, muto, riepilogoLive } from "@/domain/telematicaLive";

const adesso = Date.parse("2026-12-15T15:00:00Z");
const fresco = "2026-12-15T14:58:00Z", vecchio = "2026-12-13T14:58:00Z";
const mezzi = [
  { station: "DER1", stato: "ATTIVO", n: 10 }, { station: "DER1", stato: "IN_OFFICINA", n: 2 }, { station: "DER1", stato: "SOSTITUTIVO", n: 3 },
  { station: "DLZ2", stato: "ATTIVO", n: 4 }, { station: "DLZ3", stato: "ATTIVO", n: 1 }, { station: "GLS", stato: "ATTIVO", n: 5 },
];

describe("furgoni in movimento adesso", () => {
  it("sopra i 3 km/h e con segnale nelle ultime 24 ore", () => {
    expect(inMovimento({ velocita: 40, quando: fresco }, adesso)).toBe(true);
    expect(inMovimento({ velocita: 3, quando: fresco }, adesso)).toBe(false);
    expect(inMovimento({ velocita: 40, quando: vecchio }, adesso)).toBe(false);
    expect([muto({ quando: null }, adesso), muto({ quando: vecchio }, adesso), muto({ quando: fresco }, adesso)]).toEqual([true, true, false]);
  });
  it("conta per station: sostitutivi fuori dalla flotta, DLZ3 in DLZ2, Amazon prima di GLS", () => {
    const r = riepilogoLive({ mezzi, nonAmazon: ["GLS"], adesso, posizioni: [
      { targa: "AA", velocita: 40, quando: fresco, station: "DER1" }, { targa: "BB", velocita: 0, quando: fresco, station: "DER1" }, { targa: "CC", velocita: 60, quando: vecchio, station: "DER1" },
      { targa: "DD", velocita: 20, quando: fresco, station: "DLZ3" }, { targa: "EE", velocita: 20, quando: fresco, station: "GLS" }, { targa: "FF", velocita: 20, quando: fresco, station: null },
    ] });
    expect(r).toEqual([
      { ds: "DER1", amazon: true, flotta: 12, officina: 2, visti: 3, inMoto: 1, muti: 1 },
      { ds: "DLZ2", amazon: true, flotta: 5, officina: 0, visti: 1, inMoto: 1, muti: 0 },
      { ds: "GLS", amazon: false, flotta: 5, officina: 0, visti: 1, inMoto: 1, muti: 0 },
    ]);
  });
  it("la stessa targa su due portali conta una volta, con il segnale più recente", () => {
    const r = riepilogoLive({ mezzi, nonAmazon: ["GLS"], adesso, posizioni: [{ targa: "AA", velocita: 0, quando: vecchio, station: "DER1" }, { targa: "AA", velocita: 50, quando: fresco, station: "DER1" }] });
    expect(r[0]).toMatchObject({ visti: 1, inMoto: 1, muti: 0 });
  });
  it("senza telematica i conteggi GPS mancano, non sono zero", () => {
    const r = riepilogoLive({ mezzi, nonAmazon: ["GLS"], adesso, posizioni: null });
    expect(r[0]).toEqual({ ds: "DER1", amazon: true, flotta: 12, officina: 2, visti: null, inMoto: null, muti: null });
  });
  it("fuori escono solo conteggi: niente targhe, posizioni, autisti o importi", () => {
    const r = riepilogoLive({ mezzi, nonAmazon: ["GLS"], adesso, posizioni: [{ targa: "ZZ999ZZ", velocita: 50, quando: fresco, station: "DER1" }] });
    expect(JSON.stringify(r)).not.toContain("ZZ999ZZ");
    for (const x of r) expect(Object.keys(x).sort()).toEqual(["amazon", "ds", "flotta", "inMoto", "muti", "officina", "visti"]);
  });
  it("finestra di 2 minuti di giorno e di 30 di notte, ora di Roma", () => {
    expect(finestraLive(new Date("2026-12-15T15:00:10Z"))).toBe(finestraLive(new Date("2026-12-15T15:01:50Z")));
    expect(finestraLive(new Date("2026-12-15T15:00:10Z"))).not.toBe(finestraLive(new Date("2026-12-15T15:02:10Z")));
    expect(finestraLive(new Date("2026-12-15T21:30:10Z"))).toBe(finestraLive(new Date("2026-12-15T21:59:00Z")));
    expect(finestraLive(new Date("2026-12-15T04:10:00Z")).startsWith("2:")).toBe(true);
  });
});
