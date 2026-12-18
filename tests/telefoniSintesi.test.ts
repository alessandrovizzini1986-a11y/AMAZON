import { describe, expect, it } from "vitest";
import { riepiloga, type SimVista, type TelVista } from "@/app/(app)/telefoni/riepilogo";
import { sintesiTelefoni } from "@/app/(app)/telefoni/sintesi";

// dati inventati: nessun numero, IMEI o nome vero
const sim = (numero: string, x: Partial<SimVista> = {}): SimVista => ({
  numero, iccid: null, inWind: true, statoWind: "Attivo", attivazione: null, piano: null, contratto: null, station: "DER1", tag: null,
  assegnatario: null, stato: null, imei: null, note: null, haPin: false, haPuk: false, fonti: "file di prova", manuale: null, ...x,
});
const tel = (imei: string, x: Partial<TelVista> = {}): TelVista => ({
  imei, inWind: false, statoWind: null, attivazione: null, contratto: null, station: "DER1", tag: null, modello: null,
  assegnatario: null, stato: null, numero: null, note: null, fonti: "file di prova", manuale: null, ...x,
});

describe("Telefoni e SIM: la sintesi in testa alla pagina", () => {
  const { riepilogo: R } = riepiloga(
    [sim("3330000001"), sim("3330000002", { station: "DLO2" }), sim("3330000003", { station: null }), sim("3330000004", { station: "DLO2", manuale: "DISMESSO" })],
    [tel("350000000000001", { manuale: "ASSEGNATO" }), tel("350000000000002", { manuale: "ROTAZIONE" }), tel("350000000000003", { manuale: "SCORTA", station: "DLO2" }),
      tel("350000000000004", { manuale: "ATTIVO", station: null }), tel("350000000000005", { manuale: "DISMESSO" })],
  );
  const S = sintesiTelefoni(R);

  it("le barre sono le station vere e i loro pezzi sommati danno i telefoni attivi della tabella", () => {
    expect(S.barre.map((b) => b.station)).toEqual(["DER1", "DLO2"]);
    for (const b of S.barre) expect(b.parti.reduce((a, x) => a + x, 0)).toBe(R.station.find((r) => r.s === b.station)!.att);
    expect(S.barre.find((b) => b.station === "DER1")).toEqual({ station: "DER1", parti: [1, 1, 0, 0], sim: 1 });
  });
  it("chi non ha una station sta nel suo numero, non nelle barre", () => {
    expect(S.senzaStation).toEqual({ telefoni: 1, sim: 1 });
  });
  it("i totali sono quelli della riga Totale della tabella e tornano con i numeri grandi", () => {
    expect(S.totale).toEqual({ attivi: 4, assegnati: 1, rotazione: 1, scorta: 1, nonIndicato: 1, dismessi: 1, sim: 3 });
    expect(S.totale.attivi).toBe(R.telAttivi);
    expect(S.totale.sim).toBe(R.simAttive);
    expect(S.simDismesse).toBe(1);
    expect(S.vuoto).toBe(false);
  });
  it("senza nessun file i numeri mancano: la pagina scrive «—», non zero", () => {
    const vuota = sintesiTelefoni(riepiloga([], []).riepilogo);
    expect(vuota.vuoto).toBe(true);
    expect(vuota.barre).toEqual([]);
  });
});
