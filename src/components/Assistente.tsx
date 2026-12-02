"use client";

import dynamic from "next/dynamic";
import { useState } from "react";

// il pannello si scarica solo al primo clic: chi non lo usa non paga niente in peso della pagina
const Pannello = dynamic(() => import("./AssistentePannello").then((m) => m.AssistentePannello), { ssr: false });

/** Pulsante "Chiedi" nella barra in alto: apre l'assistente del sito (intelligenza artificiale, sola lettura). */
export function Assistente() {
  const [aperto, setAperto] = useState(false);
  const [usato, setUsato] = useState(false);
  return (
    <>
      <button type="button" onClick={() => { setUsato(true); setAperto(true); }} aria-haspopup="dialog" aria-expanded={aperto}
        className="flex h-9 items-center gap-1.5 rounded-full border border-[#d5dbe3] px-3 text-xs font-semibold text-ink transition-colors hover:border-brand hover:text-brand md:h-10 md:text-sm" title="Chiedi all'assistente del sito">
        <span aria-hidden>✦</span><span>Chiedi</span>
      </button>
      {usato && <Pannello aperto={aperto} chiudi={() => setAperto(false)} />}
    </>
  );
}
