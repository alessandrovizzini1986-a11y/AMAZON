import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SheetGrid } from "@/domain/presenze/grid";

// l'esercizio dei Corsi legge i tracking di questo PC e basta: niente sincronizzazione, niente giorni al sito
const { sincronizza, registra, pacchi } = vi.hoisted(() => ({
  sincronizza: vi.fn(async () => ({ scaricati: 0, caricati: 0, tolti: 0, sito: [] })),
  registra: vi.fn(async () => undefined),
  pacchi: vi.fn(async () => []),
}));
const giorni = Array.from({ length: 30 }, (_, i) => new Date(Date.UTC(2026, 10, i + 1)));
const foglio: SheetGrid = {
  name: "Novembre", formulas: new Set(), notes: new Map(),
  rows: [["Lavoratore", "Codice Fiscale", "Tipo", ...giorni], ["Rossi Mario", "AAAAAA00A00A000A", "Standard", ...giorni.map((_, i) => (i < 5 ? 8 : null))]] as SheetGrid["rows"],
};
vi.mock("@/lib/presenze/archivioLocale", () => ({ tuttiIFile: async () => [{ hash: "h1", nome: "11_Tracking_DER1.xlsx", kind: "TRACKING", station: "DER1", tipo: "SIC", mesi: ["2026-11"], caricatoIl: "2026-12-01T10:00:00.000Z", buffer: new ArrayBuffer(1) }] }));
vi.mock("@/lib/presenze/excelGrid", () => ({ workbookToGrids: async () => [foglio] }));
vi.mock("@/lib/presenze/condivisi", () => ({ sincronizzaCondivisi: sincronizza }));
vi.mock("@/app/(app)/presenze/giorniTracking", () => ({ registraGiorniTracking: registra }));
vi.mock("@/app/(app)/presenze/portaleAmazon", () => ({ righeAmazonPortaleMese: pacchi }));

import { caricaDatiMese, giorniMandati } from "@/lib/presenze/carica";

describe("caricaDatiMese in sola lettura", () => {
  beforeEach(() => vi.clearAllMocks());

  it("legge lo stesso tracking, ma al sito non chiede e non manda niente", async () => {
    const d = await caricaDatiMese("2026-11", undefined, undefined, { soloLettura: true });
    await giorniMandati();
    expect(d.tracking.map((t) => t.fileName)).toEqual(["11_Tracking_DER1.xlsx"]);
    expect(sincronizza).not.toHaveBeenCalled();
    expect(registra).not.toHaveBeenCalled();
    expect(pacchi).not.toHaveBeenCalled();
  });

  it("i controlli restano com'erano: sincronizzano e mandano i giorni", async () => {
    await caricaDatiMese("2026-11");
    await giorniMandati();
    expect(sincronizza).toHaveBeenCalledTimes(1);
    expect(registra).toHaveBeenCalledTimes(1);
    expect(pacchi).toHaveBeenCalledTimes(1);
  });

  it("dopo una lettura sola, chi aspetta l'invio di prima lo trova ancora", async () => {
    await caricaDatiMese("2026-11");
    const prima = giorniMandati();
    await caricaDatiMese("2026-11", undefined, undefined, { soloLettura: true });
    expect(giorniMandati()).toBe(prima);
  });
});
