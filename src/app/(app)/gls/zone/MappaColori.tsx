"use client";

import Link from "next/link";
import { useState } from "react";
import { Legenda, Mappa, type FormaMappa } from "./MappaBase";

/** Una mappa che si guarda: ogni zona ha il colore di quello che si vuole sapere, e un tocco lo dice in parole. */
export function MappaColori({ forme, legenda, invito, attorno }: { forme: readonly (FormaMappa & { riga: string; href: string })[]; legenda: readonly { nome: string; tinta: string; quanti?: number }[]; invito: string; /** si apre attorno a queste zone */ attorno?: readonly string[] }) {
  const [scelta, setScelta] = useState<string | null>(null), [vista, setVista] = useState<"mezzo" | "tutte">("mezzo"), z = forme.find((x) => x.codice === scelta);
  return (
    <div className="flex flex-col gap-3">
      <Legenda voci={legenda} />
      <Mappa forme={forme} scelta={scelta} vista={vista} attorno={attorno} onScegli={setScelta} />
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p aria-live="polite" className="text-[15px]">{z ? <><b>{z.titolo}</b>: {z.riga}. <Link href={z.href} className="font-semibold text-brand underline">Apri la zona</Link></> : invito}</p>
        <button type="button" className="min-h-[40px] text-[14px] font-semibold text-brand underline" onClick={() => setVista(vista === "mezzo" ? "tutte" : "mezzo")}>{vista === "mezzo" ? "Vedi tutte le zone" : attorno ? "Torna alle sue zone" : "Vedi Bologna"}</button>
      </div>
    </div>
  );
}
