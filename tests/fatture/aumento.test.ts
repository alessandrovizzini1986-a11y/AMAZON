import { describe, expect, it } from "vitest";
import { casiAumento, controllaAumento, daChiedere, dellAumento, fraseAumento, leggiAnnunciate, mancanoIPrimiDue, salitaPerRotta, testoAumento, vociAumento, type RigaArretrato } from "@/domain/fatture/aumento";
import { rottePagateMeno, type RigaTariffa } from "@/domain/fatture/tariffeSotto";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { avvisiDaMandare } from "@/domain/casi";
import { prevedi } from "@/domain/forecast/previsione";
import { calibra } from "@/domain/forecast/tariffe";
import { inizioSettimana } from "@/domain/forecast/settimane";

// dati inventati: 10 rotte standard, 1 Nursery e 2 same day al giorno per station
const STD = "Standard Parcel - Block of 7 Hours 48 Minutes", NUR = "Nursery Route Level 1 - Block of 7 Hours 48 Minutes", SAME = "Sameday Parcel - Block of 4 Hours";
const ANN = leggiAnnunciate([`${STD}=284,47`]);
const giorni = (da: string, a: string) => { const o: string[] = []; for (let t = Date.parse(da); t <= Date.parse(a); t += 864e5) o.push(new Date(t).toISOString().slice(0, 10)); return o; };
const riga = (ds: string, data: string, descrizione: string, quantita: number, prezzo: number, classe = "ND_STANDARD"): RigaTariffa => ({ ds, data, descrizione, quantita, avere: Math.round(quantita * prezzo * 100) / 100, classe, numero: `INV-TEST-${ds}-${data.slice(5)}` });
type Opz = { fino: string; vecchio?: (ds: string, d: string) => boolean; same?: number };
const righe = ({ fino, vecchio = (_, d) => d < "2027-01-17", same = 176.45 }: Opz) => DS_FATTURATO.flatMap((ds) => giorni("2026-12-01", fino).flatMap((d) => {
  const p = vecchio(ds, d) ? 279.28 : 284.47;
  return [riga(ds, d, STD, 10, p), riga(ds, d, NUR, 1, p), riga(ds, d, SAME, 2, vecchio(ds, d) ? 176.45 : same, "SD_B")];
}));
const lump = (euro: number, ds: readonly string[] = DS_FATTURATO): RigaArretrato[] => ds.map((d) => ({ ds: d, data: "2027-02-13", avere: euro, numero: `INV-RETRO-${d}` }));
const SCRITTO = Math.round(16 * 10 * 5.19 * 100) / 100, NURSERY = Math.round(16 * 5.19 * 100) / 100; // dal 1° al 16 gennaio

describe("aumento annunciato da Amazon", () => {
  it("legge i prezzi scritti in Configurazione, con la virgola o con il punto, e salta le righe sbagliate", () => {
    expect([...leggiAnnunciate([`${STD}=284,47`, "X=1.284,47", "Y=300.5", "senza prezzo", "Z=ciao"])]).toEqual([[STD, 284.47], ["X", 1284.47], ["Y", 300.5]]);
  });
  it("le voci: quella scritta, quelle allo stesso prezzo e quelle che si vedono salire dopo", () => {
    expect(vociAumento(righe({ fino: "2026-12-31" }), ANN).map((v) => [v.voce, v.sicurezza])).toEqual([[STD, "SCRITTA"], [NUR, "UGUALE"]]);
    expect(vociAumento(righe({ fino: "2027-01-20", same: 180 }), ANN).at(-1)).toEqual({ voce: SAME, vecchio: 176.45, nuovo: 180, sicurezza: "VISTA" });
  });
  it("prima di gennaio non dice né sì né no", () => {
    const e = controllaAumento(righe({ fino: "2026-12-31" }), [], ANN);
    expect(fraseAumento(e)).toMatch(/^Non lo so ancora/);
    expect(casiAumento(e)).toEqual([]);
  });
  it("a gennaio il prezzo vecchio non è un errore: è arretrato in arrivo", () => {
    const e = controllaAumento(righe({ fino: "2027-01-30" }), [], ANN);
    expect(e.station.every((s) => s.stato === "ASPETTA" && s.scritto === SCRITTO && s.altre === NURSERY)).toBe(true);
    expect(casiAumento(e)).toEqual([]);
    expect(fraseAumento(e)).toMatch(/^Per ora sì/);
  });
  it("tutto pagato", () => {
    const e = controllaAumento(righe({ fino: "2027-02-13" }), lump(SCRITTO + NURSERY), ANN);
    expect(e.station.every((s) => s.stato === "GIUSTO")).toBe(true);
    expect(fraseAumento(e)).toMatch(/^Sì\./);
  });
  it("arretrato mai arrivato: manca in tutte, anche se le station sono uguali tra loro", () => {
    const r = righe({ fino: "2027-02-13" }), e = controllaAumento(r, [], ANN);
    expect(e.station.every((s) => s.stato === "MANCA" && daChiedere(s) === Math.round((SCRITTO + NURSERY) * 100) / 100)).toBe(true);
    expect(rottePagateMeno(r)).toEqual([]); // il controllo di sempre non lo vede
  });
  it("aumento dimenticato in tutte le station", () => {
    const e = controllaAumento(righe({ fino: "2027-01-23", vecchio: () => true }), [], ANN);
    expect(fraseAumento(e)).toMatch(/^No\. In 7 station/);
    expect(daChiedere(e.station[0])).toBeCloseTo(7 * 11 * 5.19, 2); // l'arretrato non è ancora atteso
  });
  it("l'1 e il 2 gennaio dimenticati si riconoscono", () => {
    const primi = 2 * 11 * 5.19;
    const e = controllaAumento(righe({ fino: "2027-02-13" }), lump(Math.round((SCRITTO + NURSERY - primi) * 100) / 100), ANN), s = e.station[0];
    expect([s.stato, mancanoIPrimiDue(s), s.manca]).toEqual(["MANCA", true, Math.round(primi * 100) / 100]);
    expect(testoAumento(s, e.voci)).toContain("1 e del 2 gennaio");
  });
  it("una station sola senza arretrato", () => {
    const e = controllaAumento(righe({ fino: "2027-02-13" }), lump(SCRITTO + NURSERY, DS_FATTURATO.slice(1)), ANN);
    expect(casiAumento(e).map((c) => [c.ds, c.cosa])).toEqual([[DS_FATTURATO[0], "arretrato dal 1° al 16 gennaio"]]);
    expect(fraseAumento(e)).toContain(`A ${DS_FATTURATO[0]}`);
  });
  it("pagata la rotta standard ma non la Nursery: da chiarire, non un errore certo", () => {
    const e = controllaAumento(righe({ fino: "2027-02-13" }), lump(SCRITTO), ANN);
    expect(e.station.every((s) => s.stato === "CHIEDI")).toBe(true);
    expect(fraseAumento(e)).toMatch(/^Quasi/);
  });
  it("l'arretrato può arrivare anche come correzioni di prezzo", () => {
    const r = righe({ fino: "2027-02-13" });
    for (const ds of DS_FATTURATO) r.push({ ds, data: "2027-02-13", descrizione: `Modifiche - ${STD} - ${STD}`, quantita: 0, avere: SCRITTO + NURSERY, classe: "ND_STANDARD", numero: `INV-C-${ds}` });
    expect(controllaAumento(r, [], ANN).station.every((s) => s.stato === "GIUSTO")).toBe(true);
  });
  it("una station al prezzo vecchio dopo il 17: la segna questo controllo e non anche quello delle tariffe", () => {
    const r = righe({ fino: "2027-01-23", vecchio: (ds, d) => d < "2027-01-17" || ds === "DVN1" });
    expect(casiAumento(controllaAumento(r, [], ANN)).map((c) => c.ds)).toEqual(["DVN1"]);
    expect(rottePagateMeno(r).length).toBeGreaterThan(0);
    expect(rottePagateMeno(r, dellAumento(r, ANN))).toEqual([]);
  });
  it("a cavallo dell'aumento l'ultimo giorno al prezzo vecchio non sembra pagato meno", () => {
    const r = righe({ fino: "2027-01-20", vecchio: (_, d) => d < "2027-01-17" }).filter((x) => x.ds !== "DVN1" || x.data <= "2027-01-16");
    expect(rottePagateMeno(r)).toEqual([]);
  });
  it("il primo caso avvisa subito, anche se quel controllo non ne ha mai avuti", () => {
    const c = { controllo: "AUMENTO" as const, chiave: "2027|DER1|PREZZO", titolo: "x", href: "/" };
    expect(avvisiDaMandare([c], [])).toEqual([{ controllo: "AUMENTO", casi: [c] }]);
  });
  it("la stima delle rotte usa il prezzo nuovo solo dal 1° gennaio, e si spegne quando le fatture ce l'hanno già", () => {
    const r = righe({ fino: "2026-12-31" }), sett = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, [inizioSettimana("2026-12-10")]]));
    const salita = salitaPerRotta(r, sett, ANN);
    expect(salita.perRotta["DER1|ND_STANDARD"]).toBeCloseTo(5.19, 6);
    expect(salita.perRotta["DER1|SD_B"]).toBeUndefined();
    const cal = { ...calibra(r.map((x) => ({ ds: x.ds, data: x.data, classe: x.classe, quantita: x.quantita, avere: x.avere })), sett), salita };
    const p = prevedi([{ data: "2026-12-31", station: "DER1", classe: "ND_STANDARD", routes: 1 }, { data: "2027-01-01", station: "DER1", classe: "ND_STANDARD", routes: 1 }], cal)[0];
    expect(p.perGiorno["2027-01-01"] - p.perGiorno["2026-12-31"]).toBeCloseTo(5.19, 6);
    const dopo = Object.fromEntries(DS_FATTURATO.map((ds) => [ds, [inizioSettimana("2027-01-20")]]));
    expect(salitaPerRotta(righe({ fino: "2027-01-30" }), dopo, ANN).perRotta).toEqual({});
  });
});
