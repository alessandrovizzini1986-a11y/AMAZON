"use client";

import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import type { TotaleVoce } from "@/domain/personale/cedolino";

type Riga = { meseBusta: string; gruppo: string; station: string; codice: string; nome: string; qualifica: string; livello: string; totCompetenze: number | null; totTrattenute: number | null; netto: number | null; oreLav: number | null; ggLav: number | null; daControllare: boolean };

/** Excel dell'elenco mostrato (e dei totali per voce, se aperti). */
export function ExportArchivio({ righe, voci, nome }: { righe: Riga[]; voci: TotaleVoce[] | null; nome: string }) {
  const vai = async () => {
    const wb: ExcelJS.Workbook = new (await import("exceljs")).default.Workbook();
    const eur = "#,##0.00";
    tabella(wb.addWorksheet("Cedolini"), "Cedolini", [{ name: "Busta" }, { name: "Gruppo" }, { name: "Station" }, { name: "Codice" }, { name: "Nome", width: 32 }, { name: "Qualifica", width: 22 }, { name: "Livello" }, { name: "Ore lavorate", numFmt: eur }, { name: "Giorni lavorati", numFmt: eur }, { name: "Competenze", numFmt: eur }, { name: "Trattenute", numFmt: eur }, { name: "Netto", numFmt: eur }, { name: "Da controllare" }],
      righe.map((r) => [r.meseBusta, r.gruppo, r.station, r.codice, r.nome, r.qualifica, r.livello, r.oreLav, r.ggLav, r.totCompetenze, r.totTrattenute, r.netto, r.daControllare ? "sì" : ""]));
    if (voci) tabella(wb.addWorksheet("Totali per voce"), "Voci", [{ name: "Sezione" }, { name: "Voce" }, { name: "Descrizione", width: 40 }, { name: "Persone" }, { name: "Ore o giorni", numFmt: eur }, { name: "Competenze", numFmt: eur }, { name: "Trattenute", numFmt: eur }],
      voci.map((v) => [v.sezione, v.codice, v.descrizione, v.persone, v.quantita, v.competenze, v.trattenute]));
    await scarica(wb, `Archivio_buste_${nome.replace(/[^\w-]+/g, "_")}.xlsx`);
  };
  return <button type="button" className="btn-secondary h-10" onClick={vai}>Scarica Excel</button>;
}
