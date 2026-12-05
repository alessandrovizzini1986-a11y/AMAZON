import { describe, expect, it } from "vitest";
import { entraInClassifica, punteggioCredibile, siglaPulita, siglaValida, voto } from "@/domain/arcade";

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
  it("voti", () => {
    expect([voto(0), voto(500), voto(1500), voto(3000)]).toEqual(["Rookie", "Corriere", "Veterano", "Top DSP"]);
  });
  it("il server scarta punteggi non credibili", () => {
    const ok = { punti: 1200, pacchi: 30, consegne: 8, multe: 2, trascorsiMs: 95_000 };
    expect(punteggioCredibile(ok)).toBeNull();
    expect(punteggioCredibile({ ...ok, trascorsiMs: 20_000 })).toBe("partita troppo breve");
    expect(punteggioCredibile({ ...ok, punti: 99_999 })).toBe("punteggio fuori scala");
    expect(punteggioCredibile({ ...ok, punti: 9000, pacchi: 0, consegne: 0 })).toBe("punteggio incoerente");
    expect(punteggioCredibile({ ...ok, consegne: 40 })).toBe("numeri incoerenti");
  });
});
