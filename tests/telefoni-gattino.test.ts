import { describe, expect, it } from "vitest";
import {
  adotta, battezza, giroDelGattino, censimentoCompleto, contaNovita, daAvvisare, energia, energiaResta, fineGiro, inizioTimer, msFestivi, nuovoGiro, nutri, pausa, rianima,
  scadenzaDi, statoDi, tempoChe, type Gattino, type RigaConfronto,
} from "@/domain/telefoni/gattino";

const G = 864e5, H = 36e5;
const d = (s: string) => new Date(s);
/** gattino battezzato l'11/12 per il giro del 14/12: timer dal 16/12 00:00 (ora di Roma) */
const sara = (): Gattino => battezza(nuovoGiro(null, "2026-12-14", d("2026-12-11T09:00:00Z")), "Micio", d("2026-12-11T09:05:00Z"));
/** gattino della prova: timer già partito a t0 (giorni senza festivi) */
const t0 = d("2027-06-16T08:00:00Z");
const dopo = (giorni: number) => new Date(t0.valueOf() + giorni * G);
const prova = (): Gattino => ({ ...battezza(nuovoGiro(null, "2027-06-14", t0), "Briciola", t0), ultimoPasto: t0 });

describe("gattino del censimento", () => {
  it("il timer parte il 16/12 alle 00:00: prima scadenza il 23/12 alle 00:00", () => {
    expect(inizioTimer("2026-12-14").toISOString()).toBe("2026-12-15T23:00:00.000Z");
    expect(inizioTimer("2027-06-14").toISOString()).toBe("2027-06-15T22:00:00.000Z");
    const g = sara();
    expect(energia(g, d("2026-12-15T12:00:00Z"))).toBe(1);
    expect(statoDi(g, d("2026-12-15T12:00:00Z"))).toBe("FELICE");
    expect(scadenzaDi(g, d("2026-12-15T12:00:00Z")).toISOString()).toBe("2026-12-22T23:00:00.000Z");
    expect(statoDi(g, d("2026-12-22T22:59:00Z"))).toBe("CRITICO");
    expect(statoDi(g, d("2026-12-22T23:00:00Z"))).toBe("MORTO");
  });

  it("prima del nome non ha fame", () => {
    expect(statoDi(nuovoGiro(null, "2026-12-14", d("2026-12-11T09:00:00Z")), d("2026-12-30T00:00:00Z"))).toBe("SENZA_NOME");
  });

  it("felice, affamato con meno di 3 giorni, critico nelle ultime 24 ore, morto a 7 giorni", () => {
    const g = prova();
    expect(statoDi(g, dopo(3.9))).toBe("FELICE");
    expect(statoDi(g, dopo(4.1))).toBe("AFFAMATO");
    expect(statoDi(g, dopo(6.5))).toBe("CRITICO");
    expect(statoDi(g, dopo(7))).toBe("MORTO");
  });

  it("mangia solo con aggiornamenti veri; prima del 16 il regalo iniziale resta", () => {
    const g = prova();
    const vuoto = nutri(g, 0, dopo(5));
    expect(vuoto.pasto.motivo).toBe("NIENTE_DI_NUOVO");
    expect(statoDi(vuoto.gattino, dopo(5))).toBe("AFFAMATO");
    const pieno = nutri(g, 3, dopo(5));
    expect(pieno.pasto).toEqual({ mangiato: true, motivo: "MANGIATO", aggiornamenti: 3 });
    expect(energia(pieno.gattino, dopo(5))).toBe(1);
    expect(statoDi(pieno.gattino, dopo(11.9))).toBe("CRITICO");
    const presto = nutri(sara(), 2, d("2026-12-14T10:00:00Z")).gattino;
    expect(scadenzaDi(presto, d("2026-12-14T10:00:00Z")).toISOString()).toBe("2026-12-22T23:00:00.000Z");
    expect(presto.pasti).toBe(1);
  });

  it("da morto non mangia; si rianima 2 volte con 24 ore, alla terza morte se ne va", () => {
    let g = prova();
    expect(nutri(g, 5, dopo(7)).pasto.motivo).toBe("MORTO");
    g = rianima(g, dopo(7));
    expect(statoDi(g, dopo(7.5))).toBe("CRITICO");
    expect(statoDi(g, dopo(8.01))).toBe("MORTO");
    g = rianima(g, dopo(9));
    expect(g.rianimazioni).toBe(2);
    expect(statoDi(g, dopo(10.01))).toBe("ADDIO");
    expect(() => rianima(g, dopo(11))).toThrow();
  });

  it("i festivi fermano il timer: Natale e Santo Stefano spostano la scadenza di 2 giorni", () => {
    expect(msFestivi(d("2026-12-24T23:00:00Z").valueOf(), d("2026-12-26T23:00:00Z").valueOf())).toBe(2 * G);
    const g = { ...sara(), ultimoPasto: d("2026-12-22T09:00:00Z") };
    expect(scadenzaDi(g, d("2026-12-22T09:00:00Z")).toISOString()).toBe("2026-12-31T09:00:00.000Z");
    expect(statoDi(g, d("2026-12-25T12:00:00Z"))).toBe("PAUSA");
  });

  it("la pausa ferie ferma il timer e il tempo in pausa non conta", () => {
    let g = prova();
    g = pausa(g, true, dopo(2));
    expect(statoDi(g, dopo(20))).toBe("PAUSA");
    expect(energiaResta(g, dopo(20))).toBe(5 * G);
    g = pausa(g, false, dopo(20));
    expect(statoDi(g, dopo(21))).toBe("FELICE");
    expect(statoDi(g, dopo(25))).toBe("MORTO");
  });

  it("avviso di fame sotto il 25%, una volta per pasto", () => {
    const g = prova();
    expect(daAvvisare(g, dopo(5))).toBe(false);
    expect(daAvvisare(g, dopo(5.3))).toBe(true);
    expect(daAvvisare({ ...g, avvisoFameIl: dopo(5.3) }, dopo(5.5))).toBe(false);
    expect(nutri({ ...g, avvisoFameIl: dopo(5.3) }, 1, dopo(5.5)).gattino.avvisoFameIl).toBeNull();
  });

  it("vittoria anticipata solo con tutte le schede e nessun conflitto; il 15/01 è il termine massimo", () => {
    expect(censimentoCompleto({ tutteComplete: true, schede: [1], conflitti: [] })).toBe(true);
    expect(censimentoCompleto({ tutteComplete: true, schede: [1], conflitti: [1] })).toBe(false);
    expect(censimentoCompleto({ tutteComplete: true, schede: [], conflitti: [] })).toBe(false);
    expect(fineGiro("2026-12-14").toISOString()).toBe("2027-01-15T23:00:00.000Z");
    expect(fineGiro("2027-06-14").toISOString()).toBe("2027-07-15T22:00:00.000Z");
    let g: Gattino = { ...sara(), ultimoPasto: d("2027-01-15T20:00:00Z") };
    expect(statoDi(g, d("2027-01-15T22:59:00Z"))).toBe("FELICE");
    expect(statoDi(g, d("2027-01-15T23:00:00Z"))).toBe("ADDIO");
    g = adotta(g, d("2027-01-10T21:00:00Z"));
    expect(statoDi(g, d("2027-03-01T00:00:00Z"))).toBe("ADOTTATO");
    // al giro dopo la sfida riparte con lo stesso gattino
    const nuovo = nuovoGiro(g, "2027-06-14", d("2027-06-11T08:00:00Z"));
    expect([nuovo.nome, nuovo.adottato, nuovo.rianimazioni]).toEqual(["Micio", true, 0]);
    expect(statoDi(nuovo, d("2027-06-15T08:00:00Z"))).toBe("FELICE");
  });

  it("dopo l'addio, al giro nuovo arriva un gattino nuovo da battezzare", () => {
    let g = prova();
    g = rianima(g, dopo(7)); g = rianima(g, dopo(8.5));
    expect(nuovoGiro(g, "2027-12-14", d("2027-12-14T08:00:00Z")).nome).toBeNull();
  });

  it("conta solo gli aggiornamenti veri del file", () => {
    const r = (numero: string, uso: string | null, x: Partial<RigaConfronto> = {}): RigaConfronto => ({ numero, station: "PRV1", uso, assegnatoA: null, ruolo: null, note: null, compilatoDa: null, ...x });
    const prima = [r("3330000001", "ASSEGNATO", { assegnatoA: "Mario Prova" }), r("3330000002", null)];
    expect(contaNovita(prima, [r("3330000001", "ASSEGNATO", { assegnatoA: " mario  prova " })])).toBe(0);
    expect(contaNovita(prima, [r("3330000001", "ROTAZIONE")])).toBe(1);
    expect(contaNovita(prima, [r("3330000002", "UFFICIO"), r("3330000003", "FERMA"), r("3330000004", null)])).toBe(2);
  });

  it("arriva l'11/12 (ora di Roma) per il giro del 14/12, e l'11/06 per quello di giugno", () => {
    expect(giroDelGattino(d("2026-12-10T22:59:00Z"))).toBeNull();
    expect(giroDelGattino(d("2026-12-10T23:00:00Z"))).toBe("2026-12-14");
    expect(giroDelGattino(d("2027-03-01T10:00:00Z"))).toBe("2026-12-14");
    expect(giroDelGattino(d("2027-06-10T21:59:00Z"))).toBe("2026-12-14");
    expect(giroDelGattino(d("2027-06-10T22:00:00Z"))).toBe("2027-06-14");
    // battezzato l'11/12: energia al 100% fino al 16/12, prima scadenza il 23/12 alle 00:00
    const g = sara();
    expect(energia(g, d("2026-12-11T10:00:00Z"))).toBe(1);
    expect(scadenzaDi(g, d("2026-12-11T10:00:00Z")).toISOString()).toBe("2026-12-22T23:00:00.000Z");
  });

  it("un file senza novità non sposta la scadenza; un passo sul censimento sì", () => {
    const g = prova();
    const vuoto = nutri(g, 0, dopo(3));
    expect(vuoto.gattino).toEqual(g);
    expect(scadenzaDi(vuoto.gattino, dopo(3)).valueOf()).toBe(scadenzaDi(g, dopo(3)).valueOf());
    const lavoro = nutri(g, 1, dopo(3)).gattino;
    expect(scadenzaDi(lavoro, dopo(3)).valueOf()).toBe(dopo(10).valueOf());
  });

  it("i festivi non fanno morire: con 23 ore di energia la vigilia, si arriva al 27/12", () => {
    const g: Gattino = { ...sara(), ultimoPasto: d("2026-12-18T11:00:00Z") };
    expect(statoDi(g, d("2026-12-24T12:00:00Z"))).toBe("CRITICO");
    expect(statoDi(g, d("2026-12-25T12:00:00Z"))).toBe("PAUSA");
    expect(statoDi(g, d("2026-12-26T22:00:00Z"))).toBe("PAUSA");
    expect(statoDi(g, d("2026-12-27T08:00:00Z"))).toBe("CRITICO");
    expect(scadenzaDi(g, d("2026-12-24T12:00:00Z")).toISOString()).toBe("2026-12-27T11:00:00.000Z");
    expect(statoDi(g, d("2026-12-27T11:00:00Z"))).toBe("MORTO");
  });

  it("vite: 2/2 → 1/2 → 0/2, poi addio; da adottato non muore più", () => {
    let g = prova();
    expect(2 - g.rianimazioni).toBe(2);
    g = rianima(g, dopo(7)); expect(2 - g.rianimazioni).toBe(1); expect(g.durataOre).toBe(24);
    g = rianima(g, dopo(8)); expect(2 - g.rianimazioni).toBe(0);
    expect(statoDi(g, dopo(9))).toBe("ADDIO");
    const salvo = adotta(prova(), dopo(1));
    expect(statoDi(salvo, dopo(40))).toBe("ADOTTATO");
  });

  it("scrive il tempo che manca", () => {
    expect(tempoChe(2 * G + 5 * H)).toBe("2 giorni e 5 ore");
    expect(tempoChe(3 * H)).toBe("3 ore");
    expect(tempoChe(0)).toBe("niente");
  });
});
