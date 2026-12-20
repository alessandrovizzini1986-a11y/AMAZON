"use client";
import { useEffect, useState } from "react";

/** Consegna il biglietto al riquadro che ha aperto questa scheda (solo a una pagina del sito: l'origine è la nostra) e chiude. */
export function Consegna({ biglietto }: { biglietto: string }) {
  const [msg, setMsg] = useState("Collego il giro…");
  useEffect(() => {
    const chi = window.opener as Window | null;
    if (!chi) { setMsg("Questa scheda si apre dal pulsante «Collega» del giro, sulla pagina di Amazon. Se sei appena entrato nel sito: torna alla scheda di Amazon e premi di nuovo «Collega»."); return; }
    try { chi.postMessage({ tipo: "biglietto", biglietto }, window.location.origin); } catch { /* il riquadro non c'è più */ }
    setMsg("Collegato. Torna alla scheda di Amazon: il giro è partito. Questa scheda si può chiudere.");
    const t = setTimeout(() => window.close(), 400);
    return () => clearTimeout(t);
  }, [biglietto]);
  return <p className="text-sm" role="status">{msg}</p>;
}
