import { describe, expect, it } from "vitest";
import { inFila, MOTIVI_CONSEGNE, MOTIVI_RITIRI, motivoConsegna, motivoRitiro, sommaMotivi } from "@/domain/gls/motivi";

describe("perché non è stata consegnata", () => {
  it("riconosce i testi della stampa, anche tagliati", () => {
    expect(["ASSENTE AL PRIMO PASSAGGIO", "Rifiutato ", "IMPORTO NON DISPONIBILE 1' PASSAGG", "IMPORTO NON DISPONIBILE 2' PASSAGG", ""].map(motivoConsegna)).toEqual(["assente1", "rifiutato", "importo", "importo", "senzaEsito"]);
  });
  it("un nome di persona non esce mai: diventa «altro»", () => {
    expect(motivoConsegna("PROVA INVENTATA")).toBe("altro");
    const ids = new Set(MOTIVI_CONSEGNE.map((m) => m.id));
    for (const t of ["PROVA INVENTATA", "SPEDIZIONE NON CONSEGNATA", "X", "CHIUSURA ESERCIZIO", "PROBLEMI IN DISTRIBUZIONE"]) expect(ids.has(motivoConsegna(t))).toBe(true);
  });
});
describe("perché il ritiro non è stato fatto", () => {
  it("vale il codice; senza esito è un ritiro che nessuno ha chiuso, qualunque sia il codice", () => {
    expect([motivoRitiro("N", "03"), motivoRitiro("N", "21"), motivoRitiro("", "00"), motivoRitiro("N", "99")]).toEqual(["niente", "indirizzo", "senzaEsito", "altro"]);
    const ids = new Set(MOTIVI_RITIRI.map((m) => m.id));
    for (let c = 0; c < 30; c++) expect(ids.has(motivoRitiro("N", String(c).padStart(2, "0")))).toBe(true);
  });
});
it("in fila dal più frequente, «altri» in fondo, e la somma torna", () => {
  const c = sommaMotivi([{ assente1: 3, altro: 9 }, null, { assente1: 2, rifiutato: 7, sconosciutoDelFuturo: 1 }]);
  const f = inFila(c, MOTIVI_CONSEGNE);
  expect(f.map((x) => [x.id, x.quanti])).toEqual([["rifiutato", 7], ["assente1", 5], ["altro", 10]]);
  expect(f.reduce((a, x) => a + x.quanti, 0)).toBe(22);
});
