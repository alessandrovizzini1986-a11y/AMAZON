"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { quandoLibero } from "./quandoLibero";

/**
 * Segna i riquadri scorrevoli (.overflow-x-auto) che hanno ancora contenuto di lato (data-scorre="destra", "sinistra" o "tutti"):
 * il CSS sfuma quel bordo, così si capisce che tabella o schede continuano.
 * Prima misura tutti i riquadri e poi scrive i segni (una sola ricalcolata del layout), al massimo una volta per fotogramma;
 * il primo giro parte quando la pagina è pronta, così non allunga l'apertura sui telefoni lenti.
 */
export function MarcaScroll() {
  const pathname = usePathname();
  useEffect(() => {
    const resto = (e: HTMLElement) => { const x = e.scrollLeft, d = e.scrollWidth - e.clientWidth - x > 4, s = x > 4; return d && s ? "tutti" : d ? "destra" : s ? "sinistra" : ""; };
    const segna = (e: HTMLElement, r: string) => { if ((e.dataset.scorre ?? "") === r) return; if (r) e.dataset.scorre = r; else delete e.dataset.scorre; };
    const aggiorna = (e: HTMLElement) => segna(e, resto(e));
    const tutti = () => {
      const els = [...document.querySelectorAll<HTMLElement>(".overflow-x-auto")];
      const misure = els.map(resto); // prima tutte le letture…
      els.forEach((e, i) => segna(e, misure[i])); // …poi tutte le scritture
    };
    let raf = 0, pronto = false;
    // prima del primo giro non serve niente: il primo giro vede già tutto
    const chiedi = () => { if (pronto && !raf) raf = requestAnimationFrame(() => { raf = 0; tutti(); }); };
    const onScroll = (ev: Event) => { const t = ev.target; if (t instanceof HTMLElement && t.classList.contains("overflow-x-auto")) aggiorna(t); };
    const annulla = quandoLibero(() => { pronto = true; tutti(); }, 600);
    const ro = new ResizeObserver(chiedi);
    ro.observe(document.body);
    const mo = new MutationObserver(chiedi);
    mo.observe(document.body, { childList: true, subtree: true });
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", chiedi);
    return () => { annulla(); if (raf) cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect(); document.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", chiedi); };
  }, [pathname]);
  return null;
}
