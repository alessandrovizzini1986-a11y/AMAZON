import { describe, expect, it } from "vitest";
import { SEGNALI, casiTessere, conPanInteri, eForte, filtraCasi, segnaliInParole, stationDeiCasi, tipoScelto, titoloCaso, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { fraseFiltro, fraseTessere } from "@/app/(app)/carburante-telepass/tessere/sintesi";
import { avvisiDaMandare, titoloAvviso } from "@/domain/casi";

const r = (giorno: string, ora: string, x: Partial<RifornimentoSegnato> = {}): RifornimentoSegnato => ({ carta: "AMZ001", station: "DLO2", giorno, ora, litri: 34, importo: 74, citta: "PAESE", indirizzo: null, km: 54321, ferma: false, notte: false, nuovo: false, solito: "ALTROVE", ...x });

describe("tessere del gasolio usate in modo strano", () => {
  it("un caso per tessera e mese, con i segnali e la somma dei soli rifornimenti segnati", () => {
    const [c, ...altri] = casiTessere([
      r("2026-11-25", "22:27:00", { notte: true, km: 12000 }), r("2026-11-03", "01:25:00", { notte: true, nuovo: true, km: 41000 }),
      r("2026-11-27", "12:00:00", { km: 15000 }),
    ]);
    expect(altri).toHaveLength(0);
    expect(c.segnali).toEqual(["NOTTE", "NUOVO"]);
    expect([c.righe.length, c.litri, c.importo]).toEqual([2, 68, 148]);
    expect(c.righe[0].giorno).toBe("2026-11-03");
    expect(titoloCaso(c)).toBe("AMZ001 (DLO2), a novembre 2026: 2 volte di notte, una volta di sera a un distributore mai usato prima");
  });
  it("accanto alla punzonatura c'è sempre il PAN: intero se l'anagrafica lo ha, altrimenti le ultime quattro cifre", () => {
    const casi = casiTessere([r("2026-11-03", "23:00:00", { notte: true, pan: "…0014" }), r("2026-11-09", "23:00:00", { notte: true, pan: "…7777" }), r("2026-11-04", "23:00:00", { notte: true, carta: "AMZ002", pan: "…0014" })]);
    const [a, b] = conPanInteri(casi, [{ identificativo: "AMZ001", pan: "7028011600000000014" }, { identificativo: "AMZ009", pan: "7028011600000007777" }]).sort((x, y) => x.carta.localeCompare(y.carta));
    expect(a.pan).toEqual(["7028011600000000014", "…7777"]); // la carta di prima con la stessa punzonatura resta con le sue cifre
    expect(b.pan).toEqual(["…0014"]); // stesse cifre, altra punzonatura: non è lei
    expect(titoloCaso(a)).toBe("AMZ001 (PAN 7028011600000000014 e …7777, DLO2), a novembre 2026: 2 volte di notte");
    expect(a.chiave).toBe(casi.find((c) => c.carta === "AMZ001")!.chiave); // la chiave non cambia: i casi già guardati restano guardati
  });
  it("i km tondi non sono un segnale (titolare 29/12/2026): da soli non fanno un caso", () => {
    const t = { km: 12000 };
    expect(casiTessere([r("2026-11-01", "10:00:00", t), r("2026-11-02", "10:00:00", t), r("2026-11-03", "10:00:00", t), r("2026-11-04", "10:00:00", t)])).toEqual([]);
    expect(SEGNALI).toEqual(["FERMA", "NOTTE", "NUOVO"]);
  });
  it("il filtro per station e per tipo di problema; un valore che non esiste non filtra", () => {
    const casi = casiTessere([r("2026-11-03", "23:00:00", { notte: true }), r("2026-11-04", "10:00:00", { ferma: true, carta: "GLS009", station: "GLS" }), r("2026-11-05", "23:30:00", { notte: true, ferma: true, carta: "AMZ003", station: "DER1" })]);
    expect(stationDeiCasi(casi)).toEqual(["DER1", "DLO2", "GLS"]);
    expect(filtraCasi(casi, { station: "GLS" }).map((c) => c.carta)).toEqual(["GLS009"]);
    expect(filtraCasi(casi, { tipo: "NOTTE" }).map((c) => c.carta).sort()).toEqual(["AMZ001", "AMZ003"]);
    expect(filtraCasi(casi, { station: "DER1", tipo: "FERMA" }).map((c) => c.carta)).toEqual(["AMZ003"]);
    expect(filtraCasi(casi, { station: "DLO2", tipo: "FERMA" })).toEqual([]);
    expect(filtraCasi(casi, {})).toHaveLength(3);
    expect([tipoScelto("notte"), tipoScelto("KM"), tipoScelto(undefined)]).toEqual(["NOTTE", "", ""]);
    expect(fraseFiltro(2, 5, "DLO2, di notte")).toBe("Con questo filtro (DLO2, di notte): 2 delle 5 tessere da guardare.");
    expect(fraseFiltro(0, 5, "GLS")).toBe("Con questo filtro (GLS): nessuna delle 5 tessere da guardare.");
    expect(fraseFiltro(3, 3, "DLO2")).toBe("Con questo filtro (DLO2): tutte le 3 tessere da guardare.");
  });
  it("con la station ferma il caso è forte anche da solo, e viene prima", () => {
    const casi = casiTessere([r("2026-11-03", "23:00:00", { notte: true }), r("2026-11-04", "10:00:00", { ferma: true, carta: "GLS009", station: "GLS" })]);
    expect(casi.map((c) => [c.carta, eForte(c)])).toEqual([["GLS009", true], ["AMZ001", false]]);
    expect(segnaliInParole(casi[0])).toBe("una volta con la station ferma");
  });
  it("un rifornimento nuovo cambia la chiave: il caso già gestito si riapre", () => {
    const a = casiTessere([r("2026-11-03", "23:00:00", { notte: true })])[0], b = casiTessere([r("2026-11-03", "23:00:00", { notte: true }), r("2026-11-09", "23:00:00", { notte: true })])[0];
    expect(a.chiave).not.toBe(b.chiave);
  });
  it("prima le tessere con più segnali; la frase comincia da lì", () => {
    const casi = casiTessere([r("2026-11-03", "23:00:00", { notte: true }), r("2026-11-04", "23:00:00", { notte: true, nuovo: true, carta: "AMZ002" })]);
    expect(casi.map((c) => c.carta)).toEqual(["AMZ002", "AMZ001"]);
    const d = { finoAl: "2026-11-30", daQuando: "2026-10", recenti: casi };
    expect(fraseTessere(d, casi)).toMatch(/^2 tessere da guardare\. Comincia da AMZ002 di DLO2/);
    expect(fraseTessere(d, [])).toBe("Nessuna da guardare: le 2 con un segnale strano sono già gestite.");
    expect(fraseTessere({ ...d, recenti: [] }, [])).toBe("Da ottobre 2026 al 30/11/2026 nessuna tessera ha dato segnali strani.");
    expect(fraseTessere(null, [])).toMatch(/^Non lo so ancora/);
  });
  it("una tessera nuova avvisa, con un titolo che si capisce", () => {
    const caso = { controllo: "TESSERA" as const, chiave: "x", titolo: "t", href: "/carburante-telepass/tessere" };
    expect(avvisiDaMandare([caso], [{ controllo: "TESSERA", chiave: "y", stato: "APERTO", nota: null }])).toHaveLength(1);
    expect(titoloAvviso("TESSERA", 1)).toBe("Gasolio: una tessera usata in modo strano");
  });
});
