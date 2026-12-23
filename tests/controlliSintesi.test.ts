import { describe, expect, it } from "vitest";
import { fraseControlli } from "@/app/(app)/controlli/sintesi";
import { fraseAnomalie } from "@/app/(app)/controlli/anomalie/sintesi";
import { fraseBlocco, fraseRotteHarmony, fraseTotali } from "@/app/(app)/controlli/totali/sintesi";
import type { Blocco, Pezzo } from "@/domain/raccordo";
import { anomalie, stationGiudicate, type Punto } from "@/domain/anomalie";

describe("Tutti i controlli: la risposta in testa", () => {
  it("conta i controlli e dice quanti non si possono fare", () => {
    expect(fraseControlli(["rosso", "rosso", "guarda", "nd", "ok"]).testo).toBe("2 controlli da sistemare e 1 da guardare, su 5. 1 non si può fare perché manca un dato.");
    expect(fraseControlli(["guarda", "ok"]).testo).toBe("Niente da sistemare, 1 controllo da guardare, su 2.");
  });
  it("«tutto a posto» solo senza casi e senza controlli grigi", () => {
    expect(fraseControlli(["ok", "ok"])).toEqual({ testo: "Tutto a posto: 2 controlli e nessun caso aperto.", tuttoOk: true });
    expect(fraseControlli(["ok", "nd"]).tuttoOk).toBe(false);
    expect(fraseControlli([]).tuttoOk).toBe(false);
  });
});

describe("Totali a confronto: i totali tornano?", () => {
  const blocco = (id: string, altro: number | null, pezzi: Pezzo[] = []): Blocco => ({ id, titolo: id, periodo: "", voci: [
    { pagina: "A", href: "/", etichetta: "a", valore: 10, regola: "", riferimento: true, pezzi: [] }, { pagina: "B", href: "/", etichetta: "b", valore: altro, regola: "", pezzi },
    { pagina: "C", href: "/", etichetta: "c", valore: 3, regola: "", aParte: true, pezzi: [] },
  ] });
  const tre = (b: Blocco) => [b, blocco("std", 10), blocco("mezzi", 10)];
  it("sì, no, e «non so» quando manca un dato o un file intero", () => {
    expect(fraseTotali(tre(blocco("sic", 10))).testo).toBe("Sì, i totali tornano tutti.");
    expect(fraseTotali(tre(blocco("sic", 12))).testo).toBe("No: 1 totale non torna e c'è 1 eccezione da sistemare.");
    expect(fraseTotali(tre(blocco("sic", null))).testo).toBe("Non so dirlo per tutti: a 1 totale manca un dato. Gli altri tornano.");
    expect(fraseTotali([blocco("sic", 10), blocco("mezzi", 10)]).testo).toBe("Non so dirlo per tutti: non si confronta Persone STD perché manca il file. Gli altri tornano.");
  });
  it("una differenza spiegata ma da sistemare è un'eccezione, non un totale che non torna", () => {
    const e = blocco("sic", 12, [{ testo: "prova", valore: 2, eccezione: { causa: "", azione: "", href: "/", impatto: "" } }]);
    expect(fraseTotali(tre(e))).toEqual({ testo: "Sì, i totali tornano, ma con 1 eccezione da sistemare.", tono: "warn" });
  });
  it("il riassunto di una grandezza chiusa", () => {
    expect(fraseBlocco(blocco("sic", 10))).toBe("1 totale a confronto: torna");
    expect(fraseBlocco(blocco("sic", null))).toBe("1 totale a confronto: a 1 manca un dato");
    expect(fraseRotteHarmony(1, 0)).toBe("1 confronto tra settimana e station: uguale");
    expect(fraseRotteHarmony(1, 1)).toBe("1 confronto tra settimana e station: con una differenza");
    expect(fraseRotteHarmony(5, 0)).toBe("5 confronti tra settimana e station: tutti uguali");
  });
});

describe("Anomalie per rotta: la risposta in testa", () => {
  it("sì, no, e «non so dirlo» senza un mese completo (mai zero)", () => {
    expect(fraseAnomalie({ mese: "ottobre 2026", quante: 2, giudicate: 7, nonGiudicate: 0 })).toBe("Sì: a ottobre 2026 ci sono 2 numeri fuori dal solito.");
    expect(fraseAnomalie({ mese: "agosto 2026", quante: 0, giudicate: 7, nonGiudicate: 0 })).toBe("No: ad agosto 2026 non c'è niente fuori dal solito.");
    expect(fraseAnomalie({ mese: "agosto 2026", quante: 0, giudicate: 6, nonGiudicate: 1 })).toBe("No: tra le 6 station che si possono giudicare, ad agosto 2026 non c'è niente fuori dal solito. 1 station non si può giudicare: i dati non sono completi.");
    expect(fraseAnomalie(null)).toMatch(/^Non so dirlo/);
  });
  it("un mese con due station complete non si giudica: «non so dirlo», non «no»", () => {
    const punto = (ds: string, mese: string): Punto => ({ ds, mese, metrica: "personaleRotta", num: 1000, rotte: 10, stima: false });
    const quattro = ["DS1", "DS2", "DS3", "DS4"], prima = ["2026-07", "2026-08", "2026-09"].flatMap((m) => quattro.map((d) => punto(d, m)));
    const due = [...prima, punto("DS1", "2026-10"), punto("DS2", "2026-10")];
    expect(anomalie(due, "2026-10")).toEqual([]);
    expect(stationGiudicate(due, "2026-10")).toEqual([]);
    expect(fraseAnomalie({ mese: "ottobre 2026", quante: 0, giudicate: 0, nonGiudicate: 7 })).toBe("Non so dirlo: a ottobre 2026 ci sono troppo poche station con i dati completi, di quel mese e dei mesi prima, per fare il confronto.");
    // con quattro station complete si giudicano; una quinta senza storia no
    const piu = [...prima, ...quattro.map((d) => punto(d, "2026-10")), punto("DS5", "2026-10")];
    expect(stationGiudicate(piu, "2026-10")).toEqual(quattro);
  });
});
