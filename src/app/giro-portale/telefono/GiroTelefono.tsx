"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { GiroClient } from "../GiroClient";
import { azioniTelefono } from "../azioni";

type Stato = "attesa" | "collego" | "giro" | "fuori";

/**
 * Riquadro del giro dentro la pagina di Amazon. Primo passo: «Collega al sito». Si apre per un attimo una scheda del sito
 * (lì l'utente è già entrato, o entra), che consegna il biglietto a questo riquadro e si richiude. Poi parte il giro di
 * sempre. Il biglietto arriva solo da una pagina del sito aperta da qui: origine e finestra si controllano tutte e due.
 */
export function GiroTelefono() {
  const [stato, setStato] = useState<Stato>("attesa");
  const [biglietto, setBiglietto] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  const scheda = useRef<Window | null>(null);
  const azioni = useMemo(() => (biglietto ? azioniTelefono(biglietto) : null), [biglietto]);

  useEffect(() => {
    if (window.parent === window) { setStato("fuori"); return; }
    const ascolta = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin || !scheda.current || ev.source !== scheda.current) return;
      const m = ev.data as { tipo?: string; biglietto?: string } | null;
      if (m?.tipo !== "biglietto" || typeof m.biglietto !== "string" || m.biglietto.length > 2000) return;
      setBiglietto(m.biglietto); setStato("giro"); setNota("");
    };
    window.addEventListener("message", ascolta);
    return () => window.removeEventListener("message", ascolta);
  }, []);

  const collega = () => {
    const w = window.open("/giro-portale/biglietto", "_blank");
    if (!w) { setNota("Il telefono non ha aperto la scheda del sito. Consenti le finestre a comparsa per questa pagina e premi di nuovo «Collega»."); return; }
    scheda.current = w; setStato("collego");
    setNota("Si è aperta una scheda del sito. Se ti chiede di entrare, entra, poi torna qui e premi di nuovo «Collega».");
  };

  if (stato === "fuori") return <p className="text-sm">Questa pagina si apre dal preferito «FleetDSP – Giro portale», premuto sulla pagina di logistics.amazon.it dal telefono.</p>;
  if (stato === "giro" && azioni) return (
    <>
      <p className="mb-3 text-sm text-ink-muted">Resta su questa scheda, con lo schermo acceso, finché il giro non è finito. Se esci si mette in pausa: al ritorno riprende, oppure premi di nuovo il preferito.</p>
      <GiroClient telefono azioni={azioni} />
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">Prima cosa: collega questo riquadro al sito.</p>
      <button type="button" className="btn-primary self-start" onClick={collega}>{stato === "collego" ? "Collega di nuovo" : "Collega al sito e parti"}</button>
      {nota && <p className="rounded-control bg-surface-2 px-3 py-2 text-sm" role="status">{nota}</p>}
      <p className="text-xs text-ink-muted">Si apre per un attimo una scheda del sito e si richiude da sola. Password e codici di Amazon il sito non li vede.</p>
    </div>
  );
}
