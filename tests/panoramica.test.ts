import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contaLivelli, costiDaDisegnare, corto, fraseAzienda, meseDaRiga, mesePieno, partiCosto, salute, tacche, ultimiPieni, variazionePct } from "@/domain/panoramica";
import { rigaConto, type Fonte, type VoceCosto } from "@/domain/conto/economico";
import { GRUPPI, PANORAMICA_DI, SEZIONI, SOLO_SUPER, menuPer, panoramicaDi } from "@/components/navModel";

const f = (valore: number | null): Fonte => ({ valore, fonte: "prova" });
const costi = (x: Partial<Record<VoceCosto, number | null>>) => ({ personale: f(x.personale ?? null), mezzi: f(x.mezzi ?? null), carburante: f(x.carburante ?? null), pedaggi: f(x.pedaggi ?? null), parcheggi: f(x.parcheggi ?? null), altri: f(x.altri ?? null) });

describe("panoramiche: regole", () => {
  it("un mese del Conto economico diventa un punto senza cambiare i numeri", () => {
    const r = { ...rigaConto("Amazon", f(1000), costi({ personale: 600, mezzi: 100, carburante: 50 })), completezza: { stato: "stima" as const, ricaviFinoAl: null, mancanti: [], stime: ["personale"] } };
    const m = meseDaRiga("2026-10", r);
    expect(m).toMatchObject({ mese: "2026-10", ricavi: 1000, costi: 750, margine: 250, marginePct: 25, stato: "stima", stime: ["personale"], mancanti: [] });
    expect(m.voci.pedaggi).toBeNull();
  });
  it("mancante non è zero: senza nessun costo i costi sono null, e senza ricavi il mese non è pieno", () => {
    const m = meseDaRiga("2026-12", rigaConto("Amazon", f(null), costi({})));
    expect(m.costi).toBeNull();
    expect(m.margine).toBeNull();
    expect(mesePieno(m)).toBe(false);
  });
  it("il confronto è solo tra mesi pieni: un mese parziale o con voci mancanti resta fuori", () => {
    const mesi = [
      { mese: "2026-08", ricavi: 10, stato: "definitivo" as const }, { mese: "2026-09", ricavi: 11, stato: "stima" as const },
      { mese: "2026-10", ricavi: 12, stato: "mancante" as const }, { mese: "2026-11", ricavi: 5, stato: "parziale" as const },
    ];
    const { ultimo, prima } = ultimiPieni(mesi);
    expect(ultimo?.mese).toBe("2026-09");
    expect(prima?.mese).toBe("2026-08");
    expect(ultimiPieni([mesi[3]])).toEqual({ ultimo: null, prima: null });
  });
  it("nell'andamento i costi si disegnano solo nei mesi pieni: un mese parziale non sembra una perdita", () => {
    expect(costiDaDisegnare([
      { stato: "stima", ricavi: 100, costi: 80 }, { stato: "parziale", ricavi: 20, costi: 90 }, { stato: "mancante", ricavi: 100, costi: 10 }, { stato: "definitivo", ricavi: null, costi: 5 },
    ])).toEqual([80, null, null, null]);
  });
  it("variazione: null se manca un dato o la base è zero, mai un numero inventato", () => {
    expect(variazionePct(110, 100)).toBe(10);
    expect(variazionePct(90, 100)).toBe(-10);
    expect(variazionePct(-50, -100)).toBe(50);
    expect(variazionePct(null, 100)).toBeNull();
    expect(variazionePct(100, null)).toBeNull();
    expect(variazionePct(100, 0)).toBeNull();
  });
  it("tacche tonde: da zero per le barre, dal minimo per le linee lontane dallo zero, e coprono sempre il massimo", () => {
    expect(tacche(0, 3_670_000)).toEqual([0, 1_000_000, 2_000_000, 3_000_000, 4_000_000]);
    expect(tacche(-120_000, 570_000)[0]).toBeLessThanOrEqual(-120_000);
    const t = tacche(273, 324, 4, false);
    expect(t[0]).toBeLessThanOrEqual(273);
    expect(t[0]).toBeGreaterThan(200);
    expect(t.at(-1)!).toBeGreaterThanOrEqual(324);
    expect(tacche(0, 0)).toEqual([0]);
    for (const [a, b] of [[0, 7], [0, 943], [0, 1003], [12, 262]]) expect(tacche(a, b).at(-1)!).toBeGreaterThanOrEqual(b);
  });
  it("numeri corti in italiano", () => {
    expect(corto(3_670_839, true)).toBe("3,67 mln €");
    expect(corto(569_860)).toBe("570 mila");
    expect(corto(1500)).toBe("1,5 mila");
    expect(corto(320)).toBe("320");
    expect(corto(-117_419, true)).toBe("−117 mila €");
    expect(corto(null)).toBe("—");
  });
  it("le parti dei costi sommano a 1 e sono in ordine, senza le voci che mancano", () => {
    const m = meseDaRiga("2026-10", rigaConto("Amazon", f(1000), costi({ personale: 600, mezzi: 100, carburante: 300, pedaggi: 0 })));
    const p = partiCosto(m);
    expect(p.map((x) => x.voce)).toEqual(["personale", "carburante", "mezzi"]);
    expect(p.reduce((a, x) => a + x.quota, 0)).toBeCloseTo(1);
    expect(p[0].quota).toBeCloseTo(0.6);
  });
  it("salute di un'area e conteggio dei semafori", () => {
    expect(salute({ rossi: 1, gialli: 5 })).toBe("rosso");
    expect(salute({ rossi: 0, gialli: 2 })).toBe("guarda");
    expect(salute({ rossi: 0, gialli: 0 })).toBe("ok");
    expect(salute({ rossi: 0, gialli: 0, senzaDato: true })).toBe("nd");
    expect(contaLivelli([{ livello: "rosso" }, { livello: "ok" }, { livello: "ok" }, { livello: "nd" }])).toEqual({ ok: 2, guarda: 0, rosso: 1, nd: 1 });
  });
  it("la frase dell'azienda dice solo quello che c'è", () => {
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: 15.5, rottePct: -3.6, rossi: 7, puntiCiechi: 24 })).toBe("A ottobre il margine Amazon è stato del 15,5% sul fatturato; questa settimana le rotte sono sotto il forecast del 3,6%; 7 controlli sono rossi; 24 dati mancano oltre la scadenza.");
    expect(fraseAzienda({ meseNome: "novembre", marginePct: 27.3, stima: true, rottePct: null, rossi: 0, puntiCiechi: 0 })).toBe("A novembre il margine Amazon è stimato al 27,3% del fatturato (alcuni costi sono ancora stime); nessun controllo è rosso.");
    // senza i controlli (non disponibili) la frase non dice «nessun controllo è rosso»
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: 10, rottePct: null, rossi: null, puntiCiechi: 0 })).toBe("A ottobre il margine Amazon è stato del 10% sul fatturato.");
    expect(fraseAzienda({ meseNome: null, marginePct: null, rottePct: null, rossi: null, puntiCiechi: 0 })).toBe("");
    expect(fraseAzienda({ meseNome: null, marginePct: null, rottePct: null, rossi: 0, puntiCiechi: 0 })).toBe("Nessun controllo è rosso.");
    expect(fraseAzienda({ meseNome: "ottobre", marginePct: null, rottePct: 2, rossi: 1, puntiCiechi: 1 })).toBe("Questa settimana le rotte sono sopra il forecast del 2%; 1 controllo è rosso; 1 dato manca oltre la scadenza.");
  });
});

describe("panoramiche: accesso", () => {
  it("ogni pagina controlla da sé il super admin: il layout non basta, passando da una scheda all'altra non viene rieseguito", () => {
    const base = "src/app/(app)/panoramica";
    const pagine = ["page.tsx", ...readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `${d.name}/page.tsx`)];
    expect(pagine.length).toBeGreaterThanOrEqual(6);
    for (const f of pagine) { const t = readFileSync(`${base}/${f}`, "utf8"); expect(t, f).toMatch(/await requireSuperAdmin\(\);\s+const d = await datiPanoramica\(\);/); }
  });
  it("ogni pagina delle panoramiche è riservata al super admin anche nel menu", () => {
    const base = "src/app/(app)/panoramica";
    const href = ["/panoramica", ...readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `/panoramica/${d.name}`)];
    for (const h of href) expect(SOLO_SUPER, h).toContain(h);
  });
});

describe("panoramiche: menu", () => {
  it("una voce sola nel menu (sezione), solo per il super admin, e Oggi apre ancora il Cruscotto", () => {
    const voci = GRUPPI.find((g) => g.id === "home")!.voci;
    expect(voci[0].href).toBe("/cruscotto");
    const pan = voci.filter((v) => v.sez === "panoramica").map((v) => v.href);
    expect(pan).toEqual(["/panoramica", "/panoramica/soldi", "/panoramica/persone", "/panoramica/mezzi", "/panoramica/amazon", "/panoramica/controlli"]);
    expect(SEZIONI.panoramica).toBeTruthy();
    for (const h of pan) expect(SOLO_SUPER).toContain(h);
  });
  it("«In una schermata» porta a una panoramica che esiste, e compare solo a chi la vede", () => {
    const tutte = GRUPPI.flatMap((g) => g.voci.map((v) => v.href));
    for (const [gruppo, href] of Object.entries(PANORAMICA_DI)) { expect(GRUPPI.some((g) => g.id === gruppo)).toBe(true); expect(tutte).toContain(href); }
    expect(panoramicaDi("soldi", menuPer("ADMIN"))).toBe("/panoramica/soldi");
    expect(panoramicaDi("soldi", menuPer("ADMIN", SOLO_SUPER))).toBeNull();
    expect(panoramicaDi("aiuto", menuPer("ADMIN"))).toBeNull();
  });
});
