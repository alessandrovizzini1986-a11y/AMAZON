import { describe, expect, it } from "vitest";
import { leggiOpzioni, nomeTasto, opzioniBase } from "@/app/login/neve/arcade/opzioni";
import { MELODIA, freq } from "@/app/login/neve/arcade/audio";

describe("mini gioco: opzioni e musica", () => {
  it("opzioni: valori di base, righe del monitor spente, scossa spenta con riduci animazioni", () => {
    expect(opzioniBase(false)).toMatchObject({ musica: true, effetti: true, crt: false, scossa: true, vibrazione: "leggera", rilassato: false });
    expect(opzioniBase(true).scossa).toBe(false);
  });
  it("opzioni salvate: si tengono solo i valori validi", () => {
    const o = leggiOpzioni(JSON.stringify({ musica: false, volMusica: 0.3, vibrazione: "forte", crt: true, volEffetti: 7, tasto: "Escape" }), false);
    expect(o).toMatchObject({ musica: false, volMusica: 0.3, vibrazione: "forte", crt: true, volEffetti: 0.7, tasto: "z" });
    expect(leggiOpzioni("non è json", false).musica).toBe(true);
    expect([nomeTasto(" "), nomeTasto("x"), nomeTasto("ArrowUp")]).toEqual(["Spazio", "X", "Freccia Up"]);
  });
  it("musica: ritornello di 16 battute, note intonate", () => {
    expect(MELODIA.reduce((s, [, d]) => s + d, 0)).toBe(64);
    expect(freq("A4")).toBeCloseTo(440);
    expect(freq("C5")).toBeCloseTo(523.25, 1);
  });
});
