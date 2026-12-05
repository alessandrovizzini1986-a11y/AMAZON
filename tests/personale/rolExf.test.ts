import { describe, expect, it } from "vitest";
import { finestraRolExf, rolExfDaGodere, type FineAnno, type RateiCompleti } from "@/domain/personale/buste";

const r = (x: Partial<RateiCompleti>): RateiCompleti => ({ mese: "2026-11", station: "DER1", gruppo: "SIC", codice: "1", nome: "Prova Uno", qualifica: "Autista", ferieUnita: "GG", ferieSaldo: 0, ferieMatur: 0, ferieGoduto: 0, rolSaldo: 0, exfestSaldo: 0, rolMatur: 0, exfestMatur: 0, ...x });
const fa = (rol: number, ex: number): FineAnno => ({ mesiMancanti: 1, stimato: false, ferie: { oggi: 0, mensile: 0, fineAnno: 0 }, rol: { oggi: rol - 3.33, mensile: 3.33, fineAnno: rol }, exfest: { oggi: ex - 2.67, mensile: 2.67, fineAnno: ex } });

describe("ROL ed ex festività da far godere entro il 31 marzo", () => {
  it("finestra da dicembre a marzo", () => {
    expect(finestraRolExf("2026-12-05")).toEqual({ anno: 2026, scadenza: "2027-03-31", mesiRestanti: 4 });
    expect(finestraRolExf("2027-02-10")).toEqual({ anno: 2026, scadenza: "2027-03-31", mesiRestanti: 2 });
    expect(finestraRolExf("2027-04-01")).toBeNull();
    expect(finestraRolExf("2026-11-30")).toBeNull();
  });
  it("busta dell'anno: residuo previsto al 31/12; busta di gennaio: saldo − maturato nuovo (goduto scalato dal vecchio)", () => {
    const l = rolExfDaGodere([
      r({ codice: "1", rolSaldo: 20, exfestSaldo: 10 }),
      r({ codice: "2", mese: "2027-01", rolSaldo: 6.33, rolMatur: 3.33, exfestSaldo: 2.67, exfestMatur: 2.67 }),
      r({ codice: "3", gruppo: "STD", rolSaldo: 50 }),
      r({ codice: "4", rolSaldo: -5, exfestSaldo: -1 }),
    ], { "DER1|SIC|1": fa(23.33, 12.67), "DER1|SIC|4": fa(-1.67, 1.67) }, 2026);
    expect(l.map((x) => [x.codice, x.rol, x.exfest])).toEqual([["1", 23.33, 12.67], ["2", 3, 0], ["4", 0, 1.67]]);
  });
});
