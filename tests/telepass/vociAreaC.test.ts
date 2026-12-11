import { describe, it, expect } from "vitest";
import { elaboraTelepass, sommaVoci, voceTelepass } from "@/domain/telepass/telepass";

// dati inventati: targhe e codici finti
const hdr = "ID Transazione;ID Codificato;Movimento;Data;Orario;Importo;Stato;Pagamento;Codice dispositivo;CDC veicolo;Targa".split(";");
const riga = (id: string, mov: string, d: string, imp: string, pag: string, disp: string, targa = "", ora = "08:05:09") => [id, "x", mov, d, ora, imp, "Da fatturare", pag, disp, "", targa];

describe("Telepass: pedaggi, Area C e altro", () => {
  it("la voce viene dal movimento; pagata con la targa = Area C", () => {
    expect(voceTelepass("Pedaggio", false)).toBe("pedaggi");
    expect(voceTelepass("Area C Milano", false)).toBe("areaC");
    expect(voceTelepass("Pedaggio", true)).toBe("areaC");
    expect(voceTelepass("Parcheggi Convenzionati/Traghetto Stretto di Messina", false)).toBe("altro");
    expect(voceTelepass(null, false)).toBe("altro");
  });

  it("divide il totale di ogni station e salva gli accessi Area C a 7,50 €", () => {
    const e = elaboraTelepass([
      hdr,
      riga("T1", "Pedaggio", "03/10/2026", "-2,40", "Dispositivo", "1"),
      riga("T2", "Pedaggio", "04/10/2026", "-1,10", "Dispositivo", "2"),
      riga("T3", "Area C Milano", "05/10/2026", "-7,50", "Targa", "1", "AA 000 ZZ"),
      riga("T4", "Area C Milano", "06/10/2026", "-4,50", "Targa", "", "BB111YY", "00:00:01"),
      riga("T5", "Parcheggi Convenzionati/Traghetto Stretto di Messina", "07/10/2026", "-3,00", "Dispositivo", "2"),
    ], new Map([["1", "DER1"], ["2", "DLO4"]]));
    expect(e.voci.DER1).toEqual({ pedaggi: -2.4, areaC: 0, altro: 0 });
    expect(e.voci.DLO4).toEqual({ pedaggi: -1.1, areaC: -15, altro: -3 });
    // le voci sommano al totale di ogni station
    for (const [st, v] of Object.entries(e.voci)) expect(v.pedaggi + v.areaC + v.altro).toBeCloseTo(e.perStation[st]);
    expect(e.accessiAreaC).toEqual([
      { id: "T3", data: "2026-10-05", ora: "08:05", targa: "AA000ZZ", importoFile: null },
      { id: "T4", data: "2026-10-06", ora: "", targa: "BB111YY", importoFile: 4.5 }, // 00:00:01 = a giornata, niente ora
    ]);
  });

  it("sommaVoci somma e arrotonda al centesimo", () => {
    expect(sommaVoci([{ pedaggi: -0.1, areaC: -7.5, altro: 0 }, { pedaggi: -0.2, areaC: 0, altro: -1 }])).toEqual({ pedaggi: -0.3, areaC: -7.5, altro: -1 });
  });

  it("Excel: foglio Voci con gli RMPP nei pedaggi e foglio Area C con gli accessi", async () => {
    const { excelTelepass } = await import("@/lib/telepass/excelTelepass");
    const e = elaboraTelepass([hdr, riga("T1", "Pedaggio", "03/10/2026", "-2,40", "Dispositivo", "1"), riga("T3", "Area C Milano", "05/10/2026", "-7,50", "Targa", "1", "AA000ZZ")], new Map([["1", "DLO4"]]));
    const wb = excelTelepass(e, [], [{ data: "2026-10-02", rapporto: "R1", targa: "CC222XX", dsFile: "DLO4", station: "DLO4", classe: "A", entrata: "", oraEntrata: "", uscita: "", oraUscita: "", importo: 5, versato: 0, speseFisse: 0, speseVisura: 0, dovuto: 5, progressivo: "" }]);
    const vo = wb.getWorksheet("Voci")!;
    expect([vo.getCell("A2").value, vo.getCell("B2").value, vo.getCell("C2").value, vo.getCell("D2").value]).toEqual(["DLO4", -7.4, -7.5, 0]);
    expect((vo.getCell("E2").value as { result: number }).result).toBe(-14.9);
    const ac = wb.getWorksheet("Area C")!;
    expect([ac.getCell("A2").value, ac.getCell("D2").value, ac.getCell("F2").value]).toEqual(["T3", "AA000ZZ", 7.5]);
  });
});
