"use client";

import { useState } from "react";

/**
 * Il messaggio WhatsApp del giorno: un tocco lo copia, un altro apre WhatsApp con il testo già scritto (se in
 * Configurazione c'è il numero va dritto alla chat, altrimenti WhatsApp fa scegliere a chi mandarlo).
 */
export function Messaggio({ testo, numero, nome }: { testo: string; numero: string | null; nome: string | null }) {
  const [copiato, setCopiato] = useState(false);
  async function copia() {
    try { await navigator.clipboard.writeText(testo); }
    catch {
      // browser senza permesso per gli appunti: si passa da una casella di testo
      const t = document.createElement("textarea"); t.value = testo; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select();
      try { document.execCommand("copy"); } finally { t.remove(); }
    }
    setCopiato(true); setTimeout(() => setCopiato(false), 2500);
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" onClick={copia} aria-live="polite" title={nome ? `Il messaggio per ${nome}` : undefined}>{copiato ? "Copiato ✓" : "Copia il messaggio"}</button>
        <a className="btn-secondary" href={`https://wa.me/${numero ?? ""}?text=${encodeURIComponent(testo)}`} target="_blank" rel="noopener noreferrer">Apri WhatsApp</a>
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-medium text-brand">Leggi il messaggio</summary>
        <pre className="mt-2 whitespace-pre-wrap break-words rounded-control border border-line bg-surface p-3 font-sans text-sm">{testo}</pre>
      </details>
    </div>
  );
}
