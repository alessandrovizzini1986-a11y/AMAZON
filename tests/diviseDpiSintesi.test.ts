import { describe, expect, it } from "vitest";
import { giacenze, type Inventario, type Ordine, type RigaOrdine } from "@/domain/dpi/dpi";
import { restoScorta, sintesiDpi } from "@/app/(app)/divise-dpi/sintesi";

// dati inventati
const form = (formId: number, station: string, data: string, quantita: Record<string, number>): Inventario => ({ formId, station, data, compilatoIl: `${data}T08:00:00.000Z`, compilatoDa: "Persona di prova", quantita });
const riga = (prodotto: RigaOrdine["prodotto"], taglia: string, qta: number): RigaOrdine => ({ articolo: "articolo di prova", prodotto, taglia, qta, codice: "", prezzo: 10 });
const ordine = (id: string, destinazione: string, stato: Ordine["stato"], data: string, arrivatoIl: string | null, righe: RigaOrdine[]): Ordine => ({ id, numero: id, data, destinazione, fornitore: "", stato, arrivatoIl, note: "", righe });

describe("Divise e DPI: la sintesi in testa alla pagina", () => {
  const inventari = [
    form(1, "DER1", "2026-12-01", { "GILET|TU": 10, "FELPA|M": 5 }),
    form(2, "DLO2", "2026-10-01", { "GILET|TU": 4 }),
    form(3, "GLS", "2026-12-05", { "GILET|TU": 7 }),
  ];
  // dal più recente, come li legge la pagina
  const ordini = [
    ordine("d", "DER1", "ANNULLATO", "2026-12-10", null, [riga("FELPA", "M", 99)]),
    ordine("c", "DER1", "RICHIESTO", "2026-12-08", null, [riga("FELPA", "L", 20), riga(null, "TU", 3)]),
    ordine("b", "GLS", "CONFERMATO", "2026-12-06", null, [riga("GILET", "TU", 6)]),
    ordine("a", "DER1", "ARRIVATO", "2026-11-20", "2026-12-03", [riga("FELPA", "M", 8)]),
  ];
  const S = sintesiDpi(giacenze(inventari, ordini, "2026-12-18"), ordini);

  it("i pezzi sono contati + arrivati dopo, solo Amazon; GLS resta a parte", () => {
    expect(S.pezzi).toBe(15 + 8 + 4);
    expect(S.arrivatiDopo).toBe(8);
    expect(S.gls).toBe(7);
    expect([S.conForm, S.stationAmazon]).toEqual([2, 7]);
  });
  it("una station senza form manca, non vale zero; il form vecchio è segnato", () => {
    const b = (s: string) => S.barre.find((x) => x.station === s)!;
    expect(b("DER2").pezzi).toBeNull();
    expect(b("DER1")).toMatchObject({ pezzi: 23, giorni: 17, vecchio: false, inArrivo: 20 });
    expect(b("DLO2")).toMatchObject({ pezzi: 4, vecchio: true });
    expect(S.piuVecchio).toEqual({ station: "DLO2", giorni: 78 });
    // le barre Amazon sommate danno il numero grande
    expect(S.barre.filter((x) => x.station !== "GLS").reduce((a, x) => a + (x.pezzi ?? 0), 0)).toBe(S.pezzi);
  });
  it("ordini aperti e in arrivo: gli annullati non contano, gli articoli non riconosciuti non entrano nei pezzi", () => {
    expect(S.ordiniAperti).toBe(2);
    expect([S.inArrivoAmazon, S.inArrivoGls]).toEqual([20, 6]);
    expect(S.ultimoOrdine?.id).toBe("c");
  });
  it("senza form il numero manca", () => {
    const vuota = sintesiDpi(giacenze([], [], "2026-12-18"), []);
    expect([vuota.pezzi, vuota.gls, vuota.ultimoOrdine, vuota.piuVecchio, vuota.ordiniAperti]).toEqual([null, null, null, null, 0]);
  });
  it("scorta: usciti = ordinati − giacenza taglia per taglia, mai sotto zero", () => {
    const r = restoScorta({ righe: [riga("FELPA", "M", 100), riga("FELPA", "L", 50), riga("PANTALONE", "S", 30), riga("GILET", "TU", 500), riga("FELPA", "XS", 9)] }, { "FELPA|M": 40, "FELPA|L": 70, "PANTALONE|S": 0, "GIACCA|M": 12 });
    // gilet e XS non sono nella tabella della scorta; la L ha più pezzi di quelli ordinati: usciti 0, non −20
    expect(r).toEqual({ prodotti: ["PANTALONE", "FELPA"], ordinati: 180, giacenza: 110, usciti: 60 + 0 + 30 });
  });
});
