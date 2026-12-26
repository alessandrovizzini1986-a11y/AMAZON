"use client";

import { Guida } from "@/components/Guida";
import { avvisa, conAnnulla, nascondi } from "@/lib/avvisi";
import { SelettoreMese } from "@/components/SelettoreMese";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { workbookToGrids } from "@/lib/presenze/excelGrid";
import { isAnagraficaCDL, leggiAnagraficaCDL, riepilogoCDL, type RigaCDL, type RiepilogoCDL } from "@/domain/costi/anagrafica";
import { aggiungiFestivo, aggiungiParametro, aggiungiTariffa, anteprimaAnagrafica, eliminaFestivo, importaAnagrafica } from "../actions";
import { Aiuto } from "@/components/Aiuto";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";

import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";

const eur = (v: number) => v.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
const numIt = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

function useAzione() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  const esegui = (f: () => Promise<unknown>, messaggio: string | null = "Salvato ✓") => start(async () => {
    setErrore(null);
    try { await f(); router.refresh(); if (messaggio) avvisa(messaggio); } catch (e) { setErrore(erroreSalvando(e)); }
  });
  return { pending, errore, esegui };
}

const Err = ({ e }: { e: string | null }) => (e ? <p role="alert" className="mt-2 text-sm text-danger">{e}</p> : null);

export function NuovaTariffa() {
  const a = useAzione();
  const [f, setF] = useState({ voce: "TRASFERTA", validaDal: "", valore: "", fonte: "" });
  return (
    <form className="mt-4 flex flex-wrap items-end gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); a.esegui(() => aggiungiTariffa({ ...f, valore: numIt(f.valore), fonte: f.fonte || undefined })); }}>
      <label className="flex flex-col">Voce<select className="input" value={f.voce} onChange={(e) => setF({ ...f, voce: e.target.value })}><option value="TRASFERTA">Trasferta feriale</option><option value="TRASFERTA_DOM_EXTRA">Extra domenica</option><option value="TRASFERTA_GLS">Trasferta GLS (tutti i giorni)</option></select></label>
      <label className="flex flex-col">Valida dal<input className="input" type="date" required value={f.validaDal} onChange={(e) => setF({ ...f, validaDal: e.target.value })} /></label>
      <label className="flex flex-col">€/giorno<input className="input w-24" required inputMode="decimal" value={f.valore} onChange={(e) => setF({ ...f, valore: e.target.value })} /></label>
      <label className="flex flex-col">Fonte<input className="input" value={f.fonte} onChange={(e) => setF({ ...f, fonte: e.target.value })} placeholder="accordo, circolare…" /></label>
      <button className="btn-primary" disabled={a.pending}>Aggiungi tariffa</button> <Aiuto k="costi.tariffa" />
      <Err e={a.errore} />
    </form>
  );
}

export function NuovoParametro({ chiavi }: { chiavi: string[] }) {
  const a = useAzione();
  const [f, setF] = useState({ chiave: chiavi[0], validaDal: "", valore: "", note: "" });
  return (
    <form className="mt-4 flex flex-wrap items-end gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); a.esegui(() => aggiungiParametro({ ...f, valore: numIt(f.valore), note: f.note || undefined })); }}>
      <label className="flex flex-col">Coefficiente<select className="input" value={f.chiave} onChange={(e) => setF({ ...f, chiave: e.target.value })}>{chiavi.map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="flex flex-col">Valido dal<input className="input" type="date" required value={f.validaDal} onChange={(e) => setF({ ...f, validaDal: e.target.value })} /></label>
      <label className="flex flex-col">Valore<input className="input w-28" required inputMode="decimal" value={f.valore} onChange={(e) => setF({ ...f, valore: e.target.value })} placeholder="percentuali: 0,025" /></label>
      <label className="flex flex-col">Nota<input className="input" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
      <button className="btn-primary" disabled={a.pending}>Aggiungi valore</button> <Aiuto k="costi.parametro" />
      <Err e={a.errore} />
    </form>
  );
}

export function NuovoFestivo({ stations }: { stations: string[] }) {
  const a = useAzione();
  const [f, setF] = useState({ data: "", descrizione: "", station: "TUTTE" });
  return (
    <form className="mt-4 flex flex-wrap items-end gap-2 text-sm" onSubmit={(e) => { e.preventDefault(); a.esegui(() => aggiungiFestivo(f)); }}>
      <label className="flex flex-col">Data<input className="input" type="date" required value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
      <label className="flex flex-col">Descrizione<input className="input" required value={f.descrizione} onChange={(e) => setF({ ...f, descrizione: e.target.value })} /></label>
      <label className="flex flex-col">Station<select className="input" value={f.station} onChange={(e) => setF({ ...f, station: e.target.value })}><option>TUTTE</option>{stations.map((s) => <option key={s}>{s}</option>)}</select></label>
      <button className="btn-primary" disabled={a.pending}>Aggiungi festivo</button> <Aiuto k="costi.festivo" />
      <Err e={a.errore} />
    </form>
  );
}

export function EliminaFestivo({ id }: { id: string }) {
  const a = useAzione();
  return <button type="button" className="text-xs text-danger underline" disabled={a.pending} onClick={(e) => { const rimetti = nascondi(e.currentTarget); conAnnulla({ testo: "Festivo tolto", ripristina: rimetti, esegui: async () => a.esegui(() => eliminaFestivo(id), null) }); }}>Togli</button>;
}

type Anteprima = Awaited<ReturnType<typeof anteprimaAnagrafica>>;

export function AnagraficaCDLClient() {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [dati, setDati] = useState<{ nome: string; mese: string; righe: RigaCDL[]; scartate: number; riep: RiepilogoCDL; ante: Anteprima } | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!dati);

  const leggi = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setDati(null); setFatto(null);
    try {
      const g = await workbookToGrids(await f.arrayBuffer());
      if (!isAnagraficaCDL(g)) throw new Error("Questo file non sembra quello dei costi delle persone (CDL): non trovo il foglio «SIC Amazon TR». Serve DB_CDL_base_MMAA_AmazonGLS_BO.xlsx.");
      const a = leggiAnagraficaCDL(g);
      const mese = a.meseVersione ?? /_(\d{2})(\d{2})_/.exec(f.name)?.slice(1).reverse().map((x, i) => (i === 0 ? `20${x}` : x)).join("-") ?? "";
      if (!mese) throw new Error("Non capisco di che mese è questo file. Metti mese e anno nel nome, per esempio DB_CDL_base_1126_AmazonGLS_BO.xlsx, e trascinalo di nuovo.");
      setDati({ nome: f.name, mese, righe: a.righe, scartate: a.scartate, riep: riepilogoCDL(a.righe), ante: await anteprimaAnagrafica({ mese, righe: a.righe }) });
    } catch (e) {
      setErrore(erroreLeggendo(e));
    } finally { setLavoro(false); }
  };

  const conferma = async () => {
    if (!dati) return;
    setLavoro(true); setErrore(null);
    try {
      const r = await importaAnagrafica({ mese: dati.mese, nomeFile: dati.nome, righe: dati.righe });
      setFatto(`Costi delle persone di ${meseScritto(dati.mese)} salvati ✓ ${r.teste} persone, ${eur(r.cdl)} € al mese${r.duplicati ? ` (${r.duplicati} codici fiscali doppi, contati una volta)` : ""}.`);
      setDati(null); router.refresh();
    } catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); }
  };

  const stations = dati ? Object.keys(dati.riep.perStation).sort() : [];
  const prima = dati?.ante.riepilogoPrima;
  return (
    <div className="flex flex-col gap-3">
      <Dropzone riservato titolo="Trascina qui l'anagrafica CDL" tipi={["cdl"]} aiuto="costi.anagrafica" accept=".xlsx" lavoro={lavoro} onFiles={leggi}
        testo={<><code>DB_CDL_base_MMAA_AmazonGLS_BO.xlsx</code>: tra i dati il sito tiene solo codice fiscale, nome, station, contratto e costo.</>} />
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      {fatto && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">{fatto}</p>}
      {dati && (
        <div ref={daConfermare} tabIndex={-1} className="scroll-mt-24 rounded-control border-2 border-warn p-4 outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <h3 className="mb-2 mt-1 font-semibold">{dati.nome}<Guida cosa={"Per station quante persone e quanto costo mensile ci sono nel file appena letto, a fianco del file di prima."} da={"il file di HR DB_CDL_base appena trascinato (non ancora salvato)"} come={"Costo = somma del costo mensile di ogni persona. Sotto: chi è entrato, chi è uscito e chi ha cambiato costo o station."} perche={"Per controllare il file prima di salvarlo."} /></h3>
          <label className="mb-3 flex flex-wrap items-end gap-2 text-sm"><SelettoreMese etichetta="Mese del file" value={dati.mese} onChange={(m) => setDati({ ...dati, mese: m })} ricorda={false} />
            {dati.ante.sovrascrive && <span className="text-warn">c&apos;è già: se salvi, questo prende il suo posto</span>}
          </label>
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Station</th><th className="text-right">Persone</th><th className="text-right">Costo €</th>{prima && dati.ante.precedente && <><th className="text-right">Persone, {meseScritto(dati.ante.precedente)}</th><th className="text-right">Costo €, {meseScritto(dati.ante.precedente)}</th></>}</tr></thead>
            <tbody>
              {stations.map((s) => <tr key={s}><td>{s}</td><td className="text-right font-mono">{dati.riep.perStation[s].teste}</td><td className="text-right font-mono">{eur(dati.riep.perStation[s].cdl)}</td>
                {prima && <><td className="text-right font-mono">{prima.perStation[s]?.teste ?? 0}</td><td className="text-right font-mono">{eur(prima.perStation[s]?.cdl ?? 0)}</td></>}</tr>)}
              <tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{dati.riep.teste}</td><td className="text-right font-mono">{eur(dati.riep.cdl)}</td>{prima && <><td className="text-right font-mono">{prima.teste}</td><td className="text-right font-mono">{eur(prima.cdl)}</td></>}</tr>
            </tbody>
          </table></div>
          {dati.scartate > 0 && <p className="mt-2 text-sm text-warn">{dati.scartate === 1 ? "Una persona senza costo nel file: non la salvo." : `${dati.scartate} persone senza costo nel file: non le salvo.`}</p>}
          {dati.ante.precedente ? (
            <div className="mt-3 text-sm">
              <p>Rispetto a {meseScritto(dati.ante.precedente)}: <b>{dati.ante.nEntrati}</b> entrati, <b>{dati.ante.nUsciti}</b> usciti, <b>{dati.ante.nCambiati}</b> con costo o station cambiati.</p>
              {[["Entrati", dati.ante.entrati], ["Usciti", dati.ante.usciti]].map(([t, l]) => (l as Anteprima["entrati"]).length > 0 && (
                <details key={t as string} className="mt-1"><summary className="cursor-pointer">{t as string}</summary>
                  <ul className="ml-4 text-xs">{(l as Anteprima["entrati"]).map((r) => <li key={r.cf}>{r.nome} · {r.station} · {eur(r.cdl)} €</li>)}</ul></details>
              ))}
              {dati.ante.cambiati.length > 0 && <details className="mt-1"><summary className="cursor-pointer">Cambiati</summary>
                <ul className="ml-4 text-xs">{dati.ante.cambiati.map((r) => <li key={r.cf}>{r.nome}: {r.prima.station} {eur(r.prima.cdl)} € → {r.dopo.station} {eur(r.dopo.cdl)} €</li>)}</ul></details>}
            </div>
          ) : <p className="mt-3 text-sm text-ink-muted">È il primo file: non c&apos;è niente con cui confrontarlo.</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn-primary" disabled={lavoro || !/^\d{4}-\d{2}$/.test(dati.mese)} onClick={conferma}>Conferma e salva</button> <Aiuto k="costi.anagrafica.conferma" />
            <button type="button" className="btn-secondary" onClick={() => setDati(null)}>Annulla</button>
          </div>
        </div>
      )}
    </div>
  );
}
