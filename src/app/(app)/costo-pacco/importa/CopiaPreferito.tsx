"use client";
import { useState } from "react";
import { BOOKMARKLET } from "@/domain/costoPacco/bookmarklet";

/** Copia il preferito dell'estrattore: nuovo preferito nel browser, come indirizzo incolla il testo copiato. */
export function CopiaPreferito() {
  const [ok, setOk] = useState(false);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn-secondary" onClick={async () => { try { await navigator.clipboard.writeText(BOOKMARKLET); setOk(true); } catch { setOk(false); } }}>Copia il preferito «Estrattore FleetDSP»</button>
      {ok && <span className="text-xs text-ok" role="status">Copiato: crea un nuovo preferito e incollalo come indirizzo (URL).</span>}
    </span>
  );
}
