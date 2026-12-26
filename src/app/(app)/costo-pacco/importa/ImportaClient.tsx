"use client";
import { fmtDateTime } from "@/lib/format";
import { useState } from "react";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Dropzone } from "@/components/Dropzone";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { validaExport, type ExportPortale } from "@/lib/costo-pacco/export-schema";
import { controlliQualita } from "@/lib/costo-pacco/qualita";
import { volumiDriverDaExport, volumiStazioneDaExport } from "@/lib/costo-pacco/mappers";
import { righePerDb, transporterDaRighe, type TabellaPortale } from "@/domain/costoPacco/upsert";
import { NOMI_ANOMALIE } from "../qualita/sintesi";
import { caricaBlocco, caricaTransporter, chiudiImport, fileGiaImportato, iniziaImport } from "../actions";

type Anteprima = { e: ExportPortale; nome: string; hash: string; avvisi: string[]; errori: string[]; anomalie: Record<string, number>; giaIl: string | null };
const TAB: { id: TabellaPortale; label: string }[] = [{ id: "stazione_giorno", label: "Station per giorno" }, { id: "driver_giorno", label: "Autisti per giorno" }, { id: "rotte_giorno", label: "Rotte" }];
const BLOCCO = 2000;
const it = (d: string) => d.split("-").reverse().join("/");

/** Il file si legge qui nel browser (contiene i nomi dei driver): al server vanno solo le righe, a blocchi. */
export function ImportaClient() {
  const [lavoro, setLavoro] = useState(false);
  const [a, setA] = useState<Anteprima | null>(null);
  const daConfermare = useDaConfermare<HTMLElement>(!!a && a.errori.length === 0);
  const [errore, setErrore] = useState<string | null>(null);
  const [stato, setStato] = useState<string | null>(null);
  const [fatto, setFatto] = useState<string | null>(null);

  async function leggi(files: File[]) {
    const f = files[0];
    if (!f) return;
    setLavoro(true); setErrore(null); setA(null); setFatto(null);
    try {
      const buf = await f.arrayBuffer();
      const hash = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const e = JSON.parse(new TextDecoder().decode(buf)) as ExportPortale;
      const v = validaExport(e);
      const anomalie: Record<string, number> = {};
      if (v.ok) for (const x of controlliQualita({ volumi: volumiStazioneDaExport(e), volumiDriver: volumiDriverDaExport(e), periodo: e.periodo })) anomalie[x.codice] = (anomalie[x.codice] ?? 0) + 1;
      setA({ e, nome: f.name, hash, avvisi: v.avvisi, errori: v.errori, anomalie, giaIl: v.ok ? await fileGiaImportato(hash) : null });
    } catch (x) { setErrore(x instanceof Error && x.message.includes("JSON") ? "Questo non è il file del portale Amazon: si chiama «amazon_portale_….json»." : "Il file non si apre. Scaricalo di nuovo e riprova."); }
    finally { setLavoro(false); }
  }

  async function conferma() {
    if (!a) return;
    const { e } = a;
    setLavoro(true); setErrore(null);
    try {
      const n = (t: TabellaPortale) => e.tabelle[t]?.righe.length ?? 0;
      const id = await iniziaImport({ nomeFile: a.nome.slice(0, 200), hashFile: a.hash, dspCodice: e.dsp.codice, periodoDa: e.periodo.da, periodoA: e.periodo.a, versioneEstrattore: String(e.versione_estrattore), righeStazione: n("stazione_giorno"), righeDriver: n("driver_giorno"), righeRotte: n("rotte_giorno"), avvisi: { avvisi: a.avvisi, anomalie: a.anomalie } });
      const tot = { nuove: 0, aggiornate: 0, invariate: 0 };
      for (const t of TAB) {
        const righe = righePerDb(t.id, e.tabelle[t.id]?.righe ?? []);
        for (let i = 0; i < righe.length; i += BLOCCO) {
          setStato(`${t.label}: ${Math.min(i + BLOCCO, righe.length).toLocaleString("it-IT", { useGrouping: "always" })} di ${righe.length.toLocaleString("it-IT", { useGrouping: "always" })}`);
          const r = await caricaBlocco(id, t.id, righe.slice(i, i + BLOCCO));
          tot.nuove += r.nuove; tot.aggiornate += r.aggiornate; tot.invariate += r.invariate;
        }
      }
      const tr = transporterDaRighe(e.tabelle.driver_giorno?.righe ?? []);
      for (let i = 0; i < tr.length; i += BLOCCO) { setStato(`Nomi degli autisti: ${Math.min(i + BLOCCO, tr.length)} di ${tr.length}`); await caricaTransporter(tr.slice(i, i + BLOCCO)); }
      const { collegati } = await chiudiImport(id, tot);
      setFatto(`Salvato ✓ Righe nuove: ${tot.nuove.toLocaleString("it-IT", { useGrouping: "always" })}. Corrette: ${tot.aggiornate.toLocaleString("it-IT", { useGrouping: "always" })}. Uguali a prima: ${tot.invariate.toLocaleString("it-IT", { useGrouping: "always" })}. Autisti riconosciuti dal nome: ${collegati}.`);
      setA(null);
    } catch { setErrore("Il caricamento si è fermato a metà. Riprova con lo stesso file: quello che è già salvato non si perde."); }
    finally { setLavoro(false); setStato(null); }
  }

  const st = a?.e.stazioni ?? [];
  return (
    <div className="flex flex-col gap-4">
      <Dropzone titolo="File dell'estrattore del portale Amazon" tipi={["portale-json"]} testo={<>Trascina qui <code>amazon_portale_….json</code>. Tra i dati il sito tiene solo i numeri.</>} accept=".json,application/json" lavoro={lavoro} onFiles={leggi} archivio={false} />
      {errore && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{errore}</p>}
      {stato && <p className="text-sm text-ink-muted" role="status">{stato}…</p>}
      {fatto && <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok" role="status">{fatto}</p>}
      {a && (
        <section ref={daConfermare} tabIndex={-1} className={`card scroll-mt-24 p-4 outline-none md:p-5 ${a.errori.length === 0 ? "border-2 border-warn" : ""}`}>
          <h2 className="mb-2 text-[19px] font-semibold">Che cosa c&apos;è in {a.nome}</h2>
          {a.errori.length > 0 ? (
            <div className="text-sm text-danger"><p className="font-semibold">Il file non si può caricare:</p><ul className="list-disc pl-5">{a.errori.map((x) => <li key={x}>{x}</li>)}</ul></div>
          ) : (
            <>
              <NonAncoraSalvato bottone="Conferma e carica" />
              <p className="mt-1 text-sm">Dal {it(a.e.periodo.da)} al {it(a.e.periodo.a)}, {st.length} station.</p>
              {a.giaIl && <p className="mt-1 text-sm font-semibold text-warn">Questo file c&apos;è già, dal {fmtDateTime(a.giaIl)}: ricaricarlo non cambia niente.</p>}
              <table className="table-base mt-3 text-sm">
                <thead><tr><ThSpiegato cosa="La parte del file." come="Station e autisti per giorno: pacchi, pacchi non ricevuti (DNR) e resi. Rotte: una riga per rotta." da="Il file del portale.">Che cosa</ThSpiegato><ThSpiegato className="text-right" cosa="Quante righe ci sono nel file." da="Il file del portale.">Righe</ThSpiegato></tr></thead>
                <tbody>{TAB.map((t) => <tr key={t.id}><td>{t.label}</td><td className="text-right font-mono">{(a.e.tabelle[t.id]?.righe.length ?? 0).toLocaleString("it-IT", { useGrouping: "always" })}</td></tr>)}</tbody>
              </table>
              <p className="mt-2 text-sm">Pacchi affidati per station: {st.map((s) => `${s.codice} ${s.spediti_periodo.toLocaleString("it-IT", { useGrouping: "always" })}`).join(" · ")}.</p>
              {a.avvisi.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm text-warn">{a.avvisi.map((x) => <li key={x}>{x}</li>)}</ul>}
              {Object.keys(a.anomalie).length > 0 && <p className="mt-2 text-sm text-ink-muted">Da guardare dopo in «Dati di Amazon: manca qualcosa?»: {Object.entries(a.anomalie).map(([k, v]) => `${NOMI_ANOMALIE[k]?.titolo.toLowerCase() ?? k} (${v})`).join(", ")}.</p>}
              <button className="btn-primary mt-3" disabled={lavoro} onClick={conferma}>Conferma e carica</button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
