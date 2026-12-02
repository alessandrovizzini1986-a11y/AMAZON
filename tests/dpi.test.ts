import { describe, it, expect } from "vitest";
import { andamento, avvisiForm, giacenze, leggiForm, leggiOrdineIncollato, pezziOrdine, prodottoDa, somma, taglia, totaleOrdine, ultimiPerStation, type Inventario, type Ordine } from "@/domain/dpi/dpi";

const H = ["Id", "Ora di inizio", "Ora di completamento", "Posta elettronica", "Nome", "DS", "Nome Cognome", "Data", "41", "42", "Gilet", "Guanti", "Pantalone S", "Pantalone M", "Felpa S", "Felpa L", "Giacca 3XL", "MESE"];
const D = (iso: string) => new Date(iso + "T00:00:00Z");
const fogli = [
  { name: "PIVOT", rows: [["MESE", "(più elementi)"], ["DS", "GILET "]] },
  { name: "Sheet1", rows: [H,
    [1, D("2026-10-01"), D("2026-10-01"), "a@x", "A", "DER1", "Rossi Aldo", D("2026-10-01"), 3, 4, 10, 0, 5, 6, 7, 8, 1, 10],
    [2, D("2026-11-02"), D("2026-11-02"), "a@x", "A", "DER1", "Rossi Aldo", D("2026-11-02"), 2, 4, 9, null, 5, 6, 7, 8, 1, 11],
    [3, D("2026-10-05"), D("2026-10-05"), "b@x", "B", "gls", "Bianchi Carla", D("2026-10-05"), 0, 1, 2, 0, 0, 0, 0, 0, 0, 10],
    [4, D("2026-10-05"), D("2026-10-05"), "c@x", "C", "MILANO", "Verdi Ugo", D("2026-10-05"), 1, 1, 1, 1, 1, 1, 1, 1, 1, 10],
  ] },
];

describe("Divise e DPI", () => {
  it("legge il foglio delle risposte, con gli spazi strani nelle intestazioni", () => {
    const l = leggiForm(fogli)!;
    expect(l.foglio).toBe("Sheet1");
    expect(l.inventari.map((x) => [x.formId, x.station, x.data])).toEqual([[1, "DER1", "2026-10-01"], [2, "DER1", "2026-11-02"], [3, "GLS", "2026-10-05"]]);
    expect(l.inventari[1].quantita).toEqual({ "SCARPE|41": 2, "SCARPE|42": 4, "GILET|TU": 9, "PANTALONE|S": 5, "PANTALONE|M": 6, "FELPA|S": 7, "FELPA|L": 8, "GIACCA|3XL": 1 });
    expect(l.scartate).toHaveLength(1);
  });
  it("la giacenza è l'ultimo form; gli ordini arrivati dopo si sommano, quelli richiesti sono in arrivo", () => {
    const inv = leggiForm(fogli)!.inventari;
    expect(ultimiPerStation(inv).get("DER1")!.formId).toBe(2);
    const righe = [{ articolo: "FELPA PESANTE", prodotto: "FELPA" as const, taglia: "L", qta: 20, codice: "", prezzo: 10 }];
    const o = (id: string, stato: Ordine["stato"], arrivatoIl: string | null): Ordine => ({ id, numero: id, data: "2026-10-20", destinazione: "DER1", fornitore: "", stato, arrivatoIl, note: "", righe });
    const g = giacenze(inv, [o("a", "ARRIVATO", "2026-11-10"), o("b", "ARRIVATO", "2026-10-25"), o("c", "RICHIESTO", null), o("d", "ANNULLATO", null)], "2026-12-02").find((x) => x.station === "DER1")!;
    expect([g.contato["FELPA|L"], g.arrivatoDopo["FELPA|L"], g.inArrivo["FELPA|L"], g.giorni]).toEqual([8, 20, 20, 30]); // l'ordine del 25/10 è già nel form del 2/11
  });
  it("ordine incollato dalla mail: prodotto, taglia, prezzo e totale", () => {
    const t = "N. ordine\tArticolo\tTaglia\tQtà\tCodice\tCategoria\tPrezzo €\tImporto €\nORD-2026-002\tPANTALONE INVERNALE IMBOTTITO GLS\tXXL\t1\t3032 NEW XXL\tPantaloni\t22.75 €\t22.75 €\nORD-2026-002\tGIUBBOTTO INVERNALE IMBOTTITO ANTIVENTO\tM\t27\t4490 NEW M\tCapispalla\t38.30 €\t1,034.10 €\nORD-2026-002\tCAPPELLO INVERNALE\tTU\t100\t9750 NEW\tAccessori\t3.70 €\t370.00 €";
    const l = leggiOrdineIncollato(t);
    expect(l.numero).toBe("ORD-2026-002");
    expect(l.righe.map((r) => [r.prodotto, r.taglia, r.qta, r.prezzo, r.codice])).toEqual([["PANTALONE", "2XL", 1, 22.75, "3032 NEW XXL"], ["GIACCA", "M", 27, 38.3, "4490 NEW M"], ["CAPPELLO", "TU", 100, 3.7, "9750 NEW"]]);
    expect([pezziOrdine(l), totaleOrdine(l)]).toEqual([128, 1426.85]);
    expect([taglia("XXXL"), taglia(""), prodottoDa("Maglietta COMIC"), prodottoDa("Penna")]).toEqual(["3XL", "TU", "MAGLIETTA", null]);
  });
  it("avvisi: form vecchio, divise ricopiate, taglie tutte uguali, due form lo stesso giorno", () => {
    const q = (v: number) => Object.fromEntries(["PANTALONE", "MAGLIETTA"].flatMap((p) => ["S", "M", "L", "XL", "2XL", "3XL"].map((tg) => [`${p}|${tg}`, v])));
    const f = (formId: number, station: string, data: string, quantita: Record<string, number>): Inventario => ({ formId, station, data, compilatoIl: data + "T10:00:0" + formId, compilatoDa: "", quantita });
    const a = avvisiForm([f(1, "DER1", "2026-09-01", q(1)), f(2, "DER1", "2026-10-01", q(1)), f(3, "DER1", "2026-10-20", q(1)), f(4, "DER2", "2026-12-01", { "PANTALONE|M": 3 }), f(5, "DER2", "2026-12-01", { "PANTALONE|M": 4 })], "2026-12-02");
    const di = (s: string) => a.filter((x) => x.station === s).map((x) => x.tipo);
    expect(di("DER1")).toEqual(["VECCHIO", "UGUALE", "TUTTI_UGUALI"]);
    expect(di("DER2")).toEqual(["DOPPIO"]);
    expect(di("GLS")).toEqual(["MANCA"]);
  });
  it("andamento: a fine mese vale l'ultimo form di ogni station fino a quel giorno", () => {
    const r = andamento(leggiForm(fogli)!.inventari, ["DER1"], ["2026-10", "2026-11"]);
    expect(r.map((x) => [x.station, x.totali.GILET, somma({ "SCARPE|41": x.totali.SCARPE })])).toEqual([[1, 10, 7], [1, 9, 6]]);
  });
});
