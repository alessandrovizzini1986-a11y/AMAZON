"use client";
import { useEffect, useRef, useState } from "react";
import { codiceSegnalibro } from "@/lib/portale-sync/giro";

/** Il preferito «FleetDSP – Giro portale» (l'unico per il portale Amazon): si trascina nella barra dei preferiti (o si copia). L'indirizzo è un javascript:,
 *  che React non mette negli href: lo si imposta a mano dopo il caricamento, così si può trascinare. */
export function Segnalibro() {
  const a = useRef<HTMLAnchorElement>(null);
  const [codice, setCodice] = useState("");
  const [copiato, setCopiato] = useState(false);
  useEffect(() => { const c = codiceSegnalibro(window.location.origin); setCodice(c); a.current?.setAttribute("href", c); }, []);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <a ref={a} className="btn-primary cursor-grab" onClick={(e) => { e.preventDefault(); alert("Trascina questo pulsante nella barra dei preferiti del browser. Poi, sulla pagina di logistics.amazon.it, premi il preferito."); }} title="Trascinami nella barra dei preferiti">★ FleetDSP – Giro portale</a>
      <button type="button" className="btn-secondary" disabled={!codice} onClick={async () => { try { await navigator.clipboard.writeText(codice); setCopiato(true); } catch { setCopiato(false); } }}>Copia il preferito</button>
      {copiato && <span className="text-xs text-ok" role="status">Copiato: crea un nuovo preferito e incollalo come indirizzo (URL).</span>}
    </span>
  );
}
