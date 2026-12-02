import { describe, it, expect } from "vitest";
import { leggiRmpp, meseRmpp, riepilogoRmpp, stationRmpp } from "@/domain/telepass/rmpp";
import { elaboraTelepass } from "@/domain/telepass/telepass";
import { excelTelepass } from "@/lib/telepass/excelTelepass";

const H = ["CODICE SOCIETA'", "DATA", "N. RAPPORTO", "TARGA", "DS", "CL.", "ENTRATA ", "ORA ENTRATA", "USCITA", "ORA USCITA", "IMPORTO", "IMPORTO VERSATO", "SPESE FISSE", "SPESE VISURA", "IMPORTO DOVUTO", "EVENTUALE NUMERO PROGRESSIVO"];
const D = (iso: string) => new Date(iso + "T00:00:00Z");

describe("RMPP", () => {
  it("mese dal nome del file o del foglio", () => {
    expect(meseRmpp("RMPP_NOVEMBRE_26.xlsx")).toBe("2026-11");
    expect(meseRmpp("rapporti.xlsx", "giugno_2026")).toBe("2026-06");
    expect(meseRmpp("rapporti.xlsx", "Foglio1")).toBeNull();
  });
  it("station dalla colonna DS", () => {
    expect([stationRmpp("DER1 - VALSAMOGGIA"), stationRmpp("DL02"), stationRmpp("DER2 "), stationRmpp("GLS"), stationRmpp("#N/A"), stationRmpp("0"), stationRmpp("DVN2")]).toEqual(["DER1", "DLO2", "DER2", "GLS - CASTEL MAGGIORE", null, null, null]);
  });
  const fogli = [
    { name: "Foglio1", rows: [["Etichette di riga", "Somma di IMPORTO DOVUTO"], ["DER1", 60.3]] },
    { name: "novembre_2026", rows: [H,
      ["06", "05/01/2026", "716", "AB123CD", "DER1 - VALSAMOGGIA", "B", "BIGL. SMARRIT", null, "IMOLA", "09:01", 57.2, 0, 2.58, 0.52, 60.3, "0078"],
      [null, D("2026-11-12"), 308, "EF456GH", "DER2", "B", "RIMINI NORD", null, "RICCIONE", new Date(Date.UTC(1899, 11, 30, 10, 31)), 1.6, null, null, null, null, null], // dovuto vuoto: vale l'importo
      [null, D("2026-11-13"), 309, "ZZ000ZZ", "#N/A", "B", "A", null, "B", null, 2, null, 3.03, null, 5.03, null],
      [null, null, null, null, 0, null, null, null, null, null, null, null, null, null, null, null], // riga vuota della tabella
    ] },
  ];
  it("legge il foglio dei rapporti, non la pivot; dovuto vuoto = importo + spese − versato", () => {
    const l = leggiRmpp(fogli)!;
    expect(l.foglio).toBe("novembre_2026");
    expect(l.righe.map((r) => [r.data, r.rapporto, r.station, r.dovuto, r.oraUscita])).toEqual([["2026-01-05", "716", "DER1", 60.3, "09:01"], ["2026-11-12", "308", "DER2", 1.6, "10:31"], ["2026-11-13", "309", null, 5.03, ""]]);
    const r = riepilogoRmpp(l.righe);
    expect(r.perStation).toEqual({ DER1: 60.3, DER2: 1.6 });
    expect(r.senzaStation.map((x) => x.targa)).toEqual(["ZZ000ZZ"]);
    expect(r.totale).toBe(66.93);
  });
  it("Excel Telepass: foglio RMPP compilato e colonna RMPP del PVT per station", () => {
    const hdr = "ID Transazione;ID Codificato;Movimento;Data;Orario;Importo;Stato;Codice dispositivo;CDC veicolo".split(";");
    const e = elaboraTelepass([hdr, ["x", "y", "Pedaggio", "02/11/2026", "08:00:00", "-2,00", "Da fatturare", "1", ""], ["x", "y", "Pedaggio", "03/11/2026", "08:00:00", "-1,00", "Da fatturare", "2", ""]], new Map([["1", "DER1"], ["2", "DER2"]]));
    const wb = excelTelepass(e, [], leggiRmpp(fogli)!.righe);
    const rm = wb.getWorksheet("RMPP")!;
    expect([rm.getCell("D2").value, rm.getCell("E2").value, rm.getCell("O2").value, rm.getCell("E4").value]).toEqual(["AB123CD", "DER1", 60.3, "#N/A"]);
    const pv = wb.getWorksheet("PVT")!;
    const cR = [...Array(20).keys()].find((c) => pv.getCell(4, c + 1).value === "RMPP")! + 1;
    const riga = (st: string) => [5, 6, 7].find((r) => pv.getCell(r, 1).value === st)!;
    expect(pv.getCell(riga("DER1"), cR).value).toMatchObject({ formula: "SUMIFS(RMPP!$O$2:$O$4,RMPP!$E$2:$E$4,$A5)", result: 60.3 });
    expect((pv.getCell(riga("DER1"), cR + 2).value as { result: number }).result).toBe(62.3); // 2,00 di pedaggi + 60,30 di RMPP
    expect((pv.getCell(riga("DER2"), cR).value as { result: number }).result).toBe(1.6);
  });
});
