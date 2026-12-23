"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { avvisa } from "@/lib/avvisi";
import { spunta, togliSpunta } from "../../actions";
import { chiediNomeFile } from "../../chiediNomeFile";

/** Nella scheda del documento: la stessa spunta del registro, così chi arriva dalle urgenze non deve tornare indietro. */
export function SpuntaRiga({ id, nomeStandard, puoMettere, puoTogliere }: { id: string; nomeStandard: string; puoMettere: boolean; puoTogliere: boolean }) {
  const router = useRouter();
  const [attesa, parti] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  const fai = (f: () => Promise<unknown>, fatto: string) => parti(async () => { setErrore(null); try { await f(); avvisa(fatto); router.refresh(); } catch (e) { setErrore(e instanceof Error ? e.message : "Operazione non riuscita"); } });
  if (!puoMettere && !puoTogliere) return null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {puoMettere && <button type="button" className="btn-primary min-h-[44px]" disabled={attesa} onClick={() => { const n = chiediNomeFile(nomeStandard); if (n !== null) fai(() => spunta(id, n), "Segnato: caricato sul portale"); }}>L&apos;ho caricato sul portale</button>}
        {puoTogliere && <button type="button" className="btn-secondary min-h-[44px]" disabled={attesa} onClick={() => fai(() => togliSpunta(id), "Spunta tolta")}>Togli la spunta</button>}
      </div>
      {errore && <p role="alert" className="rounded-control bg-red-50 px-3 py-2 text-red-800">{errore}</p>}
    </div>
  );
}
