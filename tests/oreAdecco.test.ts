import { describe, expect, it } from "vitest";
import { campoVoce, confrontaGiorni, confrontaMese, isReportOreAdecco, leggiReportOre } from "@/domain/personale/oreAdecco";
import type { SheetGrid } from "@/domain/presenze/grid";

const H = ["CDC", "Filiale", "N° Contratto", "N° Lettera", "Matricola", "Codice Fiscale", "Cognome", "Nome", "DataInizioLettera", "DataFine", "TipoOrario", "Percentuale Part-time", "Data", "giorno", "Quantità", "Costo", "Tariffa", "InvoiceDescription", "TypeInvoiceId", "mansione", "Ccnl", "CDC", "PROGETTO", "Progetto OF", "STATION/PLANT/PV", "ProjectBranchId"];
const CF = "PRVPRV90A01H501A", CF2 = "PRVTST91B02H501B";
const riga = (cf: string, data: string, q: number, voce: string, cdc = "5569", of = "AMZ - Gestione Delivery station", st = "PRV1") =>
  ["1", "PROVA", "1", "1", "1", cf, "Prova", "Mario", "01/01/2026", "31/12/2026", "PT", "75", data, "", q, 0, 0, voce, "FA", "", "", cdc, "", of, st, cdc];
const grid = (rows: unknown[][]): SheetGrid[] => [{ name: "Report", rows: [H, ...rows] as SheetGrid["rows"], formulas: new Set(), notes: new Map() }];

describe("Report ore lavorate di Adecco", () => {
  const g = grid([
    riga(CF, "02/11/2026", 7.8, "Stipendio"),
    riga(CF, "02/11/2026", 2, "Supplementare 18%"),
    riga(CF, "02/11/2026", 1, "Ticket Restaurant"),
    riga(CF, "08/11/2026", 7.8, "Maggiorazione Detassata 50%"), // domenica lavorata: niente Stipendio
    riga(CF, "03/11/2026", 7.8, "MALP - Malattia da pagare"),
    riga(CF, "03/11/2026", 7.8, "CEMA - Malattia da certificato"), // stessa malattia, due codici: una volta sola
    riga(CF, "04/11/2026", 7.8, "N-FS Festività  no tfr"), // festività non lavorata: non è lavoro
    riga(CF2, "02/11/2026", 6, "Stipendio", "5565", "GLS - Servizi di distribuzione Bologna", ""),
    riga(CF2, "02/11/2026", 6, "Stipendio", "5565", "GLS - Servizi di handling e distribuzione Altrove", ""), // altro progetto GLS: no
    riga(CF2, "02/11/2026", 6, "Stipendio", "9999", "ALTRO CLIENTE", ""),
  ]);
  it("riconosce il file e legge le ore per persona e giorno", () => {
    expect(isReportOreAdecco(g)).toBe(true);
    const r = leggiReportOre(g);
    expect(r.mese).toBe("2026-11");
    expect(r.altriClienti).toBe(2);
    const d = (cf: string, giorno: string) => r.giorni.find((x) => x.cf === cf && x.giorno === giorno)!;
    expect(d(CF, "2026-11-02")).toMatchObject({ lavoro: 7.8, suppl: 2, station: "PRV1" });
    expect(d(CF, "2026-11-08").lavoro).toBe(7.8);
    expect(d(CF, "2026-11-03").malattia).toBe(7.8);
    expect(d(CF, "2026-11-04").lavoro).toBe(0);
    expect(d(CF2, "2026-11-02")).toMatchObject({ lavoro: 6, station: "GLS" });
  });
  it("voci che non sono ore", () => {
    expect(campoVoce("Maggiorazione sì TFR Detassata 25%")).toBeNull();
    expect(campoVoce("C.MA - CARENZA MALATTIA")).toBeNull();
    expect(campoVoce("Straordinario Detassato 65%")).toBe("straord");
    expect(campoVoce("PNR - Permesso non retribuito")).toBe("nonRetribuite");
  });
  it("giorno per giorno: pagato non lavorato, lavorato non pagato, uguali", () => {
    const { giorni } = leggiReportOre(g);
    const lav = [{ nome: "Prova Mario", cf: CF, contratto: "", driverId: "", matricola: "", giorni: {
      "2026-11-02": { Standard: 7.8, Supplementare: 2, Accordo: 1 }, // uguale: l'Accordo non si confronta
      "2026-11-03": { MALATTIA: 7.8 }, // assenza: non è "pagato non lavorato"
      "2026-11-05": { Standard: 6 }, // lavorato, Adecco non paga
    } }];
    const d = confrontaGiorni(lav, giorni, "2026-11", "PRV1");
    expect(d.map((x) => [x.giorno, x.tipo])).toEqual([["2026-11-05", "LAVORATO_NON_PAGATO"], ["2026-11-08", "PAGATO_NON_LAVORATO"]]);
  });
  it("sul mese: Adecco paga di più, di meno, uguale", () => {
    const { giorni } = leggiReportOre(g);
    const t = (cf: string, nome: string, ore: number) => ({ station: "PRV1", cf, nome, oreLavoro: ore, oreStraord: 0, oreSuppl: 0, oreFerie: 0, oreRol: 0, oreExf: 0, oreMalattia: 0, oreInfortunio: 0 });
    const m = confrontaMese([t(CF, "Prova Mario", 10)], giorni.filter((x) => x.station !== "GLS"));
    expect(m[0]).toMatchObject({ esito: "PAGA_DI_PIU", differenza: 7.6 }); // 7,8 + 2 + 7,8 pagate contro 10
    expect(confrontaMese([t(CF, "Prova Mario", 17.6)], giorni.filter((x) => x.station !== "GLS"))[0].esito).toBe("UGUALE");
  });
});
