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

function Riga({ x }: { x: DopoBuste }) {
  return (
    <div className="-mt-3 print:hidden">
      <Esplodi titolo="Dopo le buste: cosa guardare, in fila" riassunto={x.riassunto}>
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
      </Esplodi>
    </div>
  );
}

/** Mentre registro e controlli si leggono (di solito sono già in memoria) la pagina non aspetta: la riga c'è già, con i suoi collegamenti. */
export const DopoLeBusteAttesa = ({ gls }: { gls: boolean }) => <Riga x={dopoLeBuste({ gls, registro: undefined, semafori: undefined })} />;

/** Una riga chiusa sotto il titolo di Buste paga: i passi dopo le buste, con quello che il sito sa già. */
export async function DopoLeBuste({ gls }: { gls: boolean }) {
  const [registro, semafori] = await Promise.all([registroCompletezza().catch(() => null), semaforiTenuti().catch(() => null)]);
  return <Riga x={dopoLeBuste({ gls, registro: registro?.righe ?? null, semafori: semafori?.s ?? null })} />;
}
