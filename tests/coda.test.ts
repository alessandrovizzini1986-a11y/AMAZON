import { describe, expect, it } from "vitest";
import { coda, controlliDellaCoda, fraseDecisioni, tipiDeclassati, unaVocePerBuco, MAX_VOCI, type Decisione, type VoceCoda } from "@/domain/coda";

const voce = (x: Partial<VoceCoda> & { chiave: string }): VoceCoda => ({ tipo: "t", titolo: x.chiave, contesto: "", gravita: "media", impattoEuro: null, impattoTesto: "", scadenza: null, responsabile: "Ruolo", href: "/", opzioni: [], impronta: "1", ...x });
const dec = (x: Partial<Decisione> & { chiave: string; azione: Decisione["azione"] }): Decisione => ({ tipo: "t", motivo: "m", finoAl: null, impronta: "1", creataIl: "2026-12-10T10:00:00Z", ...x });
const OGGI = "2026-12-15";

describe("coda delle decisioni", () => {
  it("ordina per gravità, ritardo, soldi in gioco e scadenza", () => {
    const r = coda([
      voce({ chiave: "b", gravita: "bassa", impattoEuro: 9999 }),
      voce({ chiave: "m1", impattoEuro: 100 }),
      voce({ chiave: "m2", impattoEuro: 500 }),
      voce({ chiave: "m3", scadenza: "2026-12-01" }),
      voce({ chiave: "a", gravita: "alta" }),
    ], [], OGGI);
    expect(r.inVista.map((v) => v.chiave)).toEqual(["a", "m3", "m2", "m1", "b"]);
  });
  it("tiene in vista al massimo 7 voci e niente doppioni", () => {
    const r = coda([...Array.from({ length: 10 }, (_, i) => voce({ chiave: `v${i}` })), voce({ chiave: "v0" })], [], OGGI);
    expect(r.inVista).toHaveLength(MAX_VOCI);
    expect(r.inVista.length + r.altre.length).toBe(10);
  });
  it("rimandata: sparisce fino alla data e poi torna", () => {
    const d = [dec({ chiave: "x", azione: "RIMANDATO", finoAl: "2026-12-20" })];
    expect(coda([voce({ chiave: "x" })], d, OGGI).parte).toHaveLength(1);
    expect(coda([voce({ chiave: "x" })], d, "2026-12-20").inVista).toHaveLength(1);
  });
  it("non serve: sparisce 30 giorni, ma torna subito se il dato cambia", () => {
    const d = [dec({ chiave: "x", azione: "NON_SERVE" })];
    expect(coda([voce({ chiave: "x" })], d, OGGI).parte).toHaveLength(1);
    expect(coda([voce({ chiave: "x", impronta: "2" })], d, OGGI).inVista).toHaveLength(1);
    expect(coda([voce({ chiave: "x" })], d, "2027-01-10").inVista).toHaveLength(1);
  });
  it("fatto non nasconde: se il dato è uguale lo dice (anti-trucco)", () => {
    const d = [dec({ chiave: "x", azione: "FATTO" })];
    const r = coda([voce({ chiave: "x" })], d, OGGI);
    expect(r.inVista[0].nota).toMatch(/non è ancora cambiato/);
    expect(coda([voce({ chiave: "x", impronta: "2" })], d, OGGI).inVista[0].nota).toMatch(/è cambiato ma non basta/);
  });
  it("conta l'ultima decisione della voce", () => {
    const d = [dec({ chiave: "x", azione: "RIMANDATO", finoAl: "2026-12-30", creataIl: "2026-12-01T00:00:00Z" }), dec({ chiave: "x", azione: "FATTO", creataIl: "2026-12-12T00:00:00Z" })];
    expect(coda([voce({ chiave: "x" })], d, OGGI).inVista).toHaveLength(1);
  });
  it("tre «non serve» dello stesso tipo in 90 giorni abbassano la gravità", () => {
    const d = ["p", "q", "r"].map((c) => dec({ chiave: c, tipo: "anomalia", azione: "NON_SERVE", creataIl: "2026-11-01T00:00:00Z" }));
    expect(tipiDeclassati(d, OGGI).has("anomalia")).toBe(true);
    const r = coda([voce({ chiave: "nuova", tipo: "anomalia", gravita: "alta" })], d, OGGI);
    expect(r.inVista[0].gravitaVera).toBe("media");
    expect(r.inVista[0].perche).toMatch(/messe da parte più volte/);
    expect(tipiDeclassati(d, "2027-03-01").has("anomalia")).toBe(false);
  });
  it("la riga in fondo dice solo quello che la scheda non dice già: il ritardo", () => {
    const r = coda([voce({ chiave: "x", impattoEuro: 1234, scadenza: "2026-12-10" }), voce({ chiave: "y", impattoEuro: 1, scadenza: "2026-12-20" }), voce({ chiave: "z" })], [], OGGI);
    expect(r.inVista.map((v) => v.perche)).toEqual(["In ritardo di 5 giorni.", null, null]);
  });
});

describe("i controlli della coda e quelli senza dato", () => {
  const c = (id: string, livello: "ok" | "guarda" | "rosso" | "nd", casi: number | null) => ({ id, livello, casi });
  it("prende quelli con casi aperti e conta quelli senza dato, fuori quelli che arrivano da altre fonti", () => {
    const r = controlliDellaCoda([c("forfait-2026", "rosso", 2), c("tariffe", "ok", 0), c("notti", "nd", null), c("assenze-2025", "nd", null), c("totali", "nd", null), c("std-scadenza", "guarda", 4)]);
    expect(r.aperti.map((x) => x.id)).toEqual(["forfait-2026"]);
    expect(r.senzaDato).toBe(2);
  });
  it("le panoramiche dicono «niente da decidere» solo se si è letto tutto", () => {
    expect(fraseDecisioni({ totale: 0, nonLette: [], senzaDato: 0 })).toBe("Niente da decidere, oggi.");
    expect(fraseDecisioni({ totale: 0, nonLette: [], senzaDato: 1 })).toBe("Nei controlli che ho potuto fare non c'è niente da decidere: uno è senza dato.");
    expect(fraseDecisioni({ totale: 4, nonLette: ["i doppioni", "i totali tra le pagine"], senzaDato: 0 })).toBe("Le decisioni possono essere di più: non riesco a leggere i doppioni e i totali tra le pagine.");
    expect(fraseDecisioni({ totale: 4, nonLette: [], senzaDato: 2 })).toBeNull();
    expect(fraseDecisioni(null)).toMatch(/non riesco a leggerle/);
  });
});

describe("una voce sola per ogni cosa che manca", () => {
  const presenze = { id: "presenze-mese", copre: [{ dominio: "presenze-sic", mese: "2026-11" }, { dominio: "presenze-std", mese: "2026-11" }] };
  const buco = (dominio: string, mese: string) => ({ dominio, mese });
  it("presenze: il mese scorso lo dice il controllo, i mesi più vecchi restano nel registro", () => {
    const r = unaVocePerBuco([presenze], [buco("presenze-sic", "2026-11"), buco("presenze-std", "2026-11"), buco("presenze-sic", "2026-10"), buco("buste-sic", "2026-11")]);
    expect(r.controlli).toEqual([presenze]);
    expect(r.buchi).toEqual([buco("presenze-sic", "2026-10"), buco("buste-sic", "2026-11")]);
  });
  it("portale: resta la voce del registro, e il controllo solo se il registro non dice niente", () => {
    const portale = { id: "portale-amazon" };
    expect(unaVocePerBuco([portale], [buco("portale", "2026-12")])).toEqual({ controlli: [], buchi: [buco("portale", "2026-12")] });
    expect(unaVocePerBuco([portale], []).controlli).toEqual([portale]);
  });
  it("incentivi: la fattura che manca non sparisce quando il controllo è acceso solo per un ricorso", () => {
    const b = [buco("incentivi", "2026-11")];
    expect(unaVocePerBuco([{ id: "incentivi-peak" }], b).buchi).toEqual(b);
    expect(unaVocePerBuco([{ id: "incentivi-peak", copre: [{ dominio: "incentivi" }] }], b).buchi).toEqual([]);
  });
  it("controlli non letti: i buchi del registro restano tutti", () => {
    const b = [buco("presenze-sic", "2026-11"), buco("portale", "2026-12")];
    expect(unaVocePerBuco([], b).buchi).toEqual(b);
  });
});
