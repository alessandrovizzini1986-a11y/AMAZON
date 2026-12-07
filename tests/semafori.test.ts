import { describe, expect, it } from "vitest";
import { dataLeggibile, fineDato, giorniIndietro, livello, ordinaSemafori, statoCaricamento } from "@/domain/semafori";

describe("semafori", () => {
  it("livello dai casi", () => {
    expect(livello(null)).toBe("nd"); expect(livello(0)).toBe("ok"); expect(livello(3)).toBe("guarda"); expect(livello(3, true)).toBe("rosso");
  });
  it("ordina: rossi, gialli, senza dato, verdi", () => {
    expect(ordinaSemafori([{ livello: "ok" as const, n: 1 }, { livello: "guarda" as const, n: 2 }, { livello: "rosso" as const, n: 3 }, { livello: "nd" as const, n: 4 }, { livello: "guarda" as const, n: 5 }]).map((x) => x.n)).toEqual([3, 2, 5, 4, 1]);
  });
  it("fine del dato e giorni indietro", () => {
    expect(fineDato("2026-11")).toBe("2026-11-30"); expect(fineDato("2026-02")).toBe("2026-02-28"); expect(fineDato("2026-11-21")).toBe("2026-11-21"); expect(fineDato("boh")).toBeNull();
    expect(giorniIndietro("2026-11", "2026-12-07")).toBe(7); expect(giorniIndietro("2026-12", "2026-12-07")).toBe(0); expect(giorniIndietro(null, "2026-12-07")).toBeNull();
  });
  it("stato di un caricamento", () => {
    expect(statoCaricamento("2026-11", "2026-12-07", 45)).toBe("ok"); expect(statoCaricamento("2026-09", "2026-12-07", 45)).toBe("guarda"); expect(statoCaricamento(null, "2026-12-07", 45)).toBe("nd");
  });
  it("date leggibili", () => {
    expect(dataLeggibile("2026-11")).toBe("novembre 2026"); expect(dataLeggibile("2026-11-28")).toBe("28/11/2026"); expect(dataLeggibile(null)).toBe("mai caricato");
  });
});
