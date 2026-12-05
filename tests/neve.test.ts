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

describe("pupazzo che si sposta e gioca", async () => {
  const { posizioneLibera, pallaGiocoliere } = await import("@/app/login/neve/gioco");
  it("resta dentro lo schermo", () => {
    expect(posizioneLibera(-50, 1200, null)).toBe(30);
    expect(posizioneLibera(5000, 1200, null)).toBe(1170);
  });
  it("lasciato dietro il riquadro del login, va dal lato più vicino", () => {
    const riq = { l: 400, r: 800 };
    expect(posizioneLibera(450, 1200, riq)).toBe(360);
    expect(posizioneLibera(760, 1200, riq)).toBe(840);
    expect(posizioneLibera(200, 1200, riq)).toBe(200);
  });
  it("se non c'è posto ai lati (telefono) resta dov'è", () => {
    expect(posizioneLibera(200, 390, { l: 16, r: 374 })).toBe(200);
  });
  it("il giocoliere: le palle partono da una mano, salgono e arrivano all'altra", () => {
    const a = pallaGiocoliere(0, 0), meta = pallaGiocoliere(425, 0), fine = pallaGiocoliere(849, 0);
    expect(a.dx).toBeCloseTo(-1); expect(a.su).toBeCloseTo(0);
    expect(meta.su).toBeCloseTo(1); expect(fine.dx).toBeGreaterThan(0.99);
    // le tre palle non sono mai tutte nello stesso punto
    const tre = [0, 1, 2].map((i) => pallaGiocoliere(300, i).dx);
    expect(new Set(tre.map((x) => x.toFixed(2))).size).toBe(3);
  });
});

describe("pupazzo e scaletta", async () => {
  const { puoStareSopra, latoScala, geometriaScala, cimaScala, xSullaScala, distanzaSegmento } = await import("@/app/login/neve/gioco");
  it("sopra il riquadro ci sta solo se c'è posto (sul telefono no)", () => {
    expect(puoStareSopra(160, 1)).toBe(true);
    expect(puoStareSopra(90, 0.72)).toBe(false);
  });
  it("la scaletta va dal lato dove c'è spazio", () => {
    expect(latoScala({ l: 440, r: 840 }, 1280)).toBe(-1);
    expect(latoScala({ l: 30, r: 700 }, 1280)).toBe(1);
    expect(latoScala({ l: 16, r: 374 }, 390)).toBe(0);
  });
  it("appoggiata: il piede sta fuori, la cima tocca il bordo; sdraiata finisce a terra verso l'esterno", () => {
    const g = geometriaScala(-1, { l: 440, t: 160, r: 840 }, 780);
    expect(cimaScala(g, g.a0).x).toBeCloseTo(436); expect(cimaScala(g, g.a0).y).toBeCloseTo(158);
    const giu = cimaScala(g, -Math.PI / 2);
    expect(giu.y).toBeCloseTo(780); expect(giu.x).toBeLessThan(g.xp);
    expect(xSullaScala(g, 780)).toBeCloseTo(g.xp); expect(xSullaScala(g, 158)).toBeCloseTo(g.xt);
  });
  it("il clic prende la scaletta solo se è vicino", () => {
    expect(distanzaSegmento(5, 50, 0, 0, 0, 100)).toBe(5);
    expect(distanzaSegmento(0, 130, 0, 0, 0, 100)).toBe(30);
  });
});

describe("scala pieghevole e cappello magico", async () => {
  const { spazioScala, aperturaScala, voloMagico } = await import("@/app/login/neve/gioco");
  it("la scaletta si appoggia solo dove c'è spazio (sul telefono no)", () => {
    expect(spazioScala({ l: 440, r: 840 }, 1280, -1)).toBe(true);
    expect(spazioScala({ l: 16, r: 396 }, 412, -1)).toBe(false);
    expect(spazioScala({ l: 16, r: 396 }, 412, 1)).toBe(false);
    expect(spazioScala({ l: 16, r: 396 }, 412, 0)).toBe(false);
  });
  it("si apre da ripiegata a tutta, con le stanghe che si raddrizzano", () => {
    expect(aperturaScala(0)).toEqual({ lungo: 0.18, piega: 1 });
    expect(aperturaScala(1)).toEqual({ lungo: 1, piega: 0 });
    expect(aperturaScala(0.5).lungo).toBeGreaterThan(0.18 + 0.82 * 0.5);
    expect(aperturaScala(-1)).toEqual(aperturaScala(0));
  });
  it("il cappello magico parte dal suolo, sale a spirale e finisce sulla testa", () => {
    const da = { x: 100, y: 500 }, a = { x: 300, y: 380 };
    expect(voloMagico(0, da, a)).toMatchObject({ x: 100, y: 500 });
    const fine = voloMagico(1, da, a);
    expect(fine.x).toBeCloseTo(300); expect(fine.y).toBeCloseTo(380);
    expect(voloMagico(0.5, da, a).y).toBeLessThan(380);
  });
});

import { daFermare, daSaltare, MS_CALMO } from "@/app/login/neve/gioco";

describe("ritmo della neve", () => {
  it("al massimo 30 fotogrammi al secondo se nevica e basta, 60 se succede qualcosa (anche su schermi a 120/144 Hz)", () => {
    // schermo a 120 Hz: un giro ogni 8,3 ms
    const fatti = (vivace: boolean) => { let ultimo = 0, n = 0; for (let t = 8.33; t <= 1000; t += 8.33) if (!daSaltare(t, ultimo, vivace)) { ultimo = t; n++; } return n; };
    expect(fatti(false)).toBeGreaterThanOrEqual(28); expect(fatti(false)).toBeLessThanOrEqual(31);
    expect(fatti(true)).toBeGreaterThanOrEqual(58); expect(fatti(true)).toBeLessThanOrEqual(61);
    expect(daSaltare(MS_CALMO, 0, false)).toBe(false);
  });
  it("si ferma dopo un minuto senza nessuno, ma non mentre succede qualcosa", () => {
    expect(daFermare(61_000, 0, false)).toBe(true);
    expect(daFermare(59_000, 0, false)).toBe(false);
    expect(daFermare(61_000, 0, true)).toBe(false);
  });
});
