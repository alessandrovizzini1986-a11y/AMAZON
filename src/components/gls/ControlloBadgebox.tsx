"use client";

import type { ReactNode } from "react";
import { Guida } from "@/components/Guida";
import { Aiuto } from "@/components/Aiuto";
import { scarica } from "@/lib/presenze/excelUtil";
import { NOME_BADGEBOX, riepilogoBadgebox, type EsitoBadgebox } from "@/domain/gls/badgebox";

const h1 = (v: number) => v.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });
const giorno = (d: string) => d.slice(8, 10);
const MESI3 = ["GEN", "FEB", "MAR", "APR", "MAG", "GIU", "LUG", "AGO", "SET", "OTT", "NOV", "DIC"];

/** La tabella delle anomalie da mandare al referente di sede. */
async function scaricaBadgebox(esiti: EsitoBadgebox[], mese: string) {
  const wb = new (await import("exceljs")).default.Workbook();
  const ws = wb.addWorksheet(`Badgebox ${MESI3[Number(mese.slice(5, 7)) - 1]} ${mese.slice(0, 4)}`);
  ws.addRow(["Nome", "SIC/STD", "Ore file presenze", "Ore Badgebox", "Scarto (h)", "Mai timbrato", "Giorni lavorati senza timbratura", "Giorni con timbrature senza ore nel file", "Timbrature dispari (entrata senza uscita)", "Timbra ma non è nel file presenze (giorni)"]).font = { bold: true };
  for (const e of esiti) ws.addRow([e.nome, e.tipo, e.oreFile, e.oreBadgebox, e.scarto, e.maiTimbra ? "SÌ" : "", e.giorniSenzaTimbratura.map(giorno).join(", "), e.giorniSenzaOre.map(giorno).join(", "), e.timbratureDispari.map(giorno).join(", "), e.nonNelFile || ""]);
  ws.columns.forEach((c, i) => { c.width = i === 0 ? 32 : i >= 6 ? 34 : 14; });
  ws.views = [{ state: "frozen", ySplit: 1 }];
  await scarica(wb, `Controllo_Badgebox_GLS_${mese}.xlsx`);
}

/**
 * Chi timbra e chi no sul mese intero, con la tabella per il referente di sede: la sua casa è la Verifica GLS (ordine del
 * sito, 24/12/2026; prima stava in Costi GLS, dove resta solo per chi la Verifica non la può aprire). Il conto è sempre
 * `controlloBadgebox`: le ore timbrate sono quelle che scrive l'app, non il tempo tra entrata e uscita.
 */
export function ControlloBadgebox({ esiti, mese, nota }: { esiti: EsitoBadgebox[]; mese: string; nota?: ReactNode }) {
  const rb = riepilogoBadgebox(esiti);
  const somma = (f: (e: EsitoBadgebox) => number) => esiti.reduce((a, e) => a + f(e), 0);
  return (
    <section id="badgebox" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">{NOME_BADGEBOX}: chi timbra, sul mese intero<Guida cosa={"Per ogni persona le ore del file presenze contro le ore timbrate, e cosa non torna."} da={"il file presenze di Castel Maggiore e l'export Badgebox del mese (foglio Quantità verticali per le ore, Timbrature verticali per le entrate e le uscite)"} come={"Differenza = ore del file presenze − ore scritte dall'app Badgebox. Si segnalano chi non timbra mai, i giorni lavorati senza timbratura, le timbrature dispari, chi ha più di 8 ore di differenza nel mese e chi timbra nel gruppo GLS senza essere nel file."} perche={"È un controllo da mandare al referente della station: il costo si calcola sempre dal file presenze."} /></h2>
      <p className="text-sm text-ink-muted">È solo un controllo: il costo si calcola sempre dal file presenze. La tabella si manda al referente della station.</p>
      {nota && <p className="mt-1 text-sm text-ink-muted">{nota}</p>}
      <ul className="mt-2 flex flex-col gap-1 text-sm">
        <li>Lavorano nel file presenze ma non timbrano mai: <b>{rb.maiTimbra}</b> ({rb.maiTimbraSic} dipendenti, {rb.maiTimbraStd} somministrati)</li>
        <li>Giorni lavorati nel file senza ore Badgebox: <b>{rb.giorniSenzaTimbratura}</b>, di {rb.personeSenzaTimbratura === 1 ? "una persona" : `${rb.personeSenzaTimbratura} persone`}</li>
        <li>Più di 8 ore di differenza nel mese tra file e Badgebox: <b>{rb.oltreSoglia}</b> {rb.oltreSoglia === 1 ? "persona" : "persone"}</li>
        <li>Giorni con timbrature e nessuna ora nel file: {rb.giorniSenzaOre}; timbrature dispari: {rb.dispari}; timbrano nel gruppo GLS ma non sono nel file presenze: {rb.nonNelFile}</li>
      </ul>
      {esiti.length === 0 ? <p className="mt-2 text-sm text-ok">✓ Chi lavora timbra, e le ore tornano.</p> : (
        <>
          <div className="mt-3 max-h-96 overflow-auto">
            <table className="table-base text-sm" data-tabella="larga">
              <thead><tr><th>Nome</th><th>Tipo</th><th className="text-right">Ore file</th><th className="text-right">Ore Badgebox</th><th className="text-right">Differenza</th><th>Cosa non torna</th></tr></thead>
              <tbody>
                {esiti.map((e) => (
                  <tr key={e.cf}>
                    <td>{e.nome}</td><td>{e.tipo}</td><td className="text-right">{h1(e.oreFile)}</td><td className="text-right">{h1(e.oreBadgebox)}</td><td className="text-right">{h1(e.scarto)}</td>
                    <td>{[e.maiTimbra && "mai timbrato", e.nonNelFile && `non nel file presenze (${e.nonNelFile} gg timbrati)`, e.giorniSenzaTimbratura.length && `senza timbratura il ${e.giorniSenzaTimbratura.map(giorno).join(", ")}`, e.giorniSenzaOre.length && `timbra senza ore il ${e.giorniSenzaOre.map(giorno).join(", ")}`, e.timbratureDispari.length && `dispari il ${e.timbratureDispari.map(giorno).join(", ")}`].filter(Boolean).join("; ")}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-semibold"><td>Totale ({esiti.length} {esiti.length === 1 ? "persona" : "persone"})</td><td /><td className="text-right">{h1(somma((e) => e.oreFile))}</td><td className="text-right">{h1(somma((e) => e.oreBadgebox))}</td><td /><td /></tr></tfoot>
            </table>
          </div>
          <button type="button" className="btn-secondary mt-3" onClick={() => void scaricaBadgebox(esiti, mese)}>Scarica in Excel chi non timbra</button> <Aiuto k="costi.gls.badgebox" />
        </>
      )}
    </section>
  );
}
