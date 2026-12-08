import { describe, expect, it } from "vitest";
import {
  conFlotta, conFlottaDaElenco, conteggiDaIndice, filtraRighe, gruppiAccesi, indiceScope, quanteArchiviate, riepilogoScope,
  righeIniziali, targhePresenti, unisciRighe, type FiltroCarburante,
} from "@/lib/carburante/filtro";
import { riepiloga, type Riga, type Stato } from "@/domain/carburante/riconciliazione";
import type { RigaPagina } from "@/lib/carburante/riconciliazione";

// righe finte: targhe, carte e luoghi inventati
let n = 0;
function riga(stato: Stato, x: Partial<RigaPagina> = {}): RigaPagina {
  n++;
  const base: Riga = {
    chiave: `Q8:finta${n}`, stato, flotta: "DER2", giorno: "2026-10-07", q8: [], eventi: [], targa: "AA000AA",
    oraQ8: "08:10", oraTarga: "08:12", litriQ8: 50, litriTarga: 50, deltaLitri: 0, euro: null, luogoQ8: "Via Finta 1, Paese", luogoTarga: "Via Finta, Paese",
    luogo: "UGUALE", distanzaKm: null, motivo: "Prova.", abituale: null,
  };
  return { ...base, archiviata: null, ...x };
}
const q8 = (identificativo: string) => ({ chiave: `k${identificativo}`, flotta: "DER2" as const, giorno: "2026-10-07", ora: "08:10:00", identificativo, litri: 50, importoNoIva: 80, prodotto: "GASOLIO", impianto: "9999", indirizzo: "Via Finta 1", citta: "Paese", km: null });
const arch = (stato: Stato) => ({ motivo: "Sensore guasto", nota: null, da: "Utente Prova", il: "2026-11-02T09:00:00.000Z", stato });

// già in ordine di gravità, come le dà il server
const RIGHE = [
  riga("SERBATOIO_FERMO", { deltaLitri: -40, euro: 64, litriTarga: null, q8: [q8("AMZ001")] }),
  riga("LITRI", { targa: "BB111BB", deltaLitri: -12.5, euro: 20, q8: [q8("AMZ002")] }),
  riga("LITRI", { targa: "BB111BB", deltaLitri: -8, euro: 13, q8: [q8("AMZ002")], archiviata: arch("LITRI") }),
  riga("LUOGO", { flotta: "GLS", targa: "CC222CC", q8: [q8("GLS001")] }),
  riga("SENZA_Q8", { targa: "BB111BB", litriQ8: null, deltaLitri: null }),
  riga("REGOLARE", { q8: [q8("AMZ001")] }),
  riga("REGOLARE", { flotta: "GLS", targa: "CC222CC", q8: [q8("GLS001")] }),
  riga("REGOLARE", { targa: "BB111BB", q8: [q8("AMZ002")], archiviata: arch("REGOLARE") }),
  riga("NON_VERIFICABILE", { targa: null, abituale: { targa: "DD333DD", volte: 5, su: 6 }, q8: [q8("AMZ003")] }),
  riga("NON_VERIFICABILE", { flotta: "GLS", targa: null, q8: [q8("GLS002")] }),
];

describe("pagina leggera: numeri dal server su tutte le righe", () => {
  const indice = indiceScope(RIGHE);
  const flotte = ["TUTTE", "DER2", "GLS"] as const;

  it("per ogni flotta, furgone e interruttore dà gli stessi numeri che la pagina calcolava con tutte le righe nel browser", () => {
    for (const flotta of flotte) {
      expect(indice.targhe[flotta]).toEqual(targhePresenti(RIGHE, flotta));
      for (const targa of [null, ...targhePresenti(RIGHE, flotta), "ZZ999ZZ"]) {
        for (const archiviate of [false, true]) {
          const f: Omit<FiltroCarburante, "mese"> = { flotta, targa, regolari: false, nonVerificabili: false, archiviate };
          const c = conteggiDaIndice(indice, f);
          expect(c.riepilogo).toEqual(riepilogoScope(RIGHE, f));
          expect(c.archiviate).toBe(quanteArchiviate(RIGHE, f));
          const scope = filtraRighe(RIGHE, { ...f, regolari: true, nonVerificabili: true });
          expect(c.regolari).toBe(scope.filter((r) => r.stato === "REGOLARE").length);
          expect(c.nonVerificabili).toBe(scope.filter((r) => r.stato === "NON_VERIFICABILE").length);
        }
      }
    }
    expect(indice.totaleRighe).toBe(RIGHE.length);
  });

  it("uno scope senza righe dà zero", () => {
    const c = conteggiDaIndice(indice, { flotta: "GLS", targa: "ZZ999ZZ", regolari: true, nonVerificabili: true, archiviate: true });
    expect(c.riepilogo).toEqual(riepiloga([]));
    expect(c.archiviate + c.regolari + c.nonVerificabili).toBe(0);
  });
});

describe("pagina leggera: righe mandate subito e caricate dopo", () => {
  it("all'apertura vanno solo le righe da guardare (archiviate comprese); con l'interruttore acceso anche il suo gruppo", () => {
    expect(righeIniziali(RIGHE, []).map((r) => r.stato)).toEqual(["SERBATOIO_FERMO", "LITRI", "LITRI", "LUOGO", "SENZA_Q8"]);
    expect(righeIniziali(RIGHE, ["REGOLARE"]).filter((r) => r.stato === "REGOLARE")).toHaveLength(3);
    expect(gruppiAccesi({ regolari: true, nonVerificabili: false })).toEqual(["REGOLARE"]);
    expect(gruppiAccesi({ regolari: true, nonVerificabili: true })).toEqual(["REGOLARE", "NON_VERIFICABILE"]);
  });

  it("unendo i gruppi caricati dopo, l'elenco e i filtri tornano uguali a quelli con tutte le righe", () => {
    const base = righeIniziali(RIGHE, []);
    const nonVer = RIGHE.filter((r) => r.stato === "NON_VERIFICABILE"), reg = RIGHE.filter((r) => r.stato === "REGOLARE");
    // in qualunque ordine arrivino i gruppi
    expect(unisciRighe(base, [...nonVer, ...reg])).toEqual(RIGHE);
    const f: Omit<FiltroCarburante, "mese"> = { flotta: "DER2", targa: null, regolari: true, nonVerificabili: false, archiviate: true };
    expect(filtraRighe(unisciRighe(base, reg), f)).toEqual(filtraRighe(RIGHE, f));
  });

  it("il cambio di flotta con l'elenco delle targhe fa come quello con tutte le righe", () => {
    const f: FiltroCarburante = { mese: "2026-10", flotta: "TUTTE", targa: "BB111BB", regolari: false, nonVerificabili: false, archiviate: false };
    const indice = indiceScope(RIGHE);
    for (const fl of ["DER2", "GLS", "TUTTE"] as const) expect(conFlottaDaElenco(f, fl, indice.targhe[fl])).toEqual(conFlotta(f, fl, RIGHE));
  });
});
