"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { erroreSalvando } from "@/lib/erroreClient";
import { segnaContestazione } from "./actions";

const VUOTA = { ds: "", giorno: "", titolo: "", cosa: "", testo: "", importo: "", chiestaDa: "" };

/** Modulo per segnare a mano una contestazione: station, giorno, cosa non torna, testo da mandare, importo se lo si sa. */
export function NuovaContestazione({ station }: { station: string[] }) {
  const router = useRouter();
  const [x, setX] = useState(VUOTA);
  const [attesa, parti] = useTransition();
  const [esito, setEsito] = useState<{ ok?: boolean; errore?: string }>({});
  const campo = (k: keyof typeof VUOTA) => ({ value: x[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => { setX({ ...x, [k]: e.target.value }); setEsito({}); } });
  const salva = () => parti(async () => {
    try {
      const r = await segnaContestazione(x);
      if ("errore" in r) { setEsito({ errore: r.errore }); return; }
      setX(VUOTA); setEsito({ ok: true }); router.refresh();
    } catch (e) { setEsito({ errore: erroreSalvando(e) }); }
  });
  return (
    <form className="grid gap-3 text-sm sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); salva(); }}>
      <label className="flex flex-col gap-1"><span className="font-semibold">Station</span>
        <select className="input" required {...campo("ds")}><option value="">Scegli…</option>{station.map((d) => <option key={d}>{d}</option>)}</select></label>
      <label className="flex flex-col gap-1"><span className="font-semibold">Giorno del servizio</span><input className="input" type="date" required {...campo("giorno")} /></label>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="font-semibold">Che cosa contesti, in una riga</span><input className="input" maxLength={200} required placeholder="Per esempio: 6 rotte fatturate da 5h48 invece di 9h e 7h48" {...campo("titolo")} /></label>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="font-semibold">Che cosa non torna</span><textarea className="input min-h-[84px]" maxLength={4000} required {...campo("cosa")} /></label>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="font-semibold">Testo da mandare ad Amazon</span><textarea className="input min-h-[84px]" maxLength={4000} required {...campo("testo")} /></label>
      <label className="flex flex-col gap-1"><span className="font-semibold">Quanto manca, senza IVA (se lo sai)</span><input className="input" inputMode="decimal" placeholder="420,90" {...campo("importo")} /></label>
      <label className="flex flex-col gap-1"><span className="font-semibold">Chi l&apos;ha segnalata</span><input className="input" maxLength={120} {...campo("chiestaDa")} /></label>
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
        <button type="submit" className="btn-primary" disabled={attesa}>{attesa ? "Salvo…" : "Salva la contestazione"}</button>
        {esito.errore && <span className="text-danger" role="alert">{esito.errore}</span>}
        {esito.ok && <span className="text-ok" role="status">Salvata ✓ È nell&apos;elenco qui sopra.</span>}
      </div>
    </form>
  );
}
