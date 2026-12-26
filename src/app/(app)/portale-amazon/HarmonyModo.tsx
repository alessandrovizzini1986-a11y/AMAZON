"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { erroreSalvando } from "@/lib/erroreClient";
import { impostaHarmony } from "./actions";

/** Solo super admin: accende il salvataggio automatico di Harmony dopo la prova, o lo riporta in prova. Un pulsante, una conferma. */
export function HarmonyModo({ modo, pronto }: { modo: "prova" | "attivo" | "spento"; pronto: boolean }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [errore, setErrore] = useState("");
  const metti = async (m: "prova" | "attivo" | "spento", domanda: string) => {
    if (!window.confirm(domanda)) return;
    setLavoro(true); setErrore("");
    try { await impostaHarmony(m); router.refresh(); } catch (e) { setErrore(erroreSalvando(e)); } finally { setLavoro(false); }
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      {modo === "prova" && <button type="button" className="btn-primary" disabled={lavoro || !pronto} title={pronto ? "" : "Serve almeno un giro di prova con i km che tornano"}
        onClick={() => metti("attivo", "Da ora il giro del portale salva da solo le rotte e i km pagati di Harmony. Lo faccio?")}>I numeri tornano: accendi il salvataggio</button>}
      {modo === "attivo" && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => metti("prova", "Il giro del portale torna a leggere Harmony senza salvare. Lo faccio?")}>Torna in prova</button>}
      {modo === "spento" && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => metti("prova", "Il giro del portale torna a leggere Harmony, senza salvare. Lo faccio?")}>Riaccendi in prova</button>}
      {modo !== "spento" && <button type="button" className="text-xs underline text-ink-muted" disabled={lavoro} onClick={() => metti("spento", "Il giro del portale non legge più Harmony: resta solo il caricamento a mano. Lo faccio?")}>Spegni</button>}
      {errore && <span className="text-xs text-danger" role="alert">{errore}</span>}
    </span>
  );
}
