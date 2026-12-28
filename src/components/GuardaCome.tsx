"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FINE_GUARDA, PAGINA_GUARDA, SOLO_GUARDARE, siFerma } from "@/domain/guardaCome";

/** I pulsanti «Guarda come» del titolare. Un modulo normale, non una server action: la pagina si riapre da capo con gli occhi dell'altra persona. */
export function PulsantiGuardaCome({ persone, piccolo }: { persone: { id: string; nome: string }[]; piccolo?: boolean }) {
  return persone.map((p) => (
    <form key={p.id} method="post" action={PAGINA_GUARDA}>
      <input type="hidden" name="come" value={p.id} />
      <button className={piccolo ? "btn-secondary px-2 py-1 text-xs" : "btn-secondary min-h-[44px]"} title="Vedi il sito come lo vede questa persona. Non si salva niente.">👁 Guarda come {p.nome}</button>
    </form>
  ));
}

/**
 * La riga sempre in vista mentre il titolare guarda come un'altra persona. Il blocco dei salvataggi è sul server (middleware); qui la
 * richiesta non parte nemmeno, e la riga dice subito perché il pulsante non ha fatto niente.
 */
export function BarraGuardaCome({ nome, ruolo }: { nome: string; ruolo: string }) {
  const pagina = usePathname(), [fermato, setFermato] = useState(false);
  useEffect(() => {
    const vera = window.fetch;
    let tocco = 0, spegni: ReturnType<typeof setTimeout> | undefined;
    // solo dopo un tocco: le letture che una pagina fa da sola all'apertura si fermano in silenzio
    const segna = (e: Event) => { tocco = (e.target as Element | null)?.closest?.("a[href]") ? 0 : Date.now(); };
    window.fetch = (input, init) => {
      const metodo = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.origin !== location.origin || !siFerma(metodo, url.pathname)) return vera(input, init);
      if (Date.now() - tocco < 8000) { setFermato(true); clearTimeout(spegni); spegni = setTimeout(() => setFermato(false), 6000); }
      return Promise.resolve(new Response(SOLO_GUARDARE, { status: 403, headers: { "Content-Type": "text/plain" } }));
    };
    document.addEventListener("click", segna, true); document.addEventListener("change", segna, true); document.addEventListener("drop", segna, true);
    return () => { window.fetch = vera; clearTimeout(spegni); document.removeEventListener("click", segna, true); document.removeEventListener("change", segna, true); document.removeEventListener("drop", segna, true); };
  }, []);
  return (
    <div role="status" className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 sm:gap-x-3 px-3 py-1.5 text-center text-[13px] font-semibold sm:py-2 sm:text-[14px] ${fermato ? "bg-danger text-white" : "bg-warn-soft text-ink"}`}>
      <span>{fermato ? SOLO_GUARDARE : <>👁 <span className="hidden sm:inline">Vedi il sito </span><span className="sm:hidden">Vedi </span>come {nome}<span className="hidden font-normal sm:inline"> ({ruolo}). Non si salva niente.</span></>}</span>
      {/* un collegamento normale: riapre il sito da capo, così non resta niente dell'altra vista */}
      <a href={`${FINE_GUARDA}?da=${encodeURIComponent(pagina)}`} className="inline-flex min-h-[36px] items-center rounded-control border border-ink bg-white px-2 text-ink sm:px-3">Torna al mio accesso</a>
    </div>
  );
}
