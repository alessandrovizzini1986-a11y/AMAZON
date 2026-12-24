"use client";

import { useEffect, useRef } from "react";

/** Meno di così dall'ultima volta non si rilegge: `focus` e `visibilitychange` arrivano insieme. */
const PAUSA_MS = 3000;

/**
 * Chiama `rileggi` quando si torna sulla pagina da un'altra scheda o da un'altra finestra: serve dove un file si carica in
 * un'altra pagina, e qui lo stato resterebbe quello di prima. All'apertura non chiama niente: quella lettura la fa la pagina.
 */
export function useAlRitorno(rileggi: () => void) {
  const f = useRef(rileggi);
  useEffect(() => { f.current = rileggi; });
  useEffect(() => {
    let ultima = Date.now();
    const torna = () => {
      if (document.hidden || Date.now() - ultima < PAUSA_MS) return;
      ultima = Date.now();
      f.current();
    };
    document.addEventListener("visibilitychange", torna); window.addEventListener("focus", torna);
    return () => { document.removeEventListener("visibilitychange", torna); window.removeEventListener("focus", torna); };
  }, []);
}
