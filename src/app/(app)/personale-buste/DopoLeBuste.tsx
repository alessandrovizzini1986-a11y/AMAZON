import { Suspense } from "react";
import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { registroCompletezza } from "@/lib/completezza";
import { semaforiTenuti } from "@/lib/semafori";
import { PERSONE_PER_MESE } from "@/domain/personale/recapBuste";
import { dopoLeBuste, type DopoBuste } from "./sintesi";

/** Le pagine che partono dalle buste e non sono un passo da fare: prima erano la riga «Cerchi altro?» in fondo. */
const ALTRE: [string, string][] = [
  ["/personale-buste/archivio?vista=persone", "Archivio buste"], ["/personale-buste/archivio?vista=recap", PERSONE_PER_MESE],
  ["/personale-buste/tredicesime", "Tredicesime"], ["/personale-buste/anagrafica", "Anagrafica HR completa"],
];

function Passi({ x }: { x: DopoBuste }) {
  return (
    <>
      <p className="text-sm text-ink-muted">Dall&apos;alto in basso. La spunta c&apos;è solo dove il sito sa che è a posto.<Guida cosa="I controlli da fare quando arrivano le buste nuove, in ordine, e a che punto sono." da="il registro di completezza (buste arrivate) e i controlli del sito, gli stessi della pagina Controlli" come="Nessun conto nuovo: SIC e STD possono essere a mesi diversi, quindi si dicono separati. I casi già segnati come gestiti non contano." perche="Perché l'ordine non resti nella testa di chi lo fa." /></p>
      <ol className="mt-2 flex flex-col gap-3 text-sm">
        {x.passi.map((p, i) => (
          <li key={p.titolo} className="flex gap-3">
            <span aria-hidden className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${p.fatto ? "bg-ok-soft text-ok" : p.fatto === false ? "bg-warn-soft text-warn" : "bg-surface text-ink-muted"}`}>{p.fatto ? "✓" : i + 1}</span>
            <div className="min-w-0">
              <b>{p.titolo}</b>{p.fatto && <span className="sr-only"> (a posto)</span>}
              <p className="text-ink-muted">{p.testo}</p>
              {p.link.length > 0 && <p className="flex flex-wrap gap-x-4 gap-y-1">{p.link.map((l) => <Link key={l.href} href={l.href} className="text-brand underline">{l.testo}</Link>)}</p>}
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-sm"><span className="text-ink-muted">Altre pagine sulle buste:</span>{ALTRE.map(([href, testo]) => <Link key={href} href={href} className="text-brand underline">{testo}</Link>)}</p>
    </>
  );
}

type Dati = Promise<DopoBuste>;
const Riassunto = async ({ dati }: { dati: Dati }) => <>{(await dati).riassunto}</>;
const PassiLetti = async ({ dati }: { dati: Dati }) => <Passi x={await dati} />;

/**
 * Una riga chiusa sotto il titolo di Buste paga: i passi dopo le buste, con quello che il sito sa già. Mentre registro e controlli
 * si leggono (di solito sono già in memoria) la pagina non aspetta: la riga c'è già, con i suoi collegamenti. La sezione è una
 * sola e cambia solo quello che c'è dentro: chi l'ha già aperta non se la vede richiudere.
 */
export function DopoLeBuste({ gls }: { gls: boolean }) {
  const attesa = dopoLeBuste({ gls, registro: undefined, semafori: undefined });
  const dati: Dati = Promise.all([registroCompletezza().catch(() => null), semaforiTenuti().catch(() => null)])
    .then(([registro, semafori]) => dopoLeBuste({ gls, registro: registro && !registro.nonLetti.some((d) => d === "buste-sic" || d === "buste-std") ? registro.righe : null, semafori: semafori?.s ?? null }));
  return (
    <div className="-mt-3 print:hidden">
      <Esplodi titolo="Dopo le buste: cosa guardare, in fila" riassunto={<Suspense fallback={attesa.riassunto}><Riassunto dati={dati} /></Suspense>}>
        <Suspense fallback={<Passi x={attesa} />}><PassiLetti dati={dati} /></Suspense>
      </Esplodi>
    </div>
  );
}
