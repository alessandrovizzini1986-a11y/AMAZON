import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { conAnnulla } from "@/lib/avvisi";

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal("window", { dispatchEvent: () => true }); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

/** Un'azione con «Annulla» che il server rifiuta: la riga torna, e non si va avanti come se fosse fatta. */
describe("azione con Annulla", () => {
  const prova = async (esegui: () => Promise<unknown>) => {
    const ripristina = vi.fn(), dopo = vi.fn();
    conAnnulla({ testo: "Tolto", esegui, ripristina, dopo });
    await vi.runAllTimersAsync();
    return { ripristinata: ripristina.mock.calls.length, fatta: dopo.mock.calls.length };
  };
  it("riuscita: va avanti", async () => { expect(await prova(async () => undefined)).toEqual({ ripristinata: 0, fatta: 1 }); });
  it("rifiutata dal server con { errore }: torna com'era", async () => { expect(await prova(async () => ({ errore: "Questo lo può fare solo il titolare." }))).toEqual({ ripristinata: 1, fatta: 0 }); });
  it("senza risposta: torna com'era", async () => { expect(await prova(async () => { throw new TypeError("Failed to fetch"); })).toEqual({ ripristinata: 1, fatta: 0 }); });
});
