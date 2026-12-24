import { describe, expect, it } from "vitest";
import { rispostaDaFare } from "@/app/(app)/home/sintesi";
import { contoAvvisi } from "@/domain/notifiche";

const base = { lavoriAperti: 0, lavoriNonLetti: false, resta: false, avvisiUrgenti: 0 };
const frase = (x: Partial<Parameters<typeof rispostaDaFare>[0]>) => rispostaDaFare({ ...base, ...x }).map((p) => p.testo).join("");
const dec = (quante: number, urgenti = 0, nonLette: string[] = [], senzaDato = 0) => ({ quante, urgenti, nonLette, senzaDato });

describe("Da fare: la frase in testa", () => {
  it("al titolare dice decisioni, urgenti, lavori e avvisi, ognuno con il suo collegamento", () => {
    expect(frase({ decisioni: dec(12, 3), lavoriAperti: 4 })).toBe("Hai 12 cose da decidere (3 urgenti) e 4 lavori aperti.");
    expect(frase({ decisioni: dec(1, 1), lavoriAperti: 1, avvisiUrgenti: 1 })).toBe("Hai una cosa da decidere (una urgente), un lavoro aperto e un avviso urgente.");
    expect(rispostaDaFare({ ...base, decisioni: dec(2), lavoriAperti: 2, avvisiUrgenti: 2 }).flatMap((p) => p.href ?? [])).toEqual(["#decisioni", "#dafare", "#avvisi"]);
  });
  it("agli altri niente decisioni", () => {
    expect(frase({ lavoriAperti: 3 })).toBe("Hai 3 lavori aperti.");
    expect(frase({})).toBe("Nessun lavoro aperto.");
  });
  it("gli zeri si dicono a parole, mai accanto a un avviso urgente", () => {
    expect(frase({ decisioni: dec(0) })).toBe("Niente da decidere e nessun lavoro aperto.");
    expect(frase({ decisioni: dec(0), lavoriAperti: 2 })).toBe("Hai 2 lavori aperti. Niente da decidere.");
    expect(frase({ decisioni: dec(5) })).toBe("Hai 5 cose da decidere. Nessun lavoro aperto.");
    expect(frase({ avvisiUrgenti: 1 })).toBe("Hai un avviso urgente.");
    expect(frase({ resta: true })).toBe("I lavori sono fatti, ma resta qualcosa di aperto.");
  });
  it("un controllo senza dato non è un controllo a posto: «niente da decidere» non si dice", () => {
    expect(frase({ decisioni: dec(0, 0, [], 3) })).toBe("Nessun lavoro aperto. Nei controlli che ho potuto fare non c'è niente da decidere: 3 sono senza dato.");
    expect(frase({ decisioni: dec(0, 0, [], 1), lavoriAperti: 2 })).toBe("Hai 2 lavori aperti. Nei controlli che ho potuto fare non c'è niente da decidere: uno è senza dato.");
    expect(rispostaDaFare({ ...base, decisioni: dec(0, 0, [], 3) }).flatMap((p) => p.href ?? [])).toEqual(["/controlli"]);
    // con una fonte non letta basta quella frase, e accanto a un avviso urgente nessuno zero
    expect(frase({ decisioni: dec(0, 0, ["i doppioni"], 3) })).not.toContain("niente da decidere");
    expect(frase({ decisioni: dec(0, 0, [], 3), avvisiUrgenti: 1 })).toBe("Hai un avviso urgente.");
  });
  it("quello che non si è letto si dice e non diventa zero", () => {
    const senzaCoda = rispostaDaFare({ ...base, decisioni: null, lavoriAperti: 2 });
    expect(senzaCoda.map((p) => p.testo).join("")).toBe("Hai 2 lavori aperti. Le decisioni non riesco a leggerle adesso.");
    expect(senzaCoda.some((p) => p.href === "#decisioni")).toBe(false);
    expect(frase({ decisioni: dec(0, 0, ["i controlli", "i doppioni"]) })).toBe("Nessun lavoro aperto. Le decisioni possono essere di più: non riesco a leggere i controlli e i doppioni.");
    expect(frase({ lavoriNonLetti: true })).toBe("Di qualche lavoro non riesco a leggere a che punto è.");
  });
});

describe("avvisi personali: quanti sono davvero", () => {
  const dieci = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` }));
  it("conta anche quelli più vecchi che in pagina non ci stanno", () => {
    expect(contoAvvisi(dieci, [], 14)).toEqual({ nonLetti: 14, piuVecchi: 4 });
    expect(contoAvvisi(dieci, ["n0", "n3"], 14)).toEqual({ nonLetti: 12, piuVecchi: 4 });
    expect(contoAvvisi(dieci.slice(0, 3), [], 3)).toEqual({ nonLetti: 3, piuVecchi: 0 });
  });
  it("un avviso chiuso che il sito ha già tolto non si conta due volte; senza il totale valgono quelli in pagina", () => {
    expect(contoAvvisi(dieci, ["vecchio"], 13)).toEqual({ nonLetti: 13, piuVecchi: 3 });
    expect(contoAvvisi(dieci.slice(0, 4), ["n1"], 0)).toEqual({ nonLetti: 3, piuVecchi: 0 });
  });
});
