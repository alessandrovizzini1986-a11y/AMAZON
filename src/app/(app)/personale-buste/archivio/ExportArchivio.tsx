"use client";

import { useState } from "react";
import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import { avvisa } from "@/lib/avvisi";
import type { TotaleVoce } from "@/domain/personale/cedolino";
import { righeExcelArchivio } from "./actions";
import type { FiltroArchivio } from "./filtro";

/** Excel dell'elenco (e dei totali per voce, se aperti). I cedolini, tutti e non solo quelli a video, si leggono al clic: così la pagina resta leggera. */
export function ExportArchivio({ filtro, voci, nome }: { filtro: FiltroArchivio; voci: TotaleVoce[] | null; nome: string }) {
  const [lavoro, setLavoro] = useState(false);
  const vai = async () => {
    setLavoro(true);
    try {
      const righe = await righeExcelArchivio(filtro);
      const wb: ExcelJS.Workbook = new (await import("exceljs")).default.Workbook();
      const eur = "#,##0.00";
      tabella(wb.addWorksheet("Cedolini"), "Cedolini", [{ name: "Busta" }, { name: "Gruppo" }, { name: "Station" }, { name: "Codice" }, { name: "Nome", width: 32 }, { name: "Qualifica", width: 22 }, { name: "Livello" }, { name: "Ore lavorate", numFmt: eur }, { name: "Giorni lavorati", numFmt: eur }, { name: "Competenze", numFmt: eur }, { name: "Trattenute", numFmt: eur }, { name: "Netto", numFmt: eur }, { name: "Da controllare" }],
        righe.map((r) => [r.meseBusta, r.gruppo, r.station, r.codice, r.nome, r.qualifica, r.livello, r.oreLav, r.ggLav, r.totCompetenze, r.totTrattenute, r.netto, r.daControllare ? "sì" : ""]));
      if (voci) tabella(wb.addWorksheet("Totali per voce"), "Voci", [{ name: "Sezione" }, { name: "Voce" }, { name: "Descrizione", width: 40 }, { name: "Persone" }, { name: "Ore o giorni", numFmt: eur }, { name: "Competenze", numFmt: eur }, { name: "Trattenute", numFmt: eur }],
        voci.map((v) => [v.sezione, v.codice, v.descrizione, v.persone, v.quantita, v.competenze, v.trattenute]));
      await scarica(wb, `Archivio_buste_${nome.replace(/[^\w-]+/g, "_")}.xlsx`);
    } catch { avvisa("Non riesco a preparare il file Excel. Ricarica la pagina e riprova.", { tipo: "errore" }); } finally { setLavoro(false); }
  };
  return <button type="button" className="btn-secondary h-10" onClick={vai} disabled={lavoro}>{lavoro ? "Preparo l'Excel…" : "Scarica in Excel"}</button>;
}
