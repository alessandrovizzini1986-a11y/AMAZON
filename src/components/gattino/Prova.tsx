"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { pausaFerieGattino, provaGattino, type ProvaGattino } from "./actions";

const PULSANTI: [ProvaGattino, string][] = [
  ["crea", "Crea (o rifai) il gattino di prova"], ["pasto", "File con novità"], ["vuoto", "Stesso file, niente di nuovo"],
  ["avanza5", "Avanza di 5 giorni (fame)"], ["avanza8", "Avanza di 8 giorni (morte)"], ["vittoria", "Simula censimento completo (adottato)"], ["reset", "Togli il gattino di prova"],
];

/** Pannello di prova del gattino (solo super admin): lavora sul suo gattino di prova, quello di Sara non lo tocca. */
export function ProvaGattinoPannello({ ha }: { ha: boolean }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const [err, setErr] = useState("");
  const vai = (a: ProvaGattino) => parti(async () => {
    try {
      setErr("");
      const pasto = await provaGattino(a);
      if (pasto) window.dispatchEvent(new CustomEvent("gattino:pasto", { detail: pasto }));
      if (a === "reset") { try { Object.keys(localStorage).filter((k) => k.startsWith("gattino-")).forEach((k) => localStorage.removeItem(k)); } catch { /* niente */ } }
      router.refresh();
    } catch (e) { setErr((e as Error).message); }
  });
  return (
    <div className="flex flex-wrap gap-2">
      {PULSANTI.filter(([a]) => ha || a === "crea").map(([a, t]) => (
        <button key={a} type="button" disabled={attesa} onClick={() => vai(a)} className={`btn-secondary text-xs ${a === "reset" ? "border-danger text-danger" : ""}`}>{t}</button>
      ))}
      {err && <span role="alert" className="text-xs text-danger">{err}</span>}
    </div>
  );
}

/** Pausa ferie (solo super admin): ferma il timer di tutti i gattini (ufficio chiuso). I festivi fissi si fermano da soli. */
export function PausaFerie({ accesa }: { accesa: boolean }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  // si vede subito com'è stata messa, anche prima che la pagina si aggiorni
  const [stato, setStato] = useState(accesa);
  useEffect(() => setStato(accesa), [accesa]);
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" className="h-4 w-4" checked={stato} disabled={attesa} onChange={(e) => { const v = e.target.checked; setStato(v); parti(async () => { await pausaFerieGattino(v); router.refresh(); }); }} />
      Pausa timer gattino (festività/ferie){stato ? " · accesa: il timer è fermo" : ""}
    </label>
  );
}
