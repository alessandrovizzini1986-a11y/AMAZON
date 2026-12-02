import { describe, it, expect } from "vitest";
import { dataDiProva, faseNeve, stagioneDi } from "@/app/login/neve/fase";

const d = (a: number, m: number, g: number) => new Date(a, m - 1, g, 12);
const vivo = { stagione: 2026, vivo: true, volato: false };

describe("neve della pagina di accesso", () => {
  it("nevica per tutti tutto dicembre, mai a novembre", () => {
    expect([faseNeve(d(2026, 12, 1), null), faseNeve(d(2026, 12, 31), null), faseNeve(d(2026, 11, 30), null)]).toEqual(["nevica", "nevica", null]);
  });
  it("a gennaio solo chi ha costruito il pupazzo: saluta fino al 6, dal 7 vola via una volta", () => {
    expect(faseNeve(d(2027, 1, 3), null)).toBeNull();
    expect(faseNeve(d(2027, 1, 6), vivo)).toBe("saluta");
    expect(faseNeve(d(2027, 1, 7), vivo)).toBe("vola");
    expect(faseNeve(d(2027, 1, 20), vivo)).toBe("vola");
    expect(faseNeve(d(2027, 1, 8), { ...vivo, volato: true })).toBeNull();
    expect(faseNeve(d(2027, 2, 1), vivo)).toBeNull();
  });
  it("il pupazzo di un altro inverno non conta", () => {
    expect(faseNeve(d(2028, 1, 3), vivo)).toBeNull();
    expect([stagioneDi(d(2027, 1, 3)), stagioneDi(d(2026, 12, 3))]).toEqual([2026, 2026]);
  });
  it("date di prova da indirizzo", () => {
    expect(dataDiProva("7gennaio", d(2026, 12, 2))?.getDate()).toBe(7);
    expect(dataDiProva("altro", d(2026, 12, 2))).toBeNull();
  });
});

describe("feste del pupazzo", () => {
  it("saluto del giorno solo nei giorni di festa", async () => {
    const { festaDi } = await import("@/app/login/neve/feste");
    expect(festaDi(d(2026, 12, 25))?.saluto).toMatch(/Natale/);
    expect(festaDi(d(2027, 1, 6))?.saluto).toMatch(/Epifania/);
    expect(festaDi(d(2026, 12, 10))).toBeNull();
    expect(dataDiProva("25-12", d(2026, 12, 2))?.getDate()).toBe(25);
    expect(dataDiProva("6-01", d(2026, 12, 2))?.getFullYear()).toBe(2027);
  });
});
