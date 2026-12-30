"use client";

import { useState } from "react";
import { erroreSalvando } from "@/lib/erroreClient";
import { NESSUNO, NOME_ZONA_MAX } from "@/domain/gls/zone";
import { salvaRuolo, salvaZona } from "./actions";

type Persona = { chi: string; nome: string };
// dopo il salvataggio si ricarica la pagina intera: `router.refresh()` e `revalidatePath` ogni tanto lasciavano i valori di prima (provato)
function useSalva() {
  const [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState(""), [detto, setDetto] = useState("");
  const fai = async (f: () => Promise<{ ok: true } | { ok: false; errore: string }>) => {
    if (lavoro) return;
    setLavoro(true); setErrore(""); setDetto("");
    try { const r = await f(); if (r.ok) { setDetto("Salvato ✓"); setTimeout(() => window.location.reload(), 700); } else setErrore(r.errore); } catch (e) { setErrore(erroreSalvando(e)); }
    setLavoro(false);
  };
  const esito = <>{errore && <p role="alert" className="basis-full rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{errore}</p>}{detto && <p role="status" className="basis-full text-sm text-ok">{detto}</p>}</>;
  return { lavoro, fai, esito, pulisci: () => { setDetto(""); setErrore(""); } };
}

/** Il nome della zona e il suo titolare, quando chi conosce il posto ne sa di più del calcolo. */
export function CorreggiZona({ codice, nome, nomeCalcolato, titolare, persone }: { codice: string; nome: string; nomeCalcolato: string | null; titolare: string; persone: Persona[] }) {
  const [n, setN] = useState(nome), [t, setT] = useState(titolare), s = useSalva();
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void s.fai(() => salvaZona({ codice, nome: n, titolare: t })); }}>
      <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-sm font-semibold">Nome della zona
        <input className="input h-11 font-normal" value={n} maxLength={NOME_ZONA_MAX} placeholder={nomeCalcolato ?? "Per esempio: Funo"} onChange={(e) => { setN(e.target.value); s.pulisci(); }} />
      </label>
      <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-sm font-semibold">Titolare
        <select className="input h-11 font-normal" value={t} onChange={(e) => { setT(e.target.value); s.pulisci(); }}>
          <option value="">Calcolato dal sito</option><option value={NESSUNO}>Nessun titolare</option>
          {persone.map((p) => <option key={p.chi} value={p.chi}>{p.nome}</option>)}
        </select>
      </label>
      <button type="submit" className="btn-primary h-11" disabled={s.lavoro}>{s.lavoro ? "Salvo…" : `Salva la zona ${codice}`}</button>
      {s.esito}
    </form>
  );
}

/** Segna una persona come jolly, o come non jolly. */
export function CorreggiJolly({ persone }: { persone: (Persona & { scelto: "jolly" | "no" | "calcola" })[] }) {
  const [chi, setChi] = useState(""), [r, setR] = useState<"jolly" | "no" | "calcola">("calcola"), s = useSalva();
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (chi) void s.fai(() => salvaRuolo({ persona: chi, ruolo: r })); }}>
      <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-sm font-semibold">Autista
        <select className="input h-11 font-normal" value={chi} onChange={(e) => { setChi(e.target.value); setR(persone.find((p) => p.chi === e.target.value)?.scelto ?? "calcola"); s.pulisci(); }}>
          <option value="">Scegli…</option>{persone.map((p) => <option key={p.chi} value={p.chi}>{p.nome}</option>)}
        </select>
      </label>
      <label className="flex min-w-0 flex-1 basis-56 flex-col gap-1 text-sm font-semibold">È un jolly?
        <select className="input h-11 font-normal" value={r} onChange={(e) => { setR(e.target.value as typeof r); s.pulisci(); }}><option value="calcola">Lo calcola il sito</option><option value="jolly">Sì, è un jolly</option><option value="no">No</option></select>
      </label>
      <button type="submit" className="btn-secondary h-11" disabled={s.lavoro || !chi}>{s.lavoro ? "Salvo…" : "Salva il ruolo"}</button>
      {s.esito}
    </form>
  );
}
