"use client";

import { useEffect } from "react";
import { ECLISSI, FASI_PROVA, oraDiProva, periodo } from "./cielo/cielo";
import { SEDE } from "./meteo/meteo";

/** Quanto le nuvole coprono il cielo, dal meteo della pagina (attributo data-meteo, messo da Meteo.tsx). */
const COPERTURA: Record<string, number> = { nuvole: 0.6, nebbia: 0.85, pioggia: 1, neve: 0.9 };

/**
 * Il cielo vero della pagina di accesso, tutto l'anno (anche con la neve delle feste): periodo del giorno sullo sfondo
 * (attributo data-cielo: alba, giorno, tramonto, notte), sole, luna nella sua fase, stelle ed eclissi. Calcolato sul
 * posto per la sede (Bologna): nessuna rete, nessuna posizione chiesta. Prove: ?cielo=alba, ?ora=06:50, ?luna=piena,
 * ?eclissi=sole|luna (vedi cielo/cielo.ts).
 */
export function Cielo() {
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    const scarto = (() => { const p = oraDiProva(q, new Date(), SEDE.lat, SEDE.lon); return p ? p.valueOf() - Date.now() : 0; })();
    const ora = () => new Date(Date.now() + scarto);
    const fase = q.get("luna") ? FASI_PROVA[q.get("luna")!] : undefined;
    const tipoEcl = q.get("eclissi");
    const eclissi = tipoEcl === "sole" || tipoEcl === "luna" ? { ...ECLISSI.find((x) => x.tipo === tipoEcl)!, ora: tipoEcl === "sole" ? 0.8 : 1 } : undefined;
    const main = document.querySelector("main.auth-backdrop") as HTMLElement | null;
    const aggiorna = () => {
      const p = periodo(ora(), SEDE.lat, SEDE.lon);
      main?.setAttribute("data-cielo", p);
    };
    aggiorna();
    const giro = setInterval(aggiorna, 60_000);
    let ferma: (() => void) | null = null, annullato = false;
    void import("./cielo/motore").then(({ avviaCielo }) => {
      if (annullato) return;
      ferma = avviaCielo({ ora, lat: SEDE.lat, lon: SEDE.lon, fase, eclissi, copertura: () => COPERTURA[main?.dataset.meteo ?? ""] ?? 0 });
    });
    return () => { annullato = true; clearInterval(giro); ferma?.(); main?.removeAttribute("data-cielo"); };
  }, []);
  return null;
}
