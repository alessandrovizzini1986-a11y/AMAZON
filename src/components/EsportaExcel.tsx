"use client";
import { useState } from "react";
import { scarica, tabella, type Col } from "@/lib/presenze/excelUtil";

export type FoglioExcel = { foglio: string; colonne: Col[]; righe: (string | number | null)[][] };

/** Pulsante «Scarica in Excel» della vista che si sta guardando: i dati sono già nella pagina, il file si crea nel browser. */
export function EsportaExcel({ nome, fogli, etichetta = "Scarica in Excel" }: { nome: string; fogli: FoglioExcel[]; etichetta?: string }) {
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState(false);
  const vai = async () => {
    setLavoro(true); setErrore(false);
    try {
      const wb = new (await import("exceljs")).default.Workbook();
      wb.creator = "FleetDSP";
      fogli.forEach((f, i) => tabella(wb.addWorksheet(f.foglio.slice(0, 31)), `t${i}`, f.colonne, f.righe));
      await scarica(wb, nome);
    } catch { setErrore(true); }
    finally { setLavoro(false); }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <button type="button" className="btn-secondary" disabled={lavoro} onClick={vai}>{lavoro ? "Preparo il file…" : etichetta}</button>
      {errore && <span className="text-xs text-danger" role="alert">Non sono riuscito a preparare il file: riprova.</span>}
    </span>
  );
}
