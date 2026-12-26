"use client";

import { ConSigle } from "@/components/Sigle";
import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NESSUN_ERRORE, numero, type Esito, type EsercizioVista, type Risposta } from "@/domain/corsi/corsi";
import { TrackingFinto } from "@/components/TrackingFinto";
import { FacSimile } from "@/components/FacSimile";
import { consegna } from "../../actions";

/**
 * Esercizi di una lezione: tutti obbligatori, corretti insieme. Se ne sbagli uno vedi la spiegazione e riprovi
 * (gli esercizi cambiano a ogni tentativo). `conta` = la lezione è ancora da superare.
 */
export function Esercizi({ corso, slug, esercizi, variante, conta, dopo, tentativi }: {
  corso: string; slug: string; esercizi: EsercizioVista[]; variante: number; conta: boolean; dopo: { href: string; titolo: string } | null; tentativi: number;
}) {
  const router = useRouter(), path = usePathname();
  const [scelte, setScelte] = useState<Record<string, number>>({});
  const [numeri, setNumeri] = useState<Record<string, string[]>>({});
  const [celle, setCelle] = useState<Record<string, string>>({});
  const [esiti, setEsiti] = useState<Esito[] | null>(null);
  const [superata, setSuperata] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");

  const risposta = (e: EsercizioVista): Risposta => (e.tipo === "scelta" ? scelte[e.id] ?? null : e.tipo === "cella" ? celle[e.id] ?? null : e.campi.map((_, i) => numero(numeri[e.id]?.[i] ?? "")));
  const fatto = (e: EsercizioVista) => { const r = risposta(e); return Array.isArray(r) ? r.every((x) => x !== null) : r !== null; };
  const completo = esercizi.every(fatto);
  const invia = async () => {
    setBusy(true); setErrore("");
    try {
      const r = await consegna({ corso, slug, risposte: Object.fromEntries(esercizi.map((e) => [e.id, risposta(e)])), variante });
      setEsiti(r.esiti); setSuperata(r.superata);
    } catch (x) { setErrore(x instanceof Error && !/server|fetch|load failed|network/i.test(x.message) ? x.message : "Non riesco a correggere adesso. Riprova: le risposte sono ancora qui."); }
    finally { setBusy(false); }
  };
  // nuovo tentativo: la lezione da superare prende la variante dai tentativi salvati; in ripasso si passa alla variante dopo
  const riprova = () => { if (conta) router.refresh(); else router.replace(`${path}?${new URLSearchParams({ ...(new URLSearchParams(window.location.search).get("ripasso") ? { ripasso: "1" } : {}), v: String(variante + 1), test: "1" })}`); };
  const esito = (id: string) => esiti?.find((x) => x.id === id) ?? null;
  const giuste = esiti?.filter((x) => x.ok).length ?? 0;

  return (
    <section className="card flex flex-col gap-5 p-4 md:p-6" aria-label="Esercizi">
      <div>
        <h2 className="text-[19px] font-semibold">Esercizi</h2>
        <p className="text-sm text-ink-muted">{conta ? "Per passare alla lezione dopo servono tutte le risposte giuste insieme. Puoi riprovare quante volte vuoi: ogni volta le domande cambiano." : "Qui ti alleni: la lezione resta superata."}{conta && tentativi > 0 ? ` Tentativi fatti: ${tentativi}.` : ""}</p>
      </div>
      <ol className="flex flex-col gap-5">
        {esercizi.map((e, n) => {
          const r = esito(e.id);
          return (
            <li key={e.id} className={`rounded-control border p-4 ${r ? (r.ok ? "border-ok bg-ok-soft" : "border-danger bg-danger-soft") : "border-line"}`}>
              <p className="font-medium"><span className="mr-2 text-ink-muted">{n + 1}.</span><ConSigle testo={e.domanda} /></p>
              {e.tipo === "scelta" && e.facSimile && <div className="mt-3"><FacSimile file={e.facSimile} titolo="guardalo prima di rispondere" alto={420} /></div>}
              {e.tipo !== "cella" && e.tracking && <div className="mt-3"><TrackingFinto t={e.tracking} /></div>}
              {e.tipo === "cella" && (
                <div className="mt-3 flex flex-col gap-2">
                  <TrackingFinto t={e.tracking} onCella={(id) => setCelle({ ...celle, [e.id]: id })} scelta={celle[e.id] ?? null} esito={r ? (r.ok ? "ok" : "ko") : null} bloccato={!!esiti} />
                  <label className={`flex min-h-[44px] cursor-pointer items-center gap-3 self-start rounded-control border bg-surface-raised px-3 py-2 ${celle[e.id] === NESSUN_ERRORE ? "border-brand ring-1 ring-brand" : "border-[#d5dbe3]"}`}>
                    <input type="checkbox" className="h-4 w-4" disabled={!!esiti} checked={celle[e.id] === NESSUN_ERRORE} onChange={(ev) => { const c = { ...celle }; if (ev.target.checked) c[e.id] = NESSUN_ERRORE; else delete c[e.id]; setCelle(c); }} />
                    <span>Non c&apos;è nessun errore: è compilato bene</span>
                  </label>
                </div>
              )}
              {e.tipo === "scelta" && (
                <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label={`Risposta all'esercizio ${n + 1}`}>
                  {e.opzioni.map((o, i) => (
                    <label key={i} className={`flex min-h-[44px] cursor-pointer items-center gap-3 rounded-control border bg-surface-raised px-3 py-2 ${scelte[e.id] === i ? "border-brand ring-1 ring-brand" : "border-[#d5dbe3]"}`}>
                      <input type="radio" name={`${e.id}-${variante}`} className="h-4 w-4" checked={scelte[e.id] === i} disabled={!!esiti} onChange={() => setScelte({ ...scelte, [e.id]: i })} />
                      <span>{o}</span>
                    </label>
                  ))}
                </div>
              )}
              {e.tipo === "numeri" && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {e.campi.map((c, i) => (
                    <label key={c} className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">{c}
                      <input className="input h-11 w-32 font-mono text-base" inputMode="decimal" placeholder="0" disabled={!!esiti} value={numeri[e.id]?.[i] ?? ""}
                        onChange={(ev) => { const a = [...(numeri[e.id] ?? e.campi.map(() => ""))]; a[i] = ev.target.value; setNumeri({ ...numeri, [e.id]: a }); }} />
                    </label>
                  ))}
                </div>
              )}
              {r && <p className={`mt-3 text-sm ${r.ok ? "text-ok" : "text-danger"}`} role="status"><b>{r.ok ? "Giusto." : "Non è giusto."}</b> {r.ok ? "" : r.perche}</p>}
            </li>
          );
        })}
      </ol>

      {errore && <p className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      {!esiti && (
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary h-11" disabled={!completo || busy} onClick={invia}>{busy ? "Correggo…" : "Correggi le risposte"}</button>
          {!completo && <span className="text-sm text-ink-muted">Rispondi a tutti gli esercizi per poterli correggere (ne mancano {esercizi.filter((e) => !fatto(e)).length}).</span>}
        </div>
      )}
      {esiti && superata && (
        <div className="flex flex-wrap items-center gap-3 rounded-control bg-ok-soft px-4 py-3">
          <p className="mr-auto font-semibold text-ok">{conta ? "Lezione superata." : "Tutto giusto."}{conta && !dopo ? " Hai completato il corso." : ""}</p>
          {dopo ? <Link href={dopo.href} className="btn-primary">Vai avanti: {dopo.titolo}</Link> : <Link href="/corsi" className="btn-primary">Torna ai corsi</Link>}
        </div>
      )}
      {esiti && !superata && (
        <div className="flex flex-wrap items-center gap-3 rounded-control bg-warn-soft px-4 py-3">
          <p className="mr-auto text-sm text-warn"><b>{giuste} giuste su {esercizi.length}.</b> Leggi le spiegazioni in rosso, rileggi la regola qui sopra e riprova: gli esercizi cambiano.</p>
          <button type="button" className="btn-primary" onClick={riprova}>Riprova</button>
        </div>
      )}
    </section>
  );
}
