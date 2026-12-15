import { describe, expect, it } from "vitest";
import { confrontaPersone, eccezioni, fraseRaccordo, residuo, type Blocco } from "@/domain/raccordo";

const rif = { pagina: "Organico", href: "/x", etichetta: "in forza oggi", valore: 10, regola: "", riferimento: true, pezzi: [] };

describe("raccordo dei totali", () => {
  it("il residuo è quello che i pezzi non spiegano", () => {
    const v = { pagina: "Tracking", href: "/y", etichetta: "nel tracking", valore: 12, regola: "", pezzi: [{ testo: "usciti dopo", valore: 3 }, { testo: "assunti dopo", valore: -1 }] };
    expect(residuo(v, rif)).toBe(0);
    expect(fraseRaccordo(v, rif)).toBe("12 = 10 in forza oggi + 3 usciti dopo − 1 assunti dopo");
    expect(residuo({ ...v, valore: 13 }, rif)).toBe(1);
    expect(fraseRaccordo({ ...v, valore: 13 }, rif)).toContain("+ 1 non spiegati");
  });
  it("riferimento, totali a parte e dati mancanti non hanno residuo", () => {
    expect(residuo(rif, rif)).toBeNull();
    expect(residuo({ ...rif, riferimento: false, aParte: true }, rif)).toBeNull();
    expect(residuo({ ...rif, riferimento: false, valore: null }, rif)).toBeNull();
  });
  it("le eccezioni sono i pezzi senza una ragione buona e i residui", () => {
    const b: Blocco = { id: "x", titolo: "Persone", periodo: "", voci: [rif,
      { pagina: "Buste", href: "/b", etichetta: "con busta", valore: 13, regola: "", pezzi: [
        { testo: "usciti", valore: 1 },
        { testo: "senza scheda HR", valore: 2, nomi: ["A (DER1)", "B (DER2)"], eccezione: { causa: "c", azione: "a", href: "/h", impatto: "i" } },
        { testo: "nessuno", valore: 0, eccezione: { causa: "c", azione: "a", href: "/h", impatto: "i" } },
      ] },
      { pagina: "Altro", href: "/z", etichetta: "altro", valore: 11, regola: "", pezzi: [] }] };
    const e = eccezioni(b ? [b] : []);
    expect(e.map((x) => [x.testo, x.quanti])).toEqual([["senza scheda HR", 2], ["differenza che i dati non spiegano", 1]]);
  });
});

describe("abbinamento delle persone", () => {
  const p = (cf: string, nome: string, station = "DLO5") => ({ cf, nome, station });
  it("codice fiscale diverso di pochi caratteri nella stessa station = probabilmente la stessa persona", () => {
    const c = confrontaPersone([p("AAAAAA00A00A000A", "X"), p("CCCCCC00C00C000C", "Z")], [p("AAAAAA00A00A000B", "Y"), p("DDDDDD11D11D111D", "W")]);
    expect(c.coppie.map((x) => [x.a.cf, x.b.cf, x.diversi])).toEqual([["AAAAAA00A00A000A", "AAAAAA00A00A000B", 1]]);
    expect(c.soloA.map((x) => x.cf)).toEqual(["CCCCCC00C00C000C"]);
    expect(c.soloB.map((x) => x.cf)).toEqual(["DDDDDD11D11D111D"]);
  });
  it("stesse parole del nome in un altro ordine = stessa persona, anche senza codice fiscale", () => {
    const c = confrontaPersone([p("?0", "ROSSI MARIO", "DER1")], [p("EEEEEE00E00E000E", "Mario Rossi", "DER1")]);
    expect(c.coppie).toHaveLength(1);
  });
  it("in station diverse e con nomi diversi non si abbina", () => {
    const c = confrontaPersone([p("AAAAAA00A00A000A", "X", "DER1")], [p("AAAAAA00A00A000B", "Y", "DER2")]);
    expect(c.coppie).toHaveLength(0);
  });
});
