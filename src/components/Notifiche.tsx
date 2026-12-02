"use client";

import { useEffect, useState, useTransition } from "react";
import { EV_NON_LETTI } from "@/lib/avvisi";
import Link from "next/link";
import { segnaLetta } from "@/app/(app)/notifiche/actions";

export type Notifica = { id: string; titolo: string; testo: string; href: string | null; etichetta: string | null };

/** Avvisi personali non ancora letti: una fascia in cima alla pagina, finché non si preme "Ho letto". */
export function Notifiche({ notifiche }: { notifiche: Notifica[] }) {
  const [chiuse, setChiuse] = useState<string[]>([]);
  const [, avvia] = useTransition();
  const aperte = notifiche.filter((n) => !chiuse.includes(n.id));
  useEffect(() => { window.dispatchEvent(new CustomEvent(EV_NON_LETTI, { detail: aperte.length })); }, [aperte.length]);
  if (!aperte.length) return null;
  const chiudi = (id: string) => { setChiuse((x) => [...x, id]); avvia(() => { void segnaLetta(id); }); };
  return (
    <div className="mb-6 flex flex-col gap-3 print:hidden" role="region" aria-label="Avvisi per te">
      {aperte.map((n) => (
        <div key={n.id} className="rounded-control border border-brand bg-brand-light px-4 py-3">
          <p className="font-semibold text-brand">{n.titolo}</p>
          <p className="mt-1 whitespace-pre-line text-sm">{n.testo}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {n.href && <Link href={n.href} className="btn-primary text-sm" onClick={() => chiudi(n.id)}>{n.etichetta || "Apri"}</Link>}
            <button type="button" className="btn-secondary text-sm" onClick={() => chiudi(n.id)}>Ho letto</button>
          </div>
        </div>
      ))}
    </div>
  );
}
