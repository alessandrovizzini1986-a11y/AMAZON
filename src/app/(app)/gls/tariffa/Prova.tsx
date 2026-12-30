"use client";

import { useState } from "react";
import { LineeSerie } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { contoMese, pareggioCon, type Offerta } from "@/domain/gls/offerta";
import { euro, n } from "./sintesi";

/** «E se cambiasse?»: fase, spedizioni e prezzo da muovere. Lo stesso conto del foglio BREAK EVEN; non salva niente. */
export function Prova({ offerta, inizio }: { offerta: Offerta; inizio: number }) {
  const [fase, setFase] = useState(0), base = offerta.prezzo.spedizione[fase];
  const [sped, setSped] = useState(inizio), [prezzo, setPrezzo] = useState<number | null>(null), [minimo, setMinimo] = useState(true);
  const p = prezzo ?? Math.round(base * 100) / 100, c = contoMese(offerta, fase, sped, prezzo ?? base, minimo), pari = pareggioCon(offerta, fase, prezzo ?? base);
  const punti = Array.from({ length: 13 }, (_, i) => 60000 + i * 5000);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="flex flex-col gap-1 text-sm font-semibold">Fase del piano
          <select className="input h-11 font-normal" value={fase} onChange={(e) => { setFase(Number(e.target.value)); setPrezzo(null); }}>{offerta.fasi.map((f, i) => <option key={f} value={i}>{f}{offerta.periodi[i] ? ` · ${offerta.periodi[i]}` : ""}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Spedizioni al mese: {n(sped)}
          <input type="range" className="h-11 w-full accent-brand" min={40000} max={120000} step={500} value={sped} onChange={(e) => setSped(Number(e.target.value))} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-semibold">Prezzo a spedizione: {euro(p, 2)}
          <input type="range" className="h-11 w-full accent-brand" min={5} max={8.5} step={0.01} value={p} onChange={(e) => setPrezzo(Number(e.target.value))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex min-h-[44px] items-center gap-2"><input type="checkbox" className="h-5 w-5 accent-brand" checked={minimo} onChange={(e) => setMinimo(e.target.checked)} /> Con il minimo garantito ({n(offerta.minimo.spedizioni[fase])})</label>
        <button type="button" className="btn-secondary h-11" onClick={() => { setSped(inizio); setPrezzo(null); setMinimo(true); }}>Rimetti com&apos;era</button>
      </div>
      <p aria-live="polite" className={`rounded-control px-4 py-3 ${c.resta >= 0 ? "bg-ok-soft" : "bg-danger-soft"}`}>
        <b>{c.resta >= 0 ? `Restano ${euro(c.resta)} al mese.` : `Mancano ${euro(-c.resta)} al mese.`}</b> Incasso {euro(c.incasso)}{c.sottoMinimo ? " (GLS paga il minimo)" : ""}, costi {euro(c.costi)}. {pari === null ? "Con questo prezzo non si va mai in pari." : `Senza minimo si va in pari a ${n(pari)} spedizioni.`}
      </p>
      <LineeSerie descrizione="Incasso e costi al mese, al crescere delle spedizioni" formato="euro" periodi={punti.map((x, i) => ({ chiave: String(x), etichetta: `${x / 1000} mila`, stretta: i % 3 === 0 ? `${x / 1000} mila` : "", nome: `${n(x)} spedizioni` }))} serie={[{ nome: "Incasso", colore: COLORI.blu, valori: punti.map((x) => contoMese(offerta, fase, x, prezzo ?? base, minimo).incasso) }, { nome: "Costi", colore: COLORI.arancio, valori: punti.map((x) => contoMese(offerta, fase, x, prezzo ?? base, minimo).costi) }]} />
    </div>
  );
}
