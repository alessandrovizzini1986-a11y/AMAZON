import { describe, expect, it } from "vitest";
import { bonusRotta, dcr, entraInClassifica, fasciaDcr, nomeLivello, pacchiRotta, punteggioCredibile, siglaPulita, siglaValida, voto } from "@/domain/arcade";

describe("classifica arcade", () => {
  it("sigla di 3 lettere come nei cabinati", () => {
    expect(siglaPulita("àbc1")).toBe("ABC");
    expect(siglaValida("ABC")).toBe(true);
    expect(siglaValida("AB")).toBe(false);
    expect(siglaValida("A1C")).toBe(false);
    expect(siglaValida("CUL")).toBe(false);
  });
  it("entra in classifica se c'è posto o se batte l'ultimo", () => {
    const top = Array.from({ length: 10 }, (_, i) => ({ sigla: "AAA", punti: 1000 - i * 50 }));
    expect(entraInClassifica(top.slice(0, 3), 10)).toBe(true);
    expect(entraInClassifica(top, 550)).toBe(false);
    expect(entraInClassifica(top, 551)).toBe(true);
    expect(entraInClassifica([], 0)).toBe(false);
  });
  it("rotte: pacchi caricati, DCR, fasce, bonus, voto", () => {
    expect([pacchiRotta(1), pacchiRotta(3)]).toEqual([10, 14]);
    expect([dcr(9, 10), dcr(2, 3), dcr(0, 0)]).toEqual([90, 66.7, 0]);
    expect([fasciaDcr(100), fasciaDcr(92), fasciaDcr(80), fasciaDcr(60)]).toEqual(["FANTASTIC", "GREAT", "FAIR", "POOR"]);
    expect(bonusRotta(2, 100, 0)).toBe(3500);
    expect(bonusRotta(2, 50, 1)).toBe(1000);
    expect(nomeLivello(6)).toBe("VIA EMILIA · GIRO 2");
    expect([voto(1), voto(2), voto(4), voto(6)]).toEqual(["Rookie", "Corriere", "Veterano", "Top DSP"]);
  });
  it("il server scarta punteggi non credibili", () => {
    const ok = { punti: 3200, pacchi: 22, consegne: 18, multe: 2, livello: 2, dcr: 81.8, trascorsiMs: 95_000 };
    expect(punteggioCredibile(ok)).toBeNull();
    expect(punteggioCredibile({ ...ok, dcr: 99 })).toBe("DCR incoerente");
    expect(punteggioCredibile({ ...ok, trascorsiMs: 4_000 })).toBe("partita troppo breve");
    expect(punteggioCredibile({ ...ok, punti: 999_999 })).toBe("punteggio fuori scala");
    expect(punteggioCredibile({ ...ok, livello: 4 })).toBe("livello non raggiunto");
    expect(punteggioCredibile({ ...ok, punti: 90_000 })).toBe("punteggio incoerente");
    expect(punteggioCredibile({ ...ok, consegne: 40 })).toBe("numeri incoerenti");
  });
});
