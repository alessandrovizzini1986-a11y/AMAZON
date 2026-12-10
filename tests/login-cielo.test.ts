import { describe, expect, it } from "vitest";
import { eclissiAdesso, faseLuna, NOME_FASE, oraDiProva, periodo, sole } from "@/app/login/cielo/cielo";

const BO = { lat: 44.49, lon: 11.34 };
describe("cielo della pagina di accesso", () => {
  it("il sole a Bologna: alto a mezzogiorno d'estate, sotto l'orizzonte a mezzanotte", () => {
    expect(sole(new Date("2026-06-21T11:15:00Z"), BO.lat, BO.lon).altezza).toBeGreaterThan(65);
    expect(sole(new Date("2026-12-21T23:00:00Z"), BO.lat, BO.lon).altezza).toBeLessThan(-40);
  });
  it("periodi del giorno a Bologna il 10/12 (alba verso le 7:40, tramonto verso le 16:40 ora italiana)", () => {
    const ora = (h: string) => periodo(new Date(`2026-12-10T${h}:00+01:00`), BO.lat, BO.lon);
    expect([ora("03:00"), ora("07:30"), ora("12:00"), ora("16:45"), ora("21:00")]).toEqual(["notte", "alba", "giorno", "tramonto", "notte"]);
  });
  it("fasi della luna: piena il 24/11/2026, nuova il 9/12/2026", () => {
    expect(NOME_FASE(faseLuna(new Date("2026-11-24T15:00:00Z")).fase)).toBe("luna piena");
    expect(faseLuna(new Date("2026-11-24T15:00:00Z")).luce).toBeGreaterThan(0.97);
    expect(faseLuna(new Date("2026-12-09T00:52:00Z")).luce).toBeLessThan(0.03);
  });
  it("eclissi: copertura che cresce fino al massimo e poi cala", () => {
    expect(eclissiAdesso(new Date("2027-08-02T08:00:00Z"))).toBeNull();
    const a = eclissiAdesso(new Date("2027-08-02T09:30:00Z"))!, b = eclissiAdesso(new Date("2027-08-02T10:07:00Z"))!;
    expect(a.tipo).toBe("sole"); expect(b.ora).toBeCloseTo(0.9, 2); expect(a.ora).toBeLessThan(b.ora);
  });
  it("prova: ?cielo=alba trova un'ora di alba di oggi", () => {
    const d = oraDiProva(new URLSearchParams("cielo=alba"), new Date("2026-12-10T12:00:00+01:00"), BO.lat, BO.lon)!;
    expect(periodo(d, BO.lat, BO.lon)).toBe("alba");
  });
});
