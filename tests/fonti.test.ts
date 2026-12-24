import { describe, expect, it } from "vitest";
import { fontiDaTesto } from "@/domain/fonti";

describe("dalla spiegazione alla fonte", () => {
  const h = (t: string, qui?: string) => fontiDaTesto(t, qui).map((f) => f.href);
  it("riconosce le fonti nominate nel testo", () => {
    expect(h("l'Archivio buste: i cedolini letti dai PDF dei LUL")).toEqual(["/personale-buste/archivio?vista=persone"]);
    expect(h("le fatture Amazon (righe Fuel Allowance) e le fatture Q8")).toEqual(["/fatture-amazon/registro", "/carburante-telepass/q8"]);
    expect(h("il consuntivo contabile (fatture dell'agenzia per station e mese) e l'Archivio buste degli STD")).toEqual(["/personale-buste/archivio?vista=persone", "/fatture-amazon/rimborsi/consuntivo", "/costi/parametri"]);
    expect(h("La telematica dei furgoni (portali Targa e FlottaWeb), scaricata ogni notte.")).toEqual(["/telematica/giornata"]);
    // le tariffe delle rotte Amazon stanno tra le fatture; quelle dell'agenzia e delle trasferte nei costi
    expect(h("il file di forecast di Amazon (rotte) e le tariffe delle rotte, ricavate dalle fatture Amazon", "/fatture-amazon/forecast")).toEqual(["/fatture-amazon/registro", "/fatture-amazon/tariffe"]);
    expect(h("le trasferte vengono dalle tariffe di Costo del personale → Parametri.")).toEqual(["/costi/parametri"]);
    expect(h("le tariffe dell'ultimo ADIT")).toEqual(["/costi/parametri"]);
    expect(h("le fatture (tariffe)")).toEqual([]);
    expect(h("valori inseriti a mano in questa pagina")).toEqual([]);
  });
  it("non propone la pagina in cui si è già e non supera il massimo", () => {
    expect(h("le fatture Amazon del mese", "/fatture-amazon/registro")).toEqual([]);
    expect(h("le fatture Amazon del mese", "/fatture-amazon/registro?anno=2026")).toEqual([]);
    expect(fontiDaTesto("buste, fatture Amazon, forecast, Q8, Telepass", "", 2)).toHaveLength(2);
  });
});
