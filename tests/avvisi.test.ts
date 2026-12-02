import { describe, it, expect, vi } from "vitest";
import { conAnnulla, lavoroInCorso, segnaLavoro, EV_AVVISO, type Avviso } from "@/lib/avvisi";

// basta un finto window che sappia mandare eventi (Node li ha già)
vi.stubGlobal("window", new EventTarget());

describe("azioni con Annulla", () => {
  const ultimo = () => { let a: Avviso | null = null; window.addEventListener(EV_AVVISO, (e) => { a = (e as CustomEvent<Avviso>).detail; }); return () => a as Avviso | null; };
  it("l'azione parte solo allo scadere; nel frattempo uscire dalla pagina chiede conferma", async () => {
    vi.useFakeTimers(); const preso = ultimo();
    const esegui = vi.fn(async () => {}), prima = vi.fn(), ripristina = vi.fn();
    conAnnulla({ testo: "Riga eliminata", esegui, prima, ripristina, secondi: 6 });
    expect(prima).toHaveBeenCalled(); expect(esegui).not.toHaveBeenCalled(); expect(lavoroInCorso()).toBe(true);
    expect(preso()?.annulla).toBeTypeOf("function");
    await vi.advanceTimersByTimeAsync(6000);
    expect(esegui).toHaveBeenCalledTimes(1); expect(ripristina).not.toHaveBeenCalled(); expect(lavoroInCorso()).toBe(false);
    vi.useRealTimers();
  });
  it("con Annulla l'azione non parte e la riga torna", async () => {
    vi.useFakeTimers(); const preso = ultimo();
    const esegui = vi.fn(async () => {}), ripristina = vi.fn();
    conAnnulla({ testo: "Riga eliminata", esegui, ripristina });
    preso()!.annulla!();
    await vi.advanceTimersByTimeAsync(10000);
    expect(esegui).not.toHaveBeenCalled(); expect(ripristina).toHaveBeenCalledTimes(1); expect(lavoroInCorso()).toBe(false);
    vi.useRealTimers();
  });
  it("se l'azione fallisce la riga torna", async () => {
    vi.useFakeTimers();
    const ripristina = vi.fn();
    conAnnulla({ testo: "x", esegui: async () => { throw new Error("rete"); }, ripristina, secondi: 1 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(ripristina).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
  it("il contatore dei lavori non scende sotto zero", () => { segnaLavoro(-5); expect(lavoroInCorso()).toBe(false); segnaLavoro(1); expect(lavoroInCorso()).toBe(true); segnaLavoro(-1); });
});

describe("aggiornato … fa", () => {
  it("minuti, ore, ieri, giorni", async () => {
    const { tempoFa } = await import("@/components/Aggiornato");
    const ora = Date.parse("2026-12-02T12:00:00Z");
    expect(tempoFa("2026-12-02T11:59:40Z", ora)).toBe("adesso");
    expect(tempoFa("2026-12-02T11:55:00Z", ora)).toBe("5 minuti fa");
    expect(tempoFa("2026-12-02T09:00:00Z", ora)).toBe("3 ore fa");
    expect(tempoFa("2026-12-01T12:00:00Z", ora)).toBe("ieri");
    expect(tempoFa("2026-11-20T12:00:00Z", ora)).toBe("12 giorni fa");
  });
});
