"use client";
import { useState } from "react";
import { RegoleCitate } from "@/components/gls/RegoleCitate";
import { CASI } from "@/content/provaMattina";

/** I casi pratici: prima si prova a rispondere, poi si vede il conto, il perché e la regola parola per parola. Senza voto e senza salvare niente. */
export function Casi() {
  const [scelte, setScelte] = useState<Record<string, number>>({}), risposti = Object.keys(scelte).length, giusti = CASI.filter((c) => scelte[c.id] === c.giusta).length;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[15px]">{risposti === 0 ? "Leggi il caso e scegli una risposta: poi vedi il conto e la regola. Non c'è un voto." : risposti === CASI.length ? `Li hai visti tutti: ${giusti} giusti su ${CASI.length}. ${giusti === CASI.length ? "Perfetto." : "Rileggi gli altri con calma."}` : `Ne hai visti ${risposti} su ${CASI.length}.`}</p>
      <ol className="grid items-start gap-4 lg:grid-cols-2">{CASI.map((c, i) => {
        const s = scelte[c.id], visto = s !== undefined, ok = s === c.giusta;
        return (
          <li key={c.id} id={`caso-${c.id}`} className="card scroll-mt-28 p-4 md:p-5">
            <h2 className="text-[17.5px] font-semibold">{i + 1}. {c.titolo}</h2>
            <p className="mt-1 text-[15px]">{c.storia}</p>
            <p id={`d-${c.id}`} className="mt-2 text-[15px] font-semibold">{c.domanda}</p>
            <div role="group" aria-labelledby={`d-${c.id}`} className="mt-2 flex flex-col gap-2">{c.opzioni.map((o, k) => (
              <button key={o} type="button" aria-pressed={s === k} aria-disabled={visto} onClick={() => { if (!visto) setScelte({ ...scelte, [c.id]: k }); }}
                className={`min-h-[44px] rounded-control border px-3 py-2 text-left text-[14.5px] ${!visto ? "border-line bg-surface-raised hover:border-brand" : k === c.giusta ? "border-ok bg-ok-soft font-semibold text-ok" : s === k ? "border-danger font-semibold text-danger" : "border-line text-ink-muted"}`}>{visto && (k === c.giusta ? "✓ " : s === k ? "✗ " : "")}{o}</button>))}</div>
            <div role="status">{visto && <div className="mt-3 text-[14.5px]"><p className={`font-semibold ${ok ? "text-ok" : "text-danger"}`}>{ok ? "Giusto." : "Non proprio."}</p>
              {c.conto && <p className="mt-1 rounded-control bg-surface px-3 py-2"><b>Il conto:</b> {c.conto}</p>}
              <p className="mt-2">{c.perche}</p><p className="mt-2"><b>Cosa si fa:</b> {c.fai}</p>
              <RegoleCitate ids={c.regole} /></div>}</div>
          </li>);
      })}</ol>
      {risposti > 0 && <p><button type="button" onClick={() => { setScelte({}); window.scrollTo({ top: 0 }); }} className="btn-secondary min-h-[44px]">Rifai i casi da capo</button></p>}
    </div>
  );
}
