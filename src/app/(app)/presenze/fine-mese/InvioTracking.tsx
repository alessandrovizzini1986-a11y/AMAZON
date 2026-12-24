"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Guida } from "@/components/Guida";
import { fmtDateTime } from "@/lib/format";
import { etichettaMese } from "@/lib/mesi";
import { DESTINATARI, INVIO, type Destinatario, type Invii } from "@/domain/percorsi/lavori";
import { segnaInvioTracking } from "../actions";
import { fraseInvio } from "./sintesi";

/**
 * L'ultimo passo delle presenze (titolare 24/12/2026): due spunte facoltative, i dipendenti a payroll e i somministrati ad
 * Adecco. Il sito non manda niente e non cambia nessun controllo: resta scritto solo chi l'ha segnato e quando.
 */
export function InvioTracking({ mese, finito, letti, canRun }: { mese: string; finito: boolean; /** null = il sito non è riuscito a leggerlo */ letti: Invii | null; canRun: boolean }) {
  const router = useRouter();
  /** dopo un clic vale quello che ha risposto il sito, senza aspettare che la pagina si rilegga */
  const [mio, setMio] = useState<Invii | null>(null);
  const [lavoro, setLavoro] = useState<Destinatario | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const stato = mio ?? letti;

  const segna = async (destinatario: Destinatario, segnato: boolean) => {
    setLavoro(destinatario); setErrore(null);
    try { setMio(await segnaInvioTracking({ mese, destinatario, segnato })); router.refresh(); }
    catch { setErrore("Non sono riuscito a salvarlo: riprova."); }
    setLavoro(null);
  };

  return (
    <section id="invio" className="card flex scroll-mt-28 flex-col gap-3 p-4 text-sm md:p-5">
      <div>
        <h2 className="text-[19px] font-semibold">I tracking di {etichettaMese(mese).toLowerCase()} sono già partiti?<Guida
          cosa="Due spunte: i tracking completi dei dipendenti mandati a payroll e quelli dei somministrati mandati ad Adecco, con chi l'ha segnato e quando."
          da="Quello che segna l'ufficio qui. Le righe sono le persone con le ore del mese salvate sul sito in quel momento."
          perche="Per non chiedersi se sono già stati mandati. Il sito non manda niente e non lo può sapere da solo." /></h2>
        <p className="text-ink-muted">Facoltativo: il sito non manda niente e nessun controllo cambia. Serve solo a ricordare che li hai mandati.</p>
      </div>
      {!stato ? <p role="status" className="text-warn">Non riesco a leggere se sono già partiti: ricarica la pagina.</p>
        : !finito && DESTINATARI.every((d) => !stato[d]) ? <p>{etichettaMese(mese)} non è ancora finito: si segna quando mandi i tracking completi.</p>
        : (
          <ul className="flex flex-col gap-2">
            {DESTINATARI.map((d) => { const v = stato[d]; return (
              <li key={d} className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border px-3 py-2 ${v ? "border-ok/30 bg-ok-soft" : "border-line"}`}>
                <span className="min-w-0 flex-1 basis-56"><b className={v ? "text-ok" : ""}>{v ? "✓ " : ""}{INVIO[d].titolo}</b><span className="block text-ink-muted">{v ? fraseInvio(v, fmtDateTime(v.il)) : "Non ancora segnato."}</span></span>
                {canRun && <button type="button" className="btn-secondary h-10" disabled={lavoro !== null} onClick={() => segna(d, !v)}>{lavoro === d ? "Salvo…" : v ? "Annulla" : "Segna come mandati"}</button>}
              </li>
            ); })}
          </ul>
        )}
      {errore && <p role="alert" className="text-danger">{errore}</p>}
    </section>
  );
}
