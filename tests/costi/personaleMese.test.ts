import { describe, expect, it } from "vitest";
import { costoPersonaleMesi } from "@/domain/costi/personaleMese";

const t = (n: number) => n * 1000;

describe("costoPersonaleMesi: una regola per Conto economico e Cruscotto", () => {
  it("la contabilità vale per popolazione: senza STD in contabilità resta la stima STD", () => {
    const r = costoPersonaleMesi(["2026-03"], {
      contabilita: [{ mese: "2026-03", ds: "PRV1", gruppo: "PERSONALE_SIC", importo: 100 }],
      ric: [],
      stime: [{ mese: "2026-03", pop: "STD", station: "PRV1", importo: 40, creataIl: t(1), regolaNuova: false }],
    });
    expect(r).toEqual([
      { mese: "2026-03", pop: "SIC", ds: "PRV1", importo: 100, fonte: "contabilità" },
      { mese: "2026-03", pop: "STD", ds: "PRV1", importo: 40, fonte: "stima" },
    ]);
  });

  it("SIC: la riconciliazione salvata sul mese prima (paga del 27 di M) vale per M", () => {
    const r = costoPersonaleMesi(["2026-04"], {
      contabilita: [],
      ric: [{ mese: "2026-03", pop: "SIC", station: "PRV1", importo: 90, creataIl: t(1) }],
      stime: [{ mese: "2026-04", pop: "SIC", station: "PRV1", importo: 80, creataIl: t(1), regolaNuova: true }],
    });
    expect(r).toEqual([{ mese: "2026-04", pop: "SIC", ds: "PRV1", importo: 90, fonte: "consuntivo" }]);
  });

  it("SIC senza riconciliazione: stima nuova di M, oppure stima vecchia di M-1; vale l'ultima versione", () => {
    const stime = [
      { mese: "2026-04", pop: "SIC" as const, station: "PRV1", importo: 10, creataIl: t(1), regolaNuova: true },
      { mese: "2026-04", pop: "SIC" as const, station: "PRV1", importo: 12, creataIl: t(2), regolaNuova: true },
      { mese: "2026-04", pop: "SIC" as const, station: "PRV1", importo: 99, creataIl: t(3), regolaNuova: false },
    ];
    expect(costoPersonaleMesi(["2026-04"], { contabilita: [], ric: [], stime: stime.slice(0, 2) })[0].importo).toBe(12);
    // la stima vecchia di aprile è la busta pagata a maggio
    expect(costoPersonaleMesi(["2026-05"], { contabilita: [], ric: [], stime: [stime[2]] })).toEqual([{ mese: "2026-05", pop: "SIC", ds: "PRV1", importo: 99, fonte: "stima" }]);
  });
});
