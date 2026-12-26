"use client";

import { useEffect, useState } from "react";
import { EV_APRI_AVVISI, EV_AVVISI_APERTI, EV_NON_LETTI, nonLettiAdesso } from "@/lib/avvisi";
import { NavIcon } from "./icons";

/**
 * La campanella in alto (26/12/2026): quanti avvisi non hai letto, in ogni pagina; toccandola si aprono tutti (`Notifiche.tsx`),
 * anche quelli che in cima a quella pagina non ci stanno. Senza avvisi non si disegna.
 */
export function Campanella() {
  const [n, setN] = useState(0);
  const [aperti, setAperti] = useState(false);
  useEffect(() => {
    const su = (e: Event) => setN((e as CustomEvent<number>).detail);
    const suAperti = (e: Event) => setAperti((e as CustomEvent<boolean>).detail);
    setN(nonLettiAdesso());
    window.addEventListener(EV_AVVISI_APERTI, suAperti);
    window.addEventListener(EV_NON_LETTI, su);
    return () => { window.removeEventListener(EV_NON_LETTI, su); window.removeEventListener(EV_AVVISI_APERTI, suAperti); };
  }, []);
  if (!n) return null;
  const testo = n === 1 ? "Un avviso da leggere" : `${n} avvisi da leggere`;
  return (
    <button type="button" title={testo} aria-label={testo} aria-expanded={aperti} onClick={() => window.dispatchEvent(new CustomEvent(EV_APRI_AVVISI))}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-control text-brand transition-colors hover:bg-surface">
      <NavIcon name="bell" className="h-5 w-5" />
      <span aria-hidden className="absolute -right-0.5 -top-0.5 min-w-[18px] rounded-full bg-brand px-1 text-center text-[11px] font-semibold leading-[18px] text-white">{n > 99 ? "99+" : n}</span>
    </button>
  );
}
