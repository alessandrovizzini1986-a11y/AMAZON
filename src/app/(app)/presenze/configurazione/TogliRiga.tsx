"use client";

import { useRouter } from "next/navigation";
import { conAnnulla, nascondi } from "@/lib/avvisi";

/** «Togli» di una riga dell'elenco: la riga sparisce subito, ma si toglie davvero solo dopo qualche secondo, con «Annulla» a portata. */
export function TogliRiga({ action }: { action: () => Promise<unknown> }) {
  const router = useRouter();
  return (
    <button type="button" className="btn-secondary px-2 py-1 text-xs text-danger" onClick={(e) => {
      const rimetti = nascondi(e.currentTarget, "tr");
      conAnnulla({ testo: "Tolto dall'elenco", esegui: action, ripristina: rimetti, dopo: () => router.refresh() });
    }}>Togli</button>
  );
}
