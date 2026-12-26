"use client";

import { erroreLeggendo } from "@/lib/erroreClient";
import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { confrontoCentri } from "@/domain/officine";
import { anteprimaCentri, uploadCentriAction } from "./actions";

function Conferma() {
  const { pending } = useFormStatus();
  return <button className="btn-primary" disabled={pending}>{pending ? "Salvo…" : "Conferma e salva"}</button>;
}

/**
 * Il file dei centri Ayvens. Salvando cancella e riscrive tutto l'elenco, quindi prima si legge e si dice «prima N, adesso M»:
 * si salva solo con «Conferma e salva». `prima` = i centri che il sito ha adesso.
 */
export function CaricaCentri({ prima }: { prima: number }) {
  const input = useRef<HTMLInputElement>(null);
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState<string | null>(null);
  const [attesa, setAttesa] = useState<{ file: File; centri: number; righe: number } | null>(null);
  const daConfermare = useDaConfermare<HTMLDivElement>(!!attesa);
  const conFile = (file: File) => { const fd = new FormData(); fd.set("file", file); return fd; };
  const leggi = async (file: File | undefined) => {
    if (!file) return;
    setLavoro(true); setErrore(null); setAttesa(null);
    try {
      const r = await anteprimaCentri(conFile(file));
      if ("errore" in r) setErrore(r.errore); else setAttesa({ file, ...r });
    } catch (e) { setErrore(erroreLeggendo(e)); } finally { setLavoro(false); }
  };
  const c = attesa && confrontoCentri(prima, attesa.centri);
  return (
    <section id="carica" className="flex scroll-mt-28 flex-col gap-2 print:hidden">
      <div className="card flex flex-wrap items-center gap-x-3 gap-y-2 border-2 border-dashed border-[#c4ccd6] p-3 text-sm">
        <span className="min-w-0 flex-1 basis-56"><b>File nuovo dei centri Ayvens</b> <span className="text-ink-muted">«Lista centri autorizzati» (.xlsm o .xlsx): prende il posto di tutto l&apos;elenco.</span></span>
        <input ref={input} type="file" accept=".xlsm,.xlsx" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void leggi(f); }} />
        <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => input.current?.click()}>{lavoro ? "Leggo il file…" : "Scegli il file"}</button>
      </div>
      {errore && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}
      {attesa && c && (
        <div ref={daConfermare} tabIndex={-1} className="card scroll-mt-24 border-2 border-warn p-4 text-sm outline-none">
          <NonAncoraSalvato bottone="Conferma e salva" />
          <p className="mt-1"><b className="break-all">{attesa.file.name}</b>: {attesa.righe.toLocaleString("it-IT", { useGrouping: "always" })} righe, una per marchio.</p>
          <p className={`mt-1 ${c.guarda ? "font-semibold text-warn" : ""}`}>{c.testo}</p>
          {/* dentro un form: a salvataggio finito il sito rimanda alla pagina con l'esito in alto */}
          <form action={() => uploadCentriAction(conFile(attesa.file))} className="mt-3 flex flex-wrap gap-2">
            <Conferma />
            <button type="button" className="btn-secondary" onClick={() => setAttesa(null)}>Annulla</button>
          </form>
        </div>
      )}
    </section>
  );
}
