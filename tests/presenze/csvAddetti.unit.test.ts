import { describe, expect, it } from "vitest";
import { coperturaMese, csvAddetti, nomeCsvAddetti, righeAddetti, type RigaDriverGiorno } from "@/domain/presenze/csvAddetti";
import { isFlexHeader, parseFlexRows } from "@/domain/presenze/flex";

const r = (x: Partial<RigaDriverGiorno>): RigaDriverGiorno => ({ data: "2026-12-14", stazione: "DER1", transporterId: "A1", nome: "Rita Viola", spediti: 100, consegnati: 98, dnr: 1, rts: 2, ...x });

describe("CSV «Addetti alla consegna» dal giro del portale", () => {
  it("ha le colonne di Amazon e il sito lo rilegge come un CSV Amazon", () => {
    const testo = csvAddetti([r({}), r({ transporterId: "B2", nome: 'Verdi, "Gino"', stazione: "DLO2", spediti: 0, consegnati: 0, dnr: 0, rts: 0 })], true);
    expect(testo.startsWith("\uFEFFStation,Data,Nome dell’addetto alla consegna,ID addetto alle consegne,Pacchi consegnati,Pacchi spediti,DCR,")).toBe(true);
    const linee = testo.trim().split("\r\n");
    expect(linee[1]).toBe("DER1,2026-12-14,Rita Viola,A1,98,100,98.00%,2,1,10204,2.00%,20000");
    expect(linee[2]).toBe('DLO2,2026-12-14,"Verdi, ""Gino""",B2,0,0,0.00%,0,0,0,0.00%,0');
    const tabella = [linee[0].replace("\uFEFF", "").split(","), linee[1].split(",")];
    expect(isFlexHeader(tabella[0])).toBe(true);
    expect(parseFlexRows(tabella, "Addetti_alla_consegna_2026-12.csv").rows).toEqual([{ station: "DER1", data: "2026-12-14", nome: "Rita Viola", driverId: "A1", pacchi: 98, spediti: 100 }]);
  });
  it("senza la colonna Station per una station sola", () => {
    expect(csvAddetti([r({})], false).split("\r\n")[1]).toBe("2026-12-14,Rita Viola,A1,98,100,98.00%,2,1,10204,2.00%,20000");
  });
  it("le station figlie finiscono nella madre, lo stesso driver si somma", () => {
    const x = righeAddetti([r({ stazione: "DVN1", spediti: 50, consegnati: 50, dnr: 0, rts: 0 }), r({ stazione: "DVN5", spediti: 30, consegnati: 29, dnr: 1, rts: 1 }), r({ stazione: "DLZ3", transporterId: "C3", nome: "Ugo Blu" })]);
    expect(x).toEqual([
      { data: "2026-12-14", stazione: "DLZ2", transporterId: "C3", nome: "Ugo Blu", spediti: 100, consegnati: 98, dnr: 1, rts: 2 },
      { data: "2026-12-14", stazione: "DVN1", transporterId: "A1", nome: "Rita Viola", spediti: 80, consegnati: 79, dnr: 1, rts: 1 },
    ]);
  });
});

describe("Fino a che giorno arriva il mese", () => {
  const DS = ["DER1", "DVN1"];
  it("mese in corso: parziale, fino al giorno letto da tutte, con i giorni mancanti", () => {
    const c = coperturaMese("2026-12", ["DER1|2026-12-01", "DER1|2026-12-02", "DER1|2026-12-03", "DVN1|2026-12-01", "DVN5|2026-12-02", "DER1|2026-11-30"], "2026-12-04", DS);
    expect(c.ultimoAtteso).toBe("2026-12-03");
    expect(c.completo).toBe(false);
    expect(c.finoAl).toBe("2026-12-02");
    expect(c.station[1]).toEqual({ stazione: "DVN1", finoAl: "2026-12-02", coperti: [1, 2], mancanti: [3] });
    expect(nomeCsvAddetti(c, null)).toBe("Addetti_alla_consegna_2026-12_fino_al_02-12.csv");
    expect(nomeCsvAddetti(c, "DER1")).toBe("DER1_Addetti_alla_consegna_2026-12_fino_al_03-12.csv");
  });
  it("mese finito e tutto letto: completo; un giorno non letto lo rende parziale", () => {
    const giorni = (st: string, salta = 0) => Array.from({ length: 30 }, (_, i) => i + 1).filter((n) => n !== salta).map((n) => `${st}|2026-11-${String(n).padStart(2, "0")}`);
    const pieno = coperturaMese("2026-11", [...giorni("DER1"), ...giorni("DVN1")], "2026-12-16", DS);
    expect(pieno.completo).toBe(true);
    expect(nomeCsvAddetti(pieno, null)).toBe("Addetti_alla_consegna_2026-11_completo.csv");
    expect(nomeCsvAddetti(pieno, "DVN1")).toBe("DVN1_Addetti_alla_consegna_2026-11_completo.csv");
    const buco = coperturaMese("2026-11", [...giorni("DER1"), ...giorni("DVN1", 12)], "2026-12-16", DS);
    expect(buco.completo).toBe(false);
    expect(buco.station[1].mancanti).toEqual([12]);
  });
  it("mese futuro o senza dati: niente atteso, niente inventato", () => {
    const c = coperturaMese("2027-01", [], "2026-12-16", DS);
    expect(c.ultimoAtteso).toBeNull();
    expect(c.finoAl).toBeNull();
    expect(nomeCsvAddetti(c, null)).toBe("Addetti_alla_consegna_2027-01_vuoto.csv");
  });
});
