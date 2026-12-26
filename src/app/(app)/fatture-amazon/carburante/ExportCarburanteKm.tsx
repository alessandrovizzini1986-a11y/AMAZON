"use client";

import type ExcelJS from "exceljs";
import { scarica, tabella } from "@/lib/presenze/excelUtil";
import type { VistaCarburante } from "./sintesi";

/** Excel del mese: station (carburante, fatturato, telematica), motivi e settimane. Dove la spesa Q8 manca la differenza è vuota, come in pagina. */
export function ExportCarburanteKm({ dati }: { dati: VistaCarburante }) {
  const vai = async () => {
    const wb: ExcelJS.Workbook = new (await import("exceljs")).default.Workbook();
    const eur = "#,##0.00", n3 = "0.000", n1 = "0.0", int = "#,##0";
    const righe = [...dati.righe, dati.totale];
    tabella(wb.addWorksheet("Per station"), "PerStation", [
      { name: "DS" }, { name: "Fatturato fino al", date: true }, { name: "Km pagati", numFmt: int }, { name: "Rimborso carburante", numFmt: eur }, { name: "€ per km pagato", numFmt: n3 },
      { name: "Q8 (no IVA)", numFmt: eur }, { name: "Litri Q8", numFmt: int }, { name: "€ al litro", numFmt: n3 }, { name: "Rimborso − Q8", numFmt: eur }, { name: "Q8 € per km pagato", numFmt: n3 },
      { name: "Litri ogni 100 km pagati", numFmt: n1 }, { name: "Pareggio L/100", numFmt: n1 }, { name: "Km pagati per litro", numFmt: n1 }, { name: "Pareggio km/litro", numFmt: n1 },
      { name: "Fatturato", numFmt: eur }, { name: "Rotte €", numFmt: eur }, { name: "Rotte", numFmt: int }, { name: "€ per rotta", numFmt: eur }, { name: "Premi", numFmt: eur }, { name: "Carburante in fattura", numFmt: eur },
      { name: "Rimborsi (pedaggi, parcheggi)", numFmt: eur }, { name: "Cancellazioni", numFmt: eur }, { name: "Altro", numFmt: eur }, { name: "Fatturato per km", numFmt: eur }, { name: "Km per rotta", numFmt: n1 }, { name: "Q8 per rotta", numFmt: eur }, { name: "Q8 % fatturato", numFmt: n1 },
      { name: "Furgoni con telematica" }, { name: "Flotta" }, { name: "Km fatti (telematica)", numFmt: int }, { name: "Consumo reale L/100", numFmt: n1 }, { name: "Km con un litro (reale)", numFmt: n1 }, { name: "Ore motore acceso da fermo", numFmt: int },
    ], righe.map((r) => [
      r.ds, r.ds === "Totale" ? null : r.taglio, r.kmPagati, r.rimborso, r.euroKmPagato, r.q8Euro, r.q8Litri, r.euroLitro, r.differenza, r.q8EuroKm, r.litri100, r.pareggio100, r.kmLitro, r.pareggioKmLitro,
      r.fatturato.totale, r.fatturato.rotte, r.fatturato.nRotte, r.euroRotta, r.fatturato.premi, r.fatturato.carburante, r.fatturato.rimborsi, r.fatturato.cancellazioni, r.fatturato.altro, r.fatturatoKm, r.kmRotta, r.carburanteRotta, r.q8SuFatturato,
      r.tel.furgoni, r.tel.flotta, r.tel.km, r.tel.consumo100, r.tel.kmLitro, r.tel.oreFermo,
    ]));
    tabella(wb.addWorksheet("Perché"), "Motivi", [{ name: "DS" }, { name: "Motivo", width: 120 }], dati.righe.flatMap((r) => r.motivi.map((m) => [r.ds, m])));
    tabella(wb.addWorksheet("Settimane"), "Settimane", [{ name: "Settimana" }, { name: "Dal", date: true }, { name: "Al", date: true }, { name: "DS" }, { name: "Km pagati", numFmt: int }, { name: "Rimborso", numFmt: eur }, { name: "Q8", numFmt: eur }, { name: "Differenza", numFmt: eur }],
      dati.settimane.flatMap((w) => Object.entries(w.perDs).map(([ds, x]) => [w.week, w.dal, w.al, ds, x.km, x.rimborso, x.q8, x.diff])));
    await scarica(wb, `Carburante_km_${dati.mese}.xlsx`);
  };
  return <button type="button" className="btn-secondary" onClick={vai}>Scarica in Excel</button>;
}
