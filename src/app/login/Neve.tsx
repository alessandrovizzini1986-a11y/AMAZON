"use client";

import { useEffect } from "react";
import { CHIAVE_PUPAZZO, dataDiProva, faseNeve, stagioneDi, type StatoPupazzo } from "./neve/fase";

/** Neve di dicembre nella pagina di accesso. Fuori stagione non scarica niente: il motore arriva solo quando serve. */
export function Neve() {
  useEffect(() => {
    const prova = new URLSearchParams(location.search).get("neve");
    if (prova === "ricomincia") try { localStorage.removeItem(CHIAVE_PUPAZZO); } catch { /* niente */ }
    const oggi = dataDiProva(prova, new Date()) ?? new Date();
    let stato: StatoPupazzo | null = null;
    try { stato = JSON.parse(localStorage.getItem(CHIAVE_PUPAZZO) ?? "null"); } catch { stato = null; }
    const fase = faseNeve(oggi, stato);
    if (!fase) return;
    const stagione = stagioneDi(oggi);
    let ferma: (() => void) | null = null, annullato = false;
    void import("./neve/motore").then(({ avviaNeve }) => {
      if (annullato) return;
      ferma = avviaNeve({
        fase, oggi, vivo: !!stato && stato.stagione === stagione && stato.vivo,
        salva: (s) => { try { localStorage.setItem(CHIAVE_PUPAZZO, JSON.stringify({ stagione, vivo: s.vivo, volato: s.volato })); } catch { /* niente */ } },
      });
    });
    return () => { annullato = true; ferma?.(); };
  }, []);
  return null;
}
