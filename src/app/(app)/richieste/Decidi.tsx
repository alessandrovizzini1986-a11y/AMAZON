"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { avvisa } from "@/lib/avvisi";
import { erroreSalvando } from "@/lib/erroreClient";
import { decidiRichiesta } from "./actions";

/** Approva o scarta una richiesta fatta da un altro utente, con una nota facoltativa che arriva a chi l'ha chiesta. */
export function Decidi({ id }: { id: string }) {
  const router = useRouter();
  const [motivo, setMotivo] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const decidi = async (approva: boolean) => {
    setLavoro(true);
    try { await decidiRichiesta({ id, approva, motivo }); avvisa(approva ? "Hai detto sì ✓" : "Richiesta scartata ✓", { tipo: "ok" }); router.refresh(); }
    catch (e) { avvisa(erroreSalvando(e), { tipo: "errore" }); }
    finally { setLavoro(false); }
  };
  return (
    <div className="flex flex-col gap-2 rounded-control border border-warn/40 bg-warn-soft px-3 py-2">
      <p className="text-sm font-medium">Aspetta il tuo sì</p>
      <input className="input" placeholder="Nota per chi l'ha chiesta (facoltativa)" value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={lavoro} onClick={() => decidi(true)}>Sì, falla</button>
        <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => decidi(false)}>No, scartala</button>
      </div>
    </div>
  );
}
