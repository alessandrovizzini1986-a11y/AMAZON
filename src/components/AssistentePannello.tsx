"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pezziRisposta, MAX_STORIA } from "@/domain/assistente";

type Msg = { ruolo: "utente" | "assistente"; testo: string; errore?: boolean };
const CHIAVE = "fleet:assistente";
const ESEMPI = ["Come si fa la fine mese delle presenze?", "Chi ha caricato file questa settimana?", "Quanti furgoni attivi ci sono per station?", "Cosa vuol dire 6° giorno di domenica?"];

function Riga({ testo, chiudi }: { testo: string; chiudi: () => void }) {
  return <>{pezziRisposta(testo).map((p, j) => p.tipo === "link"
    ? <Link key={j} href={p.href} onClick={chiudi} className="font-semibold text-brand underline">{p.testo}</Link>
    : p.tipo === "grassetto" ? <b key={j}>{p.testo}</b> : <span key={j}>{p.testo}</span>)}</>;
}

/** Risposta dell'assistente: paragrafi, elenchi, titoletti e tabelle markdown (righe che iniziano con "|"). */
function Risposta({ testo, chiudi }: { testo: string; chiudi: () => void }) {
  const blocchi: ({ tipo: "riga"; testo: string } | { tipo: "tabella"; righe: string[][] })[] = [];
  for (const riga of testo.split("\n")) {
    if (/^\s*\|/.test(riga)) {
      if (/^[\s|:-]+$/.test(riga) && riga.includes("-")) continue; // riga di separazione |---|---|
      const celle = riga.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const ultimo = blocchi.at(-1);
      if (ultimo?.tipo === "tabella") ultimo.righe.push(celle); else blocchi.push({ tipo: "tabella", righe: [celle] });
    } else blocchi.push({ tipo: "riga", testo: riga });
  }
  return (
    <>{blocchi.map((b, i) => b.tipo === "tabella" ? (
      <div key={i} className="my-2 overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead><tr>{b.righe[0].map((c, j) => <th key={j} className="border-b border-line px-1.5 py-1 text-left font-semibold">{c}</th>)}</tr></thead>
          <tbody>{b.righe.slice(1).map((r, k) => <tr key={k} className="border-b border-[#eef1f4]">{r.map((c, j) => <td key={j} className="px-1.5 py-1 tabular-nums"><Riga testo={c} chiudi={chiudi} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    ) : /^#{1,4}\s/.test(b.testo) ? <p key={i} className="mt-1 font-semibold"><Riga testo={b.testo.replace(/^#{1,4}\s/, "")} chiudi={chiudi} /></p>
      : /^\s*[-*]\s/.test(b.testo) ? <p key={i} className="pl-3 -indent-2">• <Riga testo={b.testo.replace(/^\s*[-*]\s/, "")} chiudi={chiudi} /></p>
      : <p key={i} className={b.testo.trim() ? "" : "h-2"}><Riga testo={b.testo} chiudi={chiudi} /></p>)}</>
  );
}

/** Conversazione con l'assistente: resta finché la scheda è aperta (sessionStorage), si cancella con "Nuova". */
export function AssistentePannello({ aperto, chiudi }: { aperto: boolean; chiudi: () => void }) {
  const pagina = usePathname();
  const [msg, setMsg] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem(CHIAVE) ?? "[]"); } catch { return []; } });
  const [testo, setTesto] = useState("");
  const [attesa, setAttesa] = useState(false);
  const fondo = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { try { sessionStorage.setItem(CHIAVE, JSON.stringify(msg.slice(-30))); } catch { /* niente */ } fondo.current?.scrollIntoView({ block: "end" }); }, [msg, attesa]);
  useEffect(() => {
    if (!aperto) return;
    campo.current?.focus();
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") chiudi(); };
    document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc);
  }, [aperto, chiudi]);
  const manda = async (domanda: string) => {
    const q = domanda.trim();
    if (!q || attesa) return;
    const storia: Msg[] = [...msg.filter((m) => !m.errore), { ruolo: "utente", testo: q.slice(0, 4000) }];
    setMsg([...msg, { ruolo: "utente", testo: q }]); setTesto(""); setAttesa(true);
    try {
      const r = await fetch("/api/assistente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messaggi: storia.slice(-MAX_STORIA).map(({ ruolo, testo }) => ({ ruolo, testo })), pagina }) });
      const j = await r.json().catch(() => ({}));
      setMsg((m) => [...m, j.risposta ? { ruolo: "assistente", testo: j.risposta } : { ruolo: "assistente", testo: j.errore ?? "Non riesco a rispondere ora: riprova tra poco.", errore: true }]);
    } catch { setMsg((m) => [...m, { ruolo: "assistente", testo: "Sei offline o il sito non risponde: riprova tra poco.", errore: true }]); }
    setAttesa(false);
  };
  if (!aperto) return null;
  // nel body, fuori dall'intestazione: così sta sopra la barra in basso del telefono
  return createPortal(
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/20" onClick={chiudi}>
      <div role="dialog" aria-label="Assistente del sito" aria-modal="true" onClick={(e) => e.stopPropagation()}
        className="flex h-[100dvh] w-full max-w-[600px] flex-col bg-surface-raised shadow-2xl">
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div><p className="font-semibold">✦ Assistente <span className="badge-info ml-1">prova</span></p><p className="text-xs text-ink-muted">Legge vademecum e dati del sito con i tuoi permessi. Non cambia niente.</p></div>
          <div className="flex items-center gap-1">
            {msg.length > 0 && <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setMsg([])}>Nuova</button>}
            <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-ink-muted hover:bg-surface" onClick={chiudi} aria-label="Chiudi">×</button>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 text-sm leading-relaxed" aria-live="polite">
          {msg.length === 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-ink-muted">Chiedimi come si fa qualcosa, dove si trova una pagina, chi ha caricato un file, i dati di una targa.</p>
              {ESEMPI.map((e) => <button key={e} type="button" className="rounded-control border border-line px-3 py-2 text-left hover:border-brand hover:text-brand" onClick={() => manda(e)}>{e}</button>)}
            </div>
          )}
          {msg.map((m, i) => (
            <div key={i} className={`mb-3 flex ${m.ruolo === "utente" ? "justify-end" : ""}`}>
              <div className={`max-w-[88%] rounded-2xl px-3 py-2 ${m.ruolo === "utente" ? "bg-brand text-white" : m.errore ? "bg-warn-soft text-warn" : "bg-surface"}`}>
                {m.ruolo === "utente" ? m.testo : <Risposta testo={m.testo} chiudi={chiudi} />}
              </div>
            </div>
          ))}
          {attesa && <p className="text-ink-muted">Sto cercando…</p>}
          <div ref={fondo} />
        </div>
        <form className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" onSubmit={(e) => { e.preventDefault(); void manda(testo); }}>
          <div className="flex items-end gap-2">
            <textarea ref={campo} rows={2} maxLength={2000} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Scrivi la domanda…" className="input min-h-[44px] flex-1 resize-none"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void manda(testo); } }} />
            <button type="submit" className="btn-primary" disabled={attesa || !testo.trim()}>Invia</button>
          </div>
          <p className="mt-1.5 text-[11px] text-ink-faint">Risponde un&apos;intelligenza artificiale (Claude): può sbagliare, apri sempre il link per controllare.</p>
        </form>
      </div>
    </div>,
    document.body,
  );
}
