"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// il pannello si scarica solo al primo uso: chi non lo usa non paga niente in peso della pagina
const Pannello = dynamic(() => import("./AssistentePannello").then((m) => m.AssistentePannello), { ssr: false });

type Stato = "chiusa" | "aperta" | "ridotta";
const CHIAVE = "fleet:assistente-finestra";

/**
 * Pulsante "Chiedi" nella barra in alto e chat dell'assistente. La chat si può ridurre a icona (tonda, in basso a destra,
 * su tutte le pagine): riaprendola la conversazione c'è ancora. Aperta, ridotta o chiusa si ricorda anche cambiando pagina.
 */
export function Assistente({ tariffa = false }: { /** la chat parla solo della proposta di tariffa GLS */ tariffa?: boolean }) {
  const [stato, setStato] = useState<Stato>("chiusa");
  const [usato, setUsato] = useState(false);
  const [nuova, setNuova] = useState(false);
  const [montato, setMontato] = useState(false);
  const statoRef = useRef(stato);
  statoRef.current = stato;
  useEffect(() => {
    setMontato(true);
    try { const s = localStorage.getItem(CHIAVE); if (s === "aperta" || s === "ridotta") { setStato(s); setUsato(true); } } catch { /* niente */ }
  }, []);
  const cambia = useCallback((s: Stato) => {
    setStato(s); setUsato(true);
    if (s === "aperta") setNuova(false);
    try { localStorage.setItem(CHIAVE, s); } catch { /* niente */ }
  }, []);
  const chiudi = useCallback(() => cambia("chiusa"), [cambia]);
  const riduci = useCallback(() => cambia("ridotta"), [cambia]);
  // risposta arrivata mentre la chat è ridotta: pallino sull'icona
  const onRisposta = useCallback(() => { if (statoRef.current !== "aperta") setNuova(true); }, []);
  return (
    <>
      <button type="button" data-tour="chiedi" onClick={() => cambia("aperta")} aria-haspopup="dialog" aria-expanded={stato === "aperta"}
        className="flex h-9 items-center gap-1.5 rounded-full border border-[#d5dbe3] px-3 text-xs font-semibold text-ink transition-colors hover:border-brand hover:text-brand md:h-10 md:text-sm" title={tariffa ? "Chiedi a Claude della proposta di tariffa" : "Chiedi all'assistente del sito"}>
        <span aria-hidden>✦</span><span className="max-[359px]:sr-only">Chiedi</span>
      </button>
      {usato && <Pannello aperto={stato === "aperta"} chiudi={chiudi} riduci={riduci} onRisposta={onRisposta} tariffa={tariffa} />}
      {montato && stato === "ridotta" && createPortal(
        <button type="button" onClick={() => cambia("aperta")} aria-label={nuova ? "Riapri la chat dell'assistente: c'è una risposta nuova" : "Riapri la chat dell'assistente"} title="Riapri la chat"
          className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] right-3 z-[90] flex h-12 w-12 items-center justify-center rounded-full bg-brand text-xl text-white shadow-lg ring-2 ring-white transition-transform hover:scale-105 md:bottom-5 md:right-5 md:h-14 md:w-14 print:hidden">
          <span aria-hidden>✦</span>
          {nuova && <span className="absolute right-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-danger ring-2 ring-white" aria-hidden />}
        </button>,
        document.body,
      )}
    </>
  );
}
