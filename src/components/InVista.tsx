"use client";

import { useEffect, useRef } from "react";
import { useAvvisoUscita } from "./Percorso";

/** Apre le sezioni chiuse che contengono il punto: un'anteprima o una zona di caricamento dentro una sezione chiusa non si vedrebbe. */
export function apriSezioni(el: HTMLElement | null) {
  for (let x = el; x; x = x.parentElement) if (x instanceof HTMLDetailsElement) x.open = true;
}

/**
 * Porta in vista un riquadro appena compare. Serve alle anteprime «letto, non ancora salvato»: dove la zona di caricamento
 * sta in fondo alla pagina, o il file arriva da un'altra pagina, l'anteprima nascerebbe fuori dallo schermo e il file
 * sembrerebbe caricato (richiesta #8 del sito, 18/12/2026).
 */
export function useInVista<T extends HTMLElement>(attivo: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!attivo || !ref.current) return;
    const fermo = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    apriSezioni(ref.current);
    // in alto, non al centro: un riquadro più lungo dello schermo deve mostrare il suo inizio (titolo e pulsanti)
    ref.current.scrollIntoView({ block: "start", behavior: fermo ? "auto" : "smooth" });
    ref.current.focus({ preventScroll: true });
  }, [attivo]);
  return ref;
}

/**
 * Un file letto che aspetta «Conferma e salva» (titolare 18/12/2026: «il processo deve essere sempre poka-yoke»): il
 * riquadro dell'anteprima viene in vista da solo e chi lascia la pagina senza salvare riceve l'avviso di uscita.
 * Ogni caricamento con un'anteprima da confermare lo usa: `ref` va sul riquadro dell'anteprima (con `tabIndex={-1}`).
 * `attivo` = c'è qualcosa da salvare. `aperta` = il riquadro c'è: dove il file letto può non avere niente da salvare, il
 * riquadro viene in vista lo stesso ma chi esce non riceve la domanda.
 */
export function useDaConfermare<T extends HTMLElement>(attivo: boolean, aperta = attivo) {
  useAvvisoUscita(attivo);
  return useInVista<T>(aperta);
}

/** La riga che ogni anteprima da confermare ha in testa: dice che il file non è salvato e quale pulsante lo salva. */
export function NonAncoraSalvato({ bottone, piu = false }: { bottone: string; /** più file insieme */ piu?: boolean }) {
  return <p className="w-full text-sm font-semibold text-warn">{piu ? "File letti, non ancora salvati" : "File letto, non ancora salvato"}: nel sito resta il dato di prima finché non premi «{bottone}».</p>;
}
