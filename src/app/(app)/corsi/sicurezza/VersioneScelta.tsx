"use client";

import { useRouter } from "next/navigation";
import type { Versione } from "@/domain/corsi/percorso";

/** Chi non è legato a una station sceglie se fare il giro con gli esempi di Amazon o di GLS (resta nel browser). */
export function VersioneScelta({ versione }: { versione: Versione }) {
  const router = useRouter();
  const scegli = (v: Versione) => { document.cookie = `giro-versione=${v}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  return (
    <div className="flex items-center gap-1 text-sm" role="group" aria-label="Esempi del giro">
      <span className="text-ink-muted">Esempi di</span>
      {(["amazon", "gls"] as const).map((v) => (
        <button key={v} type="button" onClick={() => scegli(v)} aria-pressed={versione === v} className={`rounded-full px-3 py-1 font-semibold ${versione === v ? "border border-brand bg-brand-light text-brand" : "border border-transparent bg-surface-sunken"}`}>{v === "amazon" ? "Amazon" : "GLS"}</button>
      ))}
    </div>
  );
}
