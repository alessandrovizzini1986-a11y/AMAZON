import { describe, it, expect } from "vitest";
import { controllaAreaC, csvAreaC, titoloVoce, isAreaC, leggiAreaC, type MezzoAreaC } from "@/domain/telepass/areaC";

const H = "Targa;Area C;Stato dispositivo;Dispositivo;Centro di costo;Modello;Evidenza";
const riga = (t: string, a: boolean, d: string, cdc = "5569") => `"${t}";"${a ? "ATTIVA" : "NON ATTIVA"}";"Attivo";"${d}";"${cdc}";"FIAT DUCATO";"x"`;
const m = (targa: string, station: string, stato = "ATTIVO"): MezzoAreaC => ({ targa, stato, station, noleggiatore: "ALD", fineContratto: stato === "DISMESSO" ? "2026-05-12" : null });
// DLO4: 6 mezzi in flotta, 5 con Area C attiva → è una station che entra in Area C. DER1 no.
const flotta = [m("AA001AA", "DLO4"), m("AA002AA", "DLO4"), m("AA003AA", "DLO4"), m("AA004AA", "DLO4"), m("AA005AA", "DLO4"), m("GV384ZV", "DLO4"), m("AA006AA", "DLO4"), m("BB001BB", "DER1"), m("CC001CC", "DLO4", "DISMESSO"), m("CC001CD", "DER1"), m("AA001AA", "DLO4", "DISMESSO")];
const file = [H, riga("AA001AA", true, "1"), riga("AA002AA", true, "2"), riga("AA003AA", true, "3"), riga("AA004AA", true, "4"), riga("AA005AA", true, "5"),
  riga("BB001BB", false, "6"), riga("AA006AA", false, "11"), riga("CC001CC", true, "7"), riga("GV384ZF", true, "8"), riga("ZZ999ZZ", true, "9", "5534"), riga("YY111YY", false, "10", "")].join("\r\n");

describe("Area C", () => {
  it("riconosce e legge lo scarico", () => {
    expect(isAreaC("﻿" + file)).toBe(true);
    expect(isAreaC("ID Transazione;ID Codificato")).toBe(false);
    const r = leggiAreaC(file);
    expect(r).toHaveLength(11);
    expect(r[0]).toEqual({ targa: "AA001AA", attiva: true, statoDispositivo: "Attivo", dispositivo: "1", centroCosto: "5569", modello: "FIAT DUCATO" });
    expect(() => leggiAreaC("a;b\n1;2")).toThrow(/Area C/);
  });
  it("trova restituiti attivi, flotta spenta, senza dispositivo e sconosciute", () => {
    const c = controllaAreaC(leggiAreaC(file), flotta, { "7": "DLO2" });
    expect(c.stationAreaC).toEqual(["DLO4"]);
    expect(c.ignorate).toBe(1); // 5534 non in flotta
    expect(c.inFlottaAttive).toBe(5); // AA001AA ha anche una riga dismessa: vale quella in flotta
    const per = (t: string) => c.voci.filter((v) => v.tipo === t).map((v) => v.targa);
    expect(per("RESTITUITO_ATTIVA")).toEqual(["CC001CC"]);
    // CC001CD è in flotta senza riga, ma a DER1 che non entra in Area C: le targhe in sequenza non sono errori di battitura
    expect(c.voci.find((v) => v.targa === "CC001CC")?.simile).toBeNull();
    expect(c.voci.find((v) => v.targa === "CC001CC")).toMatchObject({ stationDispositivo: "DLO2", fineContratto: "2026-05-12" });
    expect(per("FLOTTA_SPENTA")).toEqual(["AA006AA"]); // BB001BB è spenta ma a DER1, che non entra in Area C
    expect(per("SENZA_DISPOSITIVO")).toEqual(["GV384ZV"]);
    expect(per("SCONOSCIUTA_ATTIVA")).toEqual(["GV384ZF"]);
    // errore di battitura segnalato dalle due parti
    expect(c.voci.find((v) => v.targa === "GV384ZV")?.simile).toBe("GV384ZF");
    expect(c.voci.find((v) => v.targa === "GV384ZF")?.simile).toBe("GV384ZV");
    expect(titoloVoce("SENZA_DISPOSITIVO", c.stationAreaC)).toBe("Mezzi di DLO4 con la targa non registrata su nessun Telepass");
    expect(titoloVoce("FLOTTA_SPENTA", [])).toBe("Mezzi in flotta con l'Area C spenta");
    expect(titoloVoce("RESTITUITO_ATTIVA", ["DLO4"])).toBe("Mezzi restituiti con l'Area C ancora attiva");
    expect(csvAreaC(c).split("\r\n")).toHaveLength(5);
  });
});
