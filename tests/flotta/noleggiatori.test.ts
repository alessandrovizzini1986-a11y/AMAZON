import { describe, it, expect } from "vitest";
import { canoniFatturati, cdcNostro, riconcilia, type ListaRiga } from "@/domain/flotta/riconcilia";
import { leggiFattureHertz, leggiFattureNoleggiare, type Matrice } from "@/lib/flotta/leggi";

// righe inventate con le intestazioni dei file veri
const NOL_H = ["Data fattura", "Invoice number", "Driver's name", "DAL ", "AL", "LOCATION", "GG FT ", "TARGA", "IMPONIBILE ", "IVA", "PAR_60", "DANNI ", "CANONE", "DANNI 2025", "CANONE 2025", 2025, "2026", "CDC ", "PROGETTO", "CODICE PROGETTO", "CUSTOMER TYPE", "TIPOLOGIA COSTO"];
const nol = (x: Record<string, unknown>) => NOL_H.map((h) => x[String(h)] ?? null);
const HZ_H = ["Invoice Number", "CDP Number", "Fiscal Number", "Invoice Date", "Cost Center 1", "Drivers Name", "Rented On", "Returned On", "Charged", "Reserved", "Rented", "Vehicle Description", "TARGA", "Days", "Rate", "Extra Days", "Rate", "Weeks", "Rate", "Months", "Rate", "Rates Total", "Discount", "Rental Total", "CDC ", "PROGETTO", "CODICE PROGETTO  "];
const hz = (x: Record<string, unknown>) => HZ_H.map((h, i) => x[`${h}#${i}`] ?? x[h] ?? null);

describe("fatture Noleggiare e Hertz", () => {
  it("Noleggiare: canone a 30 giorni, prima targa se ce ne sono due, canone separato dai danni", () => {
    const m: Matrice = [[], NOL_H, 
      nol({ "Invoice number": "HQ 1", "DAL ": new Date("2026-10-25"), AL: new Date("2026-11-24"), "GG FT ": 30, TARGA: "AA111AA", "IMPONIBILE ": 1101, "CDC ": 5565, PROGETTO: "GENERAL LOGISTICS SYSTEMS ENTERPRISE SRL", "CODICE PROGETTO": "PS00022667", "TIPOLOGIA COSTO": "CANONE" }),
      nol({ "Invoice number": "HQ 2", "DAL ": new Date("2026-10-01"), AL: new Date("2026-10-31"), "GG FT ": 31, TARGA: "BB222BB, CC333CC", "IMPONIBILE ": 1550, CANONE: 930, "CDC ": 5569, "CODICE PROGETTO": "PS00009460", "TIPOLOGIA COSTO": "CANONE + DANNI" }),
      nol({ "Invoice number": "HQ 3", "DAL ": new Date("2026-07-11"), AL: new Date("2026-07-21"), "GG FT ": 11, TARGA: "DD444DD", "IMPONIBILE ": 838, "TIPOLOGIA COSTO": "CANONE" })];
    const r = leggiFattureNoleggiare(m);
    expect(r.map((x) => [x.targa, x.voce, x.importo, x.mesePieno, x.mese, x.cdc])).toEqual([
      ["AA111AA", "CANONE", 1101, true, "2026-10", "5565"], ["BB222BB", "CANONE", 900, true, "2026-10", "5569"], ["DD444DD", "CANONE", 838, false, "2026-07", null]]);
  });
  it("Hertz: mesi e giorni fatturati, canone a 30 giorni; i noleggi brevi non sono un canone", () => {
    const m: Matrice = [[], HZ_H,
      hz({ "Invoice Number": "0033", "Rented On": "03/10/2026 11:25 GALLARATE", "Returned On": "02/11/2026 10:11 GALLARATE", TARGA: "GP688AM", "Days#13": 30, "Rental Total": 1489.8, "CDC ": 5569, "CODICE PROGETTO  ": "PS00009460" }),
      hz({ "Invoice Number": "0034", "Rented On": "15/10/2026 09:16 VERONA", TARGA: "HC955DT", "Months#19": 1, "Rental Total": 400, "CDC ": 5534, "CODICE PROGETTO  ": "PS00022508" }),
      hz({ "Invoice Number": "0035", "Rented On": "04/11/2026 12:34 MILANO", TARGA: "HA871HJ", "Days#13": 4, "Rental Total": 60, "CDC ": 5565, "CODICE PROGETTO  ": "PS00022698" })];
    expect(leggiFattureHertz(m).map((x) => [x.targa, x.importo, x.mesePieno, x.mese, x.cdc])).toEqual([
      ["GP688AM", 1489.8, true, "2026-10", "5569"], ["HC955DT", 400, true, "2026-10", null], ["HA871HJ", 60, false, "2026-11", null]]);
  });
  it("il CDC 5565 vale solo con il progetto GLS o senza progetto (non STAFF)", () => {
    expect(cdcNostro("5565", "PS00022667", "GLS")).toBe("5565");
    expect(cdcNostro("5565", "PS00022698", "LOGISTA")).toBeNull();
    expect(cdcNostro("5565", null, "STAFF")).toBeNull();
    expect(cdcNostro("5569", "", "AMAZON")).toBe("5569");
  });
  it("periodi di 30 giorni: vale quello che parte per ultimo; un canone vecchio di oltre 2 mesi non si usa", () => {
    const f = (targa: string, dal: string, importo: number) => ({ fornitore: "NOLEGGIARE" as const, fattura: "x", targa, voce: "CANONE", dal, al: null, mese: dal.slice(0, 7), importo, mesePieno: true, cdc: "5565" });
    const c = canoniFatturati([f("AA111AA", "2026-10-01", 1000), f("AA111AA", "2026-10-25", 1101), f("BB222BB", "2026-07-27", 1902.98), f("CC333CC", "2026-10-25", 900)]);
    expect(c.get("NOLEGGIARE|AA111AA")?.importo).toBe(1101);
    const lista = (targa: string): ListaRiga => ({ targa, station: "GLS", marca: "", modello: "Ducato", stato: "Attivo", societa: "Noleggiare", tipo: "BT", ra: null, inizio: null, fine: null, note: null, tariffa: 1400, franchigiaDanni: null });
    const e = riconcilia({ lista: [lista("AA111AA"), lista("BB222BB")], cessati: [], sito: [], fatture: [f("AA111AA", "2026-10-25", 1101), f("BB222BB", "2026-07-27", 1902.98)] });
    expect(e.crea.map((x) => [x.lista.targa, x.canone])).toEqual([["AA111AA", 1101], ["BB222BB", 1400]]);
  });
});
