"use client";

import { Guida } from "@/components/Guida";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { estraiNumeri, numeriDaTesto } from "@/domain/fatture/allinea";
import { normalizzaNumero } from "@/domain/fatture/numero";
import { isoData, righeStorico, type EsitoStorico } from "@/domain/fatture/storico";
import { leggiAggregato } from "@/lib/fatture/leggiAggregato";
import { allineaNumeri, caricaStorico, concludiAllineamento, concludiStorico } from "./actions";
import { Aiuto } from "@/components/Aiuto";
import { Esplodi } from "@/components/Esplodi";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";

type Report = { titolo: string; righe: [string, string | number][]; elenco?: { titolo: string; voci: string[] } };

/** L'esito di una lettura: lo stesso riquadro per l'allineamento e per lo storico. */
function Esito({ report }: { report: Report }) {
  return (
    <section className="card bg-ok-soft p-4 md:p-5">
      <h2 className="mb-3 text-[19px] font-semibold text-ok">{report.titolo}</h2>
      <table className="table-base text-sm"><tbody>{report.righe.map(([k, v]) => <tr key={k}><td>{k}</td><td className="font-mono font-semibold">{typeof v === "number" ? v.toLocaleString("it-IT") : v}</td></tr>)}</tbody></table>
      {report.elenco && <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-warn">{report.elenco.titolo} ({report.elenco.voci.length})</summary><p className="mt-2 font-mono text-xs">{report.elenco.voci.join(", ")}</p></details>}
    </section>
  );
}

/** Il controllo di ogni settimana (quali numeri sono già in fatt_2026) e, a parte e chiuso in fondo, lo storico delle righe. */
export function AllineaClient({ canStorico }: { canStorico: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [incolla, setIncolla] = useState("");

  const allinea = async (valori: { numero: unknown; ds: unknown; data: unknown }[], file: string, t0: number) => {
    const e = estraiNumeri(valori.map((v) => v.numero));
    const per = new Map<string, { numero: string; ds: string; da: string | null; a: string | null }>();
    for (const v of valori) {
      const raw = v.numero === null || v.numero === undefined ? "" : String(v.numero).trim();
      if (!raw) continue;
      const n = normalizzaNumero(raw);
      const data = isoData(v.data as never);
      const x = per.get(n) ?? { numero: n, ds: String(v.ds ?? "").trim().toUpperCase(), da: data, a: data };
      if (data && (!x.da || data < x.da)) x.da = data;
      if (data && (!x.a || data > x.a)) x.a = data;
      per.set(n, x);
    }
    const lista = [...per.values()];
    let trovati = 0, nuovi = 0;
    for (let i = 0; i < lista.length; i += 2000) {
      setStato(`Allineamento ${Math.min(i + 2000, lista.length)}/${lista.length} numeri…`);
      const r = await allineaNumeri(lista.slice(i, i + 2000));
      trovati += r.trovati; nuovi += r.nuovi;
    }
    const fine = await concludiAllineamento({ file, righe: e.righe, numeri: e.numeri.length, trovati, nuovi, righeNumeroVuoto: e.righeNumeroVuoto });
    setReport({
      titolo: `Allineamento completato in ${((Date.now() - t0) / 1000).toFixed(1)} s`,
      righe: [["Righe lette in fatt_2026", e.righe], ["Numeri distinti", e.numeri.length], ["Già nel registro (segnati presenti)", trovati], ["Nuovi nel registro", nuovi],
        ["Refusi NV- corretti", e.refusiCorretti], ["Righe con Numero vuoto", e.righeNumeroVuoto], ["Esportate ma non ancora in fatt_2026", fine.esportateNonPresenti.length]],
      elenco: fine.esportateNonPresenti.length ? { titolo: "Esportate ma non ancora in fatt_2026 (scaricate ma non incollate?)", voci: fine.esportateNonPresenti } : undefined,
    });
    router.refresh();
  };

  const daFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setReport(null);
    const t0 = Date.now();
    try {
      const [x] = await leggiAggregato(f, ["fatt_2026"], ["Numero", "DS", "Data"], setStato);
      if (x.errore) throw new Error(x.errore);
      if (x.mancanti.includes("Numero")) throw new Error('nel foglio fatt_2026 manca la colonna "Numero"');
      await allinea(x.righe.map((r) => ({ numero: r.Numero, ds: r.DS, data: r.Data })), f.name, t0);
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setStato(""); setLavoro(false);
    }
  };

  const daTesto = async () => {
    setLavoro(true); setErrore(null); setReport(null);
    try {
      await allinea(numeriDaTesto(incolla).map((n) => ({ numero: n, ds: "", data: null })), "(numeri incollati)", Date.now());
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setStato(""); setLavoro(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <p className="text-sm text-ink-muted">Legge solo la colonna Numero del foglio fatt_2026 e segna nel registro le fatture già incollate. Da fare dopo ogni incolla in fatt_2026.</p>
      <Dropzone titolo="Trascina qui il file AGGREGATO" aiuto="fatture.allinea" accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={daFile}
        testo={<><code>AGGREGATO DETTAGLI FATTURA_conto_economico.xlsx</code> (anche 37 MB): si legge in background, tra i dati il sito tiene solo i numeri delle fatture.</>} />
      {stato && <p className="text-sm text-ink-muted">{stato}</p>}
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
      {report && <Esito report={report} />}
      <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Ripiego: incolla la colonna Numero<Guida cosa={"Un secondo modo per dire al sito quali fatture sono già nel tuo file: incolli i numeri invece di trascinare il file."} da={"i numeri che copi dalla colonna Numero del foglio fatt_2026"} perche={"Serve quando il file AGGREGATO è troppo pesante per questo PC."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">Se il file è troppo pesante per questo PC: in Excel seleziona la colonna Numero di fatt_2026, copia e incolla qui (un numero per riga).</p>
        <textarea className="input h-32 w-full font-mono text-xs" value={incolla} onChange={(e) => setIncolla(e.target.value)} placeholder={"INV-IT3JDBF-0002543\nINV-IT3JDBF-0002544"} />
        <button type="button" className="btn-primary mt-3" disabled={lavoro || !incolla.trim()} onClick={daTesto}>Allinea i numeri incollati</button> <Aiuto k="fatture.allinea.incolla" />
      </section>
      {canStorico && <Storico />}
    </div>
  );
}

type FoglioLetto = { nome: "fatt_2026" | "fatt_2025"; letto: EsitoStorico };

/**
 * Lo storico delle righe si carica una volta sola, non ogni settimana: sta a parte, con la sua zona, e prima di scrivere dice
 * quante righe ha letto e aspetta la conferma.
 */
function Storico() {
  const router = useRouter();
  const [con2025, setCon2025] = useState(false);
  const [lavoro, setLavoro] = useState(false);
  const [stato, setStato] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [attesa, setAttesa] = useState<{ file: string; fogli: FoglioLetto[]; saltati: string[] } | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);

  const leggi = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setReport(null); setAttesa(null);
    try {
      const letti = await leggiAggregato(f, con2025 ? ["fatt_2026", "fatt_2025"] : ["fatt_2026"], undefined, setStato);
      const saltati = letti.filter((x) => x.errore).map((x) => `${x.nome}: ${x.errore}`);
      const fogli = letti.filter((x) => !x.errore).map((x) => ({ nome: x.nome as FoglioLetto["nome"], letto: righeStorico(x.righe) })).filter((x) => x.letto.righe.length);
      if (!fogli.length) throw new Error(saltati.join("; ") || "nel file non ci sono righe da caricare");
      setAttesa({ file: f.name, fogli, saltati });
    } catch (e) {
      setErrore(e instanceof Error ? e.message : String(e));
    } finally {
      setStato(""); setLavoro(false);
    }
  };
  const salva = async () => {
    if (!attesa) return;
    setLavoro(true); setErrore(null);
    const t0 = Date.now();
    try {
      const righe: [string, string | number][] = attesa.saltati.map((x) => ["Foglio saltato", x]);
      for (const { nome, letto: e } of attesa.fogli) {
        let nuove = 0, gia = 0, pdf = 0;
        for (let i = 0; i < e.righe.length; i += 500) {
          setStato(`${nome}: invio ${Math.min(i + 500, e.righe.length)}/${e.righe.length} righe…`);
          const r = await caricaStorico({ foglio: nome, righe: e.righe.slice(i, i + 500) });
          nuove += r.nuove; gia += r.giaPresenti; pdf += r.fontePdf;
        }
        await concludiStorico({ file: attesa.file, foglio: nome, righe: e.righe.length, nuove, giaPresenti: gia, fontePdf: pdf, senzaNumero: e.senzaNumero, scartate: e.scartate });
        righe.push([`${nome}: righe lette`, e.righe.length], [`${nome}: righe nuove importate`, nuove], [`${nome}: già presenti (non duplicate)`, gia],
          [`${nome}: di fatture registrate da PDF (non toccate)`, pdf], [`${nome}: con Numero vuoto (SENZA-NUMERO-…)`, e.senzaNumero], [`${nome}: scartate (senza DS/Data/Descrizione)`, e.scartate]);
      }
      setReport({ titolo: `Carica storico completato in ${((Date.now() - t0) / 1000).toFixed(1)} s`, righe });
      setAttesa(null); router.refresh();
    } catch (e) {
      setErrore(`${e instanceof Error ? e.message : String(e)}. Le righe già inviate restano: puoi premere di nuovo «Conferma e salva», non si creano doppioni.`);
    } finally {
      setStato(""); setLavoro(false);
    }
  };
  return (
    <Esplodi id="storico" titolo="Carica lo storico (una volta sola)" riassunto="Serve solo se nel sito mancano le righe delle fatture vecchie: non fa parte del controllo di ogni settimana.">
      <div className="flex flex-col gap-4 pt-1">
        <p className="text-sm text-ink-muted">Importa tutte le righe di fatt_2026 (e, se vuoi, fatt_2025) per il Fatturato e le tariffe di Rotte previste. Le fatture registrate da PDF non vengono toccate; reimportare lo stesso file non crea doppioni.</p>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={con2025} onChange={(e) => setCon2025(e.target.checked)} /> anche il foglio fatt_2025 (sceglilo prima di trascinare il file)</label>
        <Dropzone compatta titolo="File AGGREGATO per lo storico" aiuto="fatture.storico" accept=".xlsx,.xlsm" lavoro={lavoro} onFiles={leggi}
          testo={<>Lo stesso <code>AGGREGATO DETTAGLI FATTURA_conto_economico.xlsx</code>: si legge qui nel browser, poi vedi quante righe ci sono e confermi.</>} />
        {stato && <p className="text-sm text-ink-muted" role="status">{stato}</p>}
        {errore && <p role="alert" className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger">{errore}</p>}
        {attesa && (
          <div ref={daConfermare} tabIndex={-1} className="scroll-mt-24 rounded-control border-2 border-warn p-4 text-sm outline-none">
            <NonAncoraSalvato bottone="Conferma e salva" />
            <p className="mt-1"><b className="break-all">{attesa.file}</b></p>
            <ul className="mt-1 list-disc pl-5">
              {attesa.fogli.map(({ nome, letto }) => <li key={nome}>{nome}: {letto.righe.length.toLocaleString("it-IT")} righe da caricare{letto.scartate ? `, ${letto.scartate.toLocaleString("it-IT")} scartate (senza DS, data o descrizione)` : ""}. Quelle che il sito ha già non si ripetono.</li>)}
              {attesa.saltati.map((x) => <li key={x} className="text-warn">{x}</li>)}
            </ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={lavoro} onClick={() => void salva()}>Conferma e salva</button>
              <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
            </div>
          </div>
        )}
        {report && <Esito report={report} />}
      </div>
    </Esplodi>
  );
}
