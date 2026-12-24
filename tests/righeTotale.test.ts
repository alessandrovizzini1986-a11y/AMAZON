import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { diversi, quante, sommaDi, totaliPerAppalto } from "@/domain/righeTotale";
import { eRigaTotale } from "@/domain/tabelleCorte";
import { eTotale } from "@/domain/totaleVisibile";
import { totaleFerie } from "@/app/(app)/costi/ferie/sintesi";
import { totaleDriver } from "@/app/(app)/costo-pacco/driver/sintesi";
import { totaleElenco } from "@/app/(app)/presenze/verifica/sintesi";

describe("riga Totale: conti", () => {
  it("somma saltando quello che manca e conta le persone una volta sola", () => {
    expect(sommaDi([{ a: 2 }, { a: null }, { a: 3 }], (x) => x.a)).toBe(5);
    expect(quante(1, "persona", "persone")).toBe("1 persona");
    expect(quante(1234, "persona", "persone")).toBe("1.234 persone");
    expect(diversi(["A", "B", "A"], (x) => x)).toBe(2);
  });

  it("Amazon e GLS mai nella stessa somma; le etichette sono quelle che il sito riconosce come totale", () => {
    const xs = [{ s: "DER1", n: 1 }, { s: "GLS", n: 10 }, { s: "DLO2", n: 2 }], t = totaliPerAppalto(xs, (x) => x.s === "GLS");
    expect(t.map((x) => [x.nome, sommaDi(x.righe, (r) => r.n)])).toEqual([["Totale Amazon", 3], ["Totale GLS", 10]]);
    for (const x of t) { expect(eRigaTotale(x.nome)).toBe(true); expect(eTotale(x.nome)).toBe(true); }
    expect(totaliPerAppalto(xs.slice(0, 1), (x) => x.s === "GLS").map((x) => x.nome)).toEqual(["Totale"]);
    expect(totaliPerAppalto([], () => false)).toEqual([]);
  });

  it("ferie: un valore che manca a tutte resta mancante, non zero", () => {
    const r = (valore: number | null, ferie: number) => ({ persone: 2, negativi: 1, oggi: { ferie, rol: 1, exfest: 2, valore }, fineAnno: { ferie: ferie + 1, rol: 1, exfest: 2, valore }, marzo: { persone: 1, rol: 3, exfest: 4, valore: null } });
    const t = totaleFerie([r(100, 5), r(null, 7)])!;
    expect(t).toMatchObject({ persone: 4, negativi: 2, oggi: { ferie: 12, rol: 2, exfest: 4, valore: 100 }, fineAnno: { ferie: 14 }, marzo: { persone: 2, rol: 6, exfest: 8, valore: null } });
    expect(totaleFerie([])).toBeNull();
    // i due appalti non si sommano: la pagina passa solo le station di Amazon
    expect(readFileSync("src/app/(app)/costi/ferie/page.tsx", "utf8")).toContain('amazon = stazioni.filter((s) => s.station !== "GLS"), tot = totaleFerie(amazon)');
  });

  it("driver: percentuali e costo per pacco sono somma ÷ somma, solo su chi ha il costo", () => {
    const r = (id: string, spediti: number, costo: number | null) => ({ transporterId: id, spediti, consegnati: spediti / 2, dnr: 1, conCosto: costo !== null, costoDiretto: costo ?? 0, quotaStruttura: 10 });
    const t = totaleDriver([r("a", 100, 50), r("a", 300, 30), r("b", 600, null)])!;
    expect(t).toMatchObject({ driver: 2, spediti: 1000, consegnatiPct: 50, dnrPerMille: 6, costoPersone: 80, struttura: 30 });
    expect(t.cppDiretto).toBeCloseTo(80 / 400);
    expect(t.cppPieno).toBeCloseTo(100 / 400);
    expect(totaleDriver([r("b", 10, null)])).toMatchObject({ costoPersone: null, cppPieno: null });
    expect(totaleDriver([])).toBeNull();
  });

  it("verifica tracking: conta le righe che restano con i filtri, con le parole di chi legge", () => {
    const righe = [{ driver: "A", stato: "DA_FARE" }, { driver: "A", stato: "RICHIESTA" }, { driver: "B", stato: "OK" }];
    expect(totaleElenco(righe, false)).toEqual({ persone: "2 persone", righe: "3 righe", aperte: "1 da chiedere, 1 chiesta" });
    expect(totaleElenco(righe, true).aperte).toBe("1 da correggere, 1 in lavorazione");
    expect(totaleElenco(righe.slice(2), false)).toEqual({ persone: "1 persona", righe: "1 riga", aperte: "nessuna aperta in elenco" });
    // il totale segue i filtri e conta anche oltre le prime 400 righe mostrate
    expect(readFileSync("src/app/(app)/presenze/verifica/VerificaClient.tsx", "utf8")).toContain("totaleElenco(visibili, !!ops)");
  });
});

describe("ogni tabella ha la sua riga Totale", () => {
  /** Pagina → tabelle senza totale, con il perché. */
  const PAGINE: Record<string, number> = {
    "fatture-amazon/registro/page.tsx": 0, "fatture-amazon/registro/[numero]/page.tsx": 0, "fatture-amazon/contestare/page.tsx": 0, "fatture-amazon/fatturato/page.tsx": 0,
    "costi/ferie/page.tsx": 0, "personale-buste/FerieFineAnno.tsx": 0, "personale-buste/Confronto.tsx": 0, "personale-buste/ConfrontoAdecco.tsx": 0, "personale-buste/RolExf.tsx": 0, "personale-buste/Somministrati.tsx": 0,
    "personale-buste/Incroci.tsx": 0, "personale-buste/BusteClient.tsx": 0,
    "personale-buste/archivio/page.tsx": 2, // un cedolino solo: i suoi totali e i ratei (giorni e ore insieme), niente da sommare
    "personale-buste/controlli/page.tsx": 0, "personale-buste/tredicesime/page.tsx": 0,
    "personale-malattia/MalattiaClient.tsx": 0, "costo-pacco/collegamento/page.tsx": 0, "costo-pacco/driver/page.tsx": 0,
    "presenze/verifica/VerificaClient.tsx": 0, "presenze/fine-mese/FineMeseClient.tsx": 0, "presenze/settimanale/SettimanaleClient.tsx": 0, "presenze/BloccoMog.tsx": 0, "presenze/BloccoAdecco.tsx": 0, "presenze/configurazione/page.tsx": 0,
    "telematica/giornata/GiornataClient.tsx": 0, "telematica/soste/SosteClient.tsx": 0, "telematica/soste/page.tsx": 0, "uso/page.tsx": 0, "orders/page.tsx": 0,
    "telefoni/censimento/page.tsx": 1, // il gattino: lo stato di una persona, niente da sommare
  };
  /** Un piede, oppure una cella il cui testo comincia con «Totale»: il nome di un campo (`p.totale`) non basta. */
  const haTotale = (t: string) => /<tfoot|<Piede|>\s*totale\b|"Totale"/i.test(t);
  it("il nome di un campo non vale come riga Totale", () => {
    expect(haTotale("<tbody><tr><td>{p.nome}</td><td>{eur(p.totaleConOneri)}</td></tr></tbody>")).toBe(false);
    expect(haTotale("<tbody><tr><td>TOTALE</td></tr></tbody>")).toBe(true);
    expect(haTotale('<td>{s === "NETWORK" ? "Totale" : s}</td>')).toBe(true);
  });
  for (const [pagina, senza] of Object.entries(PAGINE)) it(pagina, () => {
    const s = readFileSync(`src/app/(app)/${pagina}`, "utf8");
    // il titolo di una colonna può chiamarsi «Totale»: conta solo quello che sta nel corpo o in fondo
    // in BusteClient le tabelle stanno dentro `<Tab>`; il guscio stesso, che ha solo i figli, non conta
    const tabelle = [["<table", "</table>"], ["<Tab>", "</Tab>"]].flatMap(([apre, chiude]) => s.split(apre).slice(1).map((t) => t.slice(0, t.indexOf(chiude)))).filter((t) => t.includes("<t")).map((t) => t.replace(/<thead[\s\S]*?<\/thead>/g, ""));
    expect(tabelle.length).toBeGreaterThan(0);
    expect(tabelle.filter((t) => !haTotale(t)).length).toBe(senza);
  });
});
