import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { giornoPromemoriaStima, promemoriaStima } from "@/domain/flotta/promemoriaStima";

describe("promemoria della stima costi dei mezzi", () => {
  it("è il lunedì dell'ultima settimana del mese", () => {
    expect(giornoPromemoriaStima("2026-12")).toBe("2026-12-28");
    expect(giornoPromemoriaStima("2027-01")).toBe("2027-01-25");
    expect(giornoPromemoriaStima("2027-02")).toBe("2027-02-22");
  });
  it("se il mese finisce di lunedì o martedì vale la settimana prima", () => {
    expect(giornoPromemoriaStima("2027-05")).toBe("2027-05-24"); // finisce di lunedì
    expect(giornoPromemoriaStima("2027-08")).toBe("2027-08-23"); // finisce di martedì
  });
  it("se il lunedì è festa vale il primo giorno di lavoro dopo", () => {
    expect(giornoPromemoriaStima("2027-03")).toBe("2027-03-30"); // il 29 è il Lunedì dell'Angelo
  });
  it("per dieci anni è sempre un giorno di lavoro, dentro il mese e nell'ultima settimana o poco più", () => {
    for (let a = 2026; a < 2036; a++) for (let m = 1; m <= 12; m++) {
      const mese = `${a}-${String(m).padStart(2, "0")}`, d = giornoPromemoriaStima(mese), fine = new Date(Date.UTC(a, m, 0)).getUTCDate();
      expect(d.slice(0, 7)).toBe(mese);
      expect([1, 2, 3, 4, 5]).toContain(new Date(`${d}T12:00:00Z`).getUTCDay());
      expect(fine - Number(d.slice(8))).toBeGreaterThanOrEqual(0);
      expect(fine - Number(d.slice(8))).toBeLessThanOrEqual(8);
    }
  });
  it("prima di quel giorno tace, dopo si recupera fino a fine mese", () => {
    expect(promemoriaStima("2026-12-27", null)).toBeNull();
    expect(promemoriaStima("2026-12-28", "2026-12-23")).toMatchObject({ titolo: "È ora di mandare la stima costi dei mezzi di dicembre", href: "/vehicles/costi" });
    expect(promemoriaStima("2026-12-28", "2026-12-23")!.testo).toContain("è del 23/12");
    expect(promemoriaStima("2026-12-31", null)!.testo).toContain("Prima controlla");
    expect(promemoriaStima("2027-01-01", null)).toBeNull();
  });
  it("parte con i promemoria delle 14", () => {
    expect(readFileSync("src/app/api/portale/promemoria/route.ts", "utf8")).toContain("await ricordaStimaMezzi()");
  });
});
