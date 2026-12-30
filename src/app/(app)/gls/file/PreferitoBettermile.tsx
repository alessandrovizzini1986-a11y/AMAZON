"use client";
import { useEffect, useRef, useState } from "react";
import { codiceSegnalibroBm, NOME_PREFERITO_BM } from "@/domain/gls/bettermile";

/** Il preferito dei giri di GLS. L'indirizzo è un javascript:, che React non mette negli href: si imposta dopo il caricamento. */
export function PreferitoBettermile() {
  const a = useRef<HTMLAnchorElement>(null), [codice, setCodice] = useState(""), [msg, setMsg] = useState("");
  useEffect(() => { const c = codiceSegnalibroBm(window.location.origin); setCodice(c); a.current?.setAttribute("href", c); }, []);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <a ref={a} className="btn-primary cursor-grab" onClick={(e) => { e.preventDefault(); setMsg("Non si preme qui: trascinalo nella barra dei preferiti. Poi premilo sulla pagina di Bettermile."); }} title="Trascinami nella barra dei preferiti">★ {NOME_PREFERITO_BM}</a>
      <button type="button" className="btn-secondary" disabled={!codice} onClick={async () => { try { await navigator.clipboard.writeText(codice); setMsg("Copiato ✓ Crea un preferito nuovo e incollalo al posto dell'indirizzo."); } catch { setMsg("Il browser non mi lascia copiare: trascina il pulsante."); } }}>Copia il preferito</button>
      {msg && <span className="text-xs text-ok" role="status">{msg}</span>}
    </span>
  );
}
