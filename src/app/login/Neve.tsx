"use client";

import { useEffect, useState } from "react";
import { CHIAVE_PUPAZZO, CHIAVE_SPENTA, dataDiProva, faseNeve, stagioneDi, type Fase, type StatoPupazzo } from "./neve/fase";
import { meteoSede } from "./meteo/rete";

const leggiStato = (): StatoPupazzo | null => { try { return JSON.parse(localStorage.getItem(CHIAVE_PUPAZZO) ?? "null"); } catch { return null; } };

/**
 * Neve di dicembre nella pagina di accesso. Fuori stagione non scarica niente: il motore arriva solo quando serve.
 * Easter egg: doppio tocco sul pupazzo vivo → mini gioco (./neve/consegna), che si scarica solo in quel momento;
 * mentre giochi la neve si ferma. Nessun pulsante in pagina.
 */
export function Neve() {
  // calendario letto dopo il primo disegno (sul server non c'è localStorage: niente differenze di idratazione)
  const [giorno, setGiorno] = useState<{ fase: Fase; oggi: Date } | null>(null);
  const [giocando, setGiocando] = useState(false);

  useEffect(() => {
    const prova = new URLSearchParams(location.search).get("neve");
    // con ?meteo=… o ?festa=… si prova il meteo o un'altra festa: niente neve di Natale
    if (new URLSearchParams(location.search).get("meteo") || new URLSearchParams(location.search).get("festa")) return;
    try {
      if (prova === "ricomincia") localStorage.removeItem(CHIAVE_PUPAZZO);
      // c'era il pulsante "Ferma la neve": chi l'aveva premuto ritrova la neve
      localStorage.removeItem(CHIAVE_SPENTA);
    } catch { /* niente */ }
    const oggi = dataDiProva(prova, new Date()) ?? new Date();
    const fase = faseNeve(oggi, leggiStato());
    if (fase) setGiorno({ fase, oggi });
  }, []);

  useEffect(() => {
    if (!giorno || giocando) return;
    const { fase, oggi } = giorno, stagione = stagioneDi(oggi), stato = leggiStato();
    // mentre nevica il cielo è coperto: velo chiaro sullo sfondo e sole e luna che si vedono appena (Cielo.tsx)
    const main = document.querySelector("main.auth-backdrop");
    if (fase !== "vola") main?.setAttribute("data-meteo", "neve");
    let ferma: (() => void) | null = null, annullato = false;
    void import("./neve/motore").then(({ avviaNeve }) => {
      if (annullato) return;
      ferma = avviaNeve({
        fase, oggi, vivo: !!stato && stato.stagione === stagione && stato.vivo,
        salva: (s) => { try { localStorage.setItem(CHIAVE_PUPAZZO, JSON.stringify({ stagione, vivo: s.vivo, volato: s.volato })); } catch { /* niente */ } },
        gioca: fase === "vola" ? undefined : () => setGiocando(true),
        // neve vera a Bologna (sede, nessuna posizione chiesta durante le feste); prova: ?fuori=neve
        nevicaFuori: new URLSearchParams(location.search).get("fuori") === "neve" ? Promise.resolve(true) : meteoSede().then((x) => x?.tipo === "neve").catch(() => false),
      });
    });
    return () => { annullato = true; ferma?.(); main?.removeAttribute("data-meteo"); };
  }, [giorno, giocando]);

  // il mini gioco: si scarica solo adesso
  useEffect(() => {
    if (!giocando) return;
    let annullato = false, chiudi: (() => void) | null = null;
    void import("./neve/consegna").then(({ apriGioco }) => {
      if (annullato) return;
      chiudi = apriGioco({ ridotto: matchMedia("(prefers-reduced-motion: reduce)").matches, chiudi: () => { chiudi = null; setGiocando(false); } });
    });
    return () => { annullato = true; chiudi?.(); };
  }, [giocando]);

  return null;
}
