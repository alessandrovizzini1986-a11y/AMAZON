import { describe, expect, it } from "vitest";
import { fraseControlli } from "@/app/(app)/controlli/sintesi";
import { fraseAnomalie } from "@/app/(app)/controlli/anomalie/sintesi";
import { fraseBlocco, fraseTotali } from "@/app/(app)/controlli/totali/sintesi";
import type { Blocco, Pezzo } from "@/domain/raccordo";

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
  });
});

describe("Anomalie per rotta: la risposta in testa", () => {
  it("sì, no, e «non so dirlo» senza un mese completo (mai zero)", () => {
    expect(fraseAnomalie({ mese: "ottobre 2026", quante: 2, nonGiudicate: 0 })).toBe("Sì: a ottobre 2026 ci sono 2 numeri fuori dal solito.");
    expect(fraseAnomalie({ mese: "agosto 2026", quante: 0, nonGiudicate: 1 })).toBe("No: ad agosto 2026 non c'è niente fuori dal solito. 1 station non è giudicata: i dati di quel mese non sono completi.");
    expect(fraseAnomalie(null)).toMatch(/^Non so dirlo/);
  });
});
