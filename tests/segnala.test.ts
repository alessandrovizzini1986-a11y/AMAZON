import { describe, it, expect } from "vitest";
import { allegatiNonValidi, MAX_ALLEGATO, titoloMessaggio } from "@/domain/segnala";

// «Richieste modifica», senza assistente (titolare 21 e 28/12/2026). Dati inventati.
describe("richieste di modifica scritte a mano", () => {
  it("il titolo dice il tipo e l'inizio del testo, su una riga", () => {
    expect(titoloMessaggio("ERRORE", "La verifica\n dice che manca   il file")).toBe("Errore: La verifica dice che manca il file");
    expect(titoloMessaggio("MODIFICA", "x".repeat(200)).length).toBeLessThanOrEqual(101);
    expect(titoloMessaggio("SUGGERIMENTO", "si può vedere anche il sabato?")).toBe("Suggerimento: si può vedere anche il sabato?");
    expect(titoloMessaggio("ALTRO", "ciao a tutti")).toBe("Messaggio: ciao a tutti");
  });
  it("allegati: al massimo 5, 3,5 MB l'uno, 4 MB in tutto", () => {
    const f = (size: number, name = "a.png") => ({ name, size });
    expect(allegatiNonValidi([])).toBeNull();
    expect(allegatiNonValidi([f(1000), f(2000)])).toBeNull();
    expect(allegatiNonValidi(Array.from({ length: 6 }, () => f(10)))).toMatch(/massimo 5/);
    expect(allegatiNonValidi([f(MAX_ALLEGATO + 1, "grande.xlsx")])).toMatch(/grande\.xlsx/);
    expect(allegatiNonValidi([f(MAX_ALLEGATO), f(1024 * 1024)])).toMatch(/4 MB per richiesta/);
  });
});
