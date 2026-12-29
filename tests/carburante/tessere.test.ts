import { describe, expect, it } from "vitest";
import { casiTessere, eForte, segnaliInParole, titoloCaso, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { fraseTessere } from "@/app/(app)/carburante-telepass/tessere/sintesi";
import { avvisiDaMandare, titoloAvviso } from "@/domain/casi";

const r = (giorno: string, ora: string, x: Partial<RifornimentoSegnato> = {}): RifornimentoSegnato => ({ carta: "AMZ001", station: "DLO2", giorno, ora, litri: 34, importo: 74, citta: "PAESE", indirizzo: null, km: 54321, ferma: false, notte: false, tondo: false, nuovo: false, solito: "ALTROVE", ...x });

describe("tessere del gasolio usate in modo strano", () => {
  it("un caso per tessera e mese, con i segnali e la somma dei soli rifornimenti segnati", () => {
    const [c, ...altri] = casiTessere([
      r("2026-11-25", "22:27:00", { notte: true, tondo: true, km: 12000 }), r("2026-11-03", "01:25:00", { notte: true, nuovo: true, tondo: true, km: 41000 }),
      r("2026-11-27", "12:00:00", { tondo: true, km: 15000 }),
    ]);
    expect(altri).toHaveLength(0);
    expect(c.segnali).toEqual(["NOTTE", "KM", "NUOVO"]);
    expect([c.righe.length, c.litri, c.importo]).toEqual([3, 102, 222]);
    expect(c.righe[0].giorno).toBe("2026-11-03");
    expect(titoloCaso(c)).toBe("AMZ001 (DLO2), a novembre 2026: 2 volte di notte, km tondi 3 volte, una volta di sera a un distributore mai usato prima");
  });
  it("i km tondi una o due volte in un mese non bastano, nemmeno a cavallo di due mesi", () => {
    const t = { tondo: true, km: 12000 };
    expect(casiTessere([r("2026-11-01", "10:00:00", t), r("2026-11-02", "10:00:00", t), r("2026-10-31", "10:00:00", t)])).toEqual([]);
    // con un altro segnale il caso c'è, ma i km non si contano
    const [c] = casiTessere([r("2026-11-01", "23:00:00", { ...t, notte: true }), r("2026-11-02", "10:00:00", t)]);
    expect([c.segnali, c.righe.length, segnaliInParole(c)]).toEqual([["NOTTE"], 1, "una volta di notte"]);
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
