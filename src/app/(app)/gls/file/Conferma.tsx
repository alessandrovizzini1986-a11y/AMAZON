"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { erroreSalvando } from "@/lib/erroreClient";
import { confermaFile } from "./actions";

/** Il titolare fa entrare nei numeri un file «da verificare», così com'è. */
export function Conferma({ id }: { id: string }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false), [errore, setErrore] = useState("");
  const vai = async () => {
    if (lavoro || !window.confirm("Il file entra nei numeri così com'è, anche se un controllo non torna. Lo faccio?")) return;
    setLavoro(true); setErrore("");
    try { const r = await confermaFile(id); if (r.ok) router.refresh(); else setErrore(r.errore); }
    catch (e) { setErrore(erroreSalvando(e)); }
    finally { setLavoro(false); }
  };
  return (
    <span className="flex flex-col gap-1">
      <button type="button" className="btn-secondary h-10" disabled={lavoro} onClick={() => void vai()}>{lavoro ? "Salvo…" : "Va bene così, usalo nei numeri"}</button>
      {errore && <span className="text-sm text-danger" role="alert">{errore}</span>}
    </span>
  );
}
