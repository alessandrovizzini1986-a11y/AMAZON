import { describe, expect, it } from "vitest";
import { fraseDriver, totaleDriver } from "@/app/(app)/costo-pacco/driver/sintesi";

const r = (transporterId: string, spediti: number, costoDiretto: number | null) => ({ transporterId, spediti, consegnati: spediti, dnr: 0, conCosto: costoDiretto !== null, costoDiretto: costoDiretto ?? 0, quotaStruttura: 10 });

describe("Costo per pacco, autista per autista: la frase in testa", () => {
  it("dice il costo, e su quanti autisti è fatto il conto", () => {
    expect(fraseDriver(totaleDriver([r("a", 100, 90)]), "2026-11", "")).toBe("A novembre 2026 un pacco costa in media 1,000 €, furgoni e spese compresi.");
    expect(fraseDriver(totaleDriver([r("a", 100, 90), r("b", 50, null)]), "2026-11", "DER1")).toBe("A novembre 2026 un pacco degli autisti di DER1 costa in media 1,000 €, furgoni e spese compresi. Il conto è su 1 dei 2 autisti: degli altri il costo manca.");
  });
  it("un mese non finito, senza spese o senza pacchi non diventa un numero sicuro", () => {
    expect(fraseDriver(totaleDriver([r("a", 100, 90)]), "2026-12", "", "22/12/2026")).toBe("Per ora, con i pacchi fino al 22/12/2026, un pacco costa in media 1,000 €, furgoni e spese compresi.");
    expect(fraseDriver(totaleDriver([{ ...r("a", 100, 90), quotaStruttura: 0 }]), "2026-11", "")).toBe("A novembre 2026 un pacco costa in media 0,900 €, ma solo per le persone: furgoni e spese mancano.");
    expect(fraseDriver(null, "2026-11", "DER1")).toBe("Di novembre 2026, per DER1, non ho pacchi di nessun autista.");
  });
  it("senza il costo delle persone non dà un numero", () => {
    expect(fraseDriver(totaleDriver([r("a", 100, null)]), "2026-11", "")).toMatch(/^Quanto costa un pacco non lo so ancora/);
  });
});
