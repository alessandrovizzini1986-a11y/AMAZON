"use client";

import { useState, type ReactNode } from "react";

/** Righe in vista prima di «Mostra tutte»: la stessa cifra è nella regola `.tabella-corta` di globals.css. */
export const RIGHE_IN_VISTA = 12;

/**
 * Una tabella lunga che parte accorciata senza toccare la pagina dopo che è arrivata: le righe oltre la
 * dodicesima le nasconde una regola di stile (solo a schermo: in stampa la tabella è intera), e il pulsante
 * cambia solo una classe. La tabella dentro deve avere `data-tabella-intera`, così `TabelleMobile` non la
 * accorcia a modo suo (farlo prima dell'accensione della pagina dava l'errore React #418). La riga dei totali
 * sta nel `tfoot` e resta sempre in vista.
 */
export function TabellaCorta({ righe, children }: { righe: number; children: ReactNode }) {
  const [tutte, setTutte] = useState(false);
  if (righe <= RIGHE_IN_VISTA) return <>{children}</>;
  return (
    <div className={tutte ? undefined : "tabella-corta"}>
      {children}
      <button type="button" className="btn-secondary mt-2 text-sm print:hidden" aria-expanded={tutte} onClick={() => setTutte(!tutte)}>
        {tutte ? `Mostra solo le prime ${RIGHE_IN_VISTA}` : `Mostra tutte le ${righe.toLocaleString("it-IT", { useGrouping: "always" })} righe`}
      </button>
    </div>
  );
}
