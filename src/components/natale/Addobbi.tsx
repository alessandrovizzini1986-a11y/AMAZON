"use client";

import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import { CHIAVE_BEFANA, CHIAVE_PROVA, dataDiProvaNatale, periodoNatale, type Periodo } from "./periodo";

/** Addobbi di Natale del sito: fuori stagione non scaricano niente, il resto arriva solo quando serve. */
export function Addobbi() {
  const [vista, setVista] = useState<{ C: ComponentType<{ periodo: Periodo; anno: number }>; periodo: Periodo; anno: number } | null>(null);
  useEffect(() => {
    let prova: string | null = new URLSearchParams(location.search).get("natale");
    try {
      if (prova === "via") { sessionStorage.removeItem(CHIAVE_PROVA); prova = null; }
      else if (prova) sessionStorage.setItem(CHIAVE_PROVA, prova);
      else prova = sessionStorage.getItem(CHIAVE_PROVA);
    } catch { /* niente memoria */ }
    const oggi = dataDiProvaNatale(prova) ?? new Date();
    let passata: number | null = null;
    try { passata = Number(localStorage.getItem(CHIAVE_BEFANA)) || null; } catch { /* niente */ }
    if (prova === "befana") passata = null;
    const periodo = periodoNatale(oggi, passata);
    if (!periodo) return;
    let vivo = true;
    void import("./Decorazioni").then((m) => { if (vivo) setVista({ C: m.Decorazioni, periodo, anno: oggi.getFullYear() }); });
    return () => { vivo = false; };
  }, []);
  return vista ? <vista.C periodo={vista.periodo} anno={vista.anno} /> : null;
}
