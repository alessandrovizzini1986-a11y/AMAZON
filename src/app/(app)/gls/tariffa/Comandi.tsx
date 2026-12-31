"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAvvisoUscita } from "@/components/Percorso";
import { condividiNotaTariffa, salvaNotaTariffa, togliFileTariffa, togliNotaTariffa } from "./actions";

const NIENTE = "Non ho avuto risposta: ricarica la pagina e guarda se è andato a buon fine.";

/** Toglie un file dall'elenco dopo una conferma, o ce lo rimette. */
export function TogliFile({ id, nome, rimetti = false }: { id: string; nome: string; rimetti?: boolean }) {
  const router = useRouter(), [chiedo, setChiedo] = useState(false), [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState("");
  const fai = async () => {
    setLavoro(true); setErrore("");
    try { const r = await togliFileTariffa(id, !rimetti); if (r.ok) router.refresh(); else setErrore(r.errore); } catch { setErrore(NIENTE); }
    setLavoro(false); setChiedo(false);
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-2 text-sm">
      {rimetti ? <button type="button" className="btn-secondary h-11" disabled={lavoro} onClick={() => void fai()} aria-label={`Rimetti in elenco ${nome}`}>Rimetti</button>
        : chiedo ? <><button type="button" className="btn-secondary h-11 text-danger" disabled={lavoro} onClick={() => void fai()}>Sì, toglilo</button><button type="button" className="btn-secondary h-11" disabled={lavoro} onClick={() => setChiedo(false)}>No</button></>
        : <button type="button" className="btn-secondary h-11" onClick={() => setChiedo(true)} aria-label={`Togli ${nome} dall'elenco`}>Togli</button>}
      {errore && <span role="alert" className="text-danger">{errore}</span>}
    </span>
  );
}

/** Mostra un appunto anche a chi apre la proposta, o lo toglie da lì. */
export function MostraNota({ id, condivisa }: { id: string; condivisa: boolean }) {
  const router = useRouter(), [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState("");
  const fai = async () => {
    setLavoro(true); setErrore("");
    try { const r = await condividiNotaTariffa(id, !condivisa); if (r.ok) router.refresh(); else setErrore(r.errore); } catch { setErrore(NIENTE); }
    setLavoro(false);
  };
  return <span className="inline-flex flex-wrap items-center gap-2 text-sm">{condivisa && <b className="text-ok">Lo legge anche chi apre la proposta.</b>}<button type="button" className="btn-secondary h-11 text-sm" disabled={lavoro} onClick={() => void fai()}>{condivisa ? "Togli dalla proposta" : "Mostra nella proposta"}</button>{errore && <span role="alert" className="text-danger">{errore}</span>}</span>;
}

type Nota = { id: string; titolo: string; sintesi: string; testo: string; numeri: string };
/** «Correggi» su un appunto che c'è, «Aggiungi un appunto» in fondo. */
export function ScriviNota({ nota, togliere = false }: { nota: Nota | null; togliere?: boolean }) {
  const vuota = { titolo: "", sintesi: "", testo: "", numeri: "" };
  const router = useRouter(), [aperto, setAperto] = useState(false), [x, setX] = useState(vuota), [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState("");
  const base = nota ?? vuota, cambiato = aperto && (x.titolo !== base.titolo || x.sintesi !== base.sintesi || x.testo !== base.testo || x.numeri !== base.numeri);
  useAvvisoUscita(cambiato);
  const manda = async (f: () => Promise<{ ok: true } | { ok: false; errore: string }>) => {
    setLavoro(true); setErrore("");
    try { const r = await f(); if (r.ok) { setAperto(false); router.refresh(); } else setErrore(r.errore); } catch { setErrore(NIENTE); }
    setLavoro(false);
  };
  if (!aperto) return <button type="button" className={nota ? "btn-secondary h-11 text-sm" : "btn-secondary h-11 self-start"} onClick={() => { setX({ titolo: base.titolo, sintesi: base.sintesi, testo: base.testo, numeri: base.numeri }); setErrore(""); setAperto(true); }}>{nota ? "Correggi" : "Aggiungi un appunto"}</button>;
  const campo = (k: keyof typeof vuota) => ({ value: x[k], onChange: (e: { target: { value: string } }) => setX({ ...x, [k]: e.target.value }) });
  return (
    <span className="flex w-full flex-col gap-3 rounded-card border border-line bg-surface p-4 text-sm text-ink">
      <label className="flex flex-col gap-1 font-semibold">Titolo<input className="input h-11 font-normal" maxLength={160} {...campo("titolo")} /></label>
      <label className="flex flex-col gap-1 font-semibold">La conclusione in una riga<input className="input h-11 font-normal" maxLength={300} {...campo("sintesi")} /></label>
      <label className="flex flex-col gap-1 font-semibold">Testo<textarea className="input min-h-64 py-2 font-normal" {...campo("testo")} /></label>
      {(!togliere && nota) && <label className="flex flex-col gap-1 font-semibold">I numeri in testa: uno per riga, «nome | valore | spiegazione»<textarea className="input min-h-32 py-2 font-normal" {...campo("numeri")} /></label>}
      {errore && <span role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-danger">{errore}</span>}
      <span className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary h-11" disabled={lavoro || !cambiato} onClick={() => void manda(() => salvaNotaTariffa({ id: nota?.id ?? null, ...x }))}>Salva l&apos;appunto</button>
        <button type="button" className="btn-secondary h-11" disabled={lavoro} onClick={() => setAperto(false)}>Annulla</button>
        {togliere && nota && <button type="button" className="btn-secondary h-11 text-danger" disabled={lavoro} onClick={() => void manda(() => togliNotaTariffa(nota.id))}>Togli l&apos;appunto</button>}
      </span>
    </span>
  );
}
