import Link from "next/link";
import { BadgeDato } from "@/components/BadgeDato";
import type { InfoDato } from "@/domain/statoDato";
import type { Salute } from "@/domain/panoramica";

/**
 * Pezzi delle panoramiche (titolare 16/12/2026): numeri grandi che si aprono sul dettaglio, riquadri con una domanda per
 * titolo, e le «porte» verso le pagine che ci sono già. Prima l'impatto, poi l'approfondimento.
 */

const n1 = (x: number) => Math.abs(x).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Di quanto è cambiato un numero rispetto a un periodo confrontabile: freccia, percentuale e rispetto a cosa. */
export function Variazione({ pct, rispetto, buonoSe = "sale" }: { pct: number | null; rispetto: string; buonoSe?: "sale" | "scende" | "neutro" }) {
  if (pct === null) return null;
  const su = pct > 0, fermo = Math.abs(pct) < 0.05;
  const tono = fermo || buonoSe === "neutro" ? "text-ink-muted" : (su ? buonoSe === "sale" : buonoSe === "scende") ? "text-ok" : "text-danger";
  return <span className={`inline-flex items-baseline gap-1 text-[13px] font-semibold ${tono}`}><span aria-hidden>{fermo ? "＝" : su ? "▲" : "▼"}</span>{fermo ? "uguale" : `${su ? "+" : "−"}${n1(pct)}%`}<span className="font-normal text-ink-muted">{rispetto}</span></span>;
}

/**
 * Un numero grande: cosa è, quanto vale, in che periodo e stato (badge), di quanto è cambiato, e dove porta. Tutto il
 * riquadro è un collegamento al dettaglio. `valore` null = il dato non c'è: si scrive «—», mai zero.
 */
export function NumeroGrande({ etichetta, valore, unita, info, variazione, sotto, href, vai, guida, grafico, grande = false }: {
  etichetta: string; valore: string | null; unita?: string; info?: InfoDato; variazione?: React.ReactNode; sotto?: React.ReactNode;
  href: string; vai: string; guida?: React.ReactNode; grafico?: React.ReactNode; grande?: boolean;
}) {
  const riquadro = { href, className: "card group relative flex min-h-[148px] flex-col p-5 transition-all hover:-translate-y-0.5 hover:border-brand hover:shadow-lift" };
  const dentro = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13px] font-semibold leading-snug text-ink-muted">{etichetta}{guida && <span className="ml-1 align-middle">{guida}</span>}</div>
        {grafico}
      </div>
      <div className={`mt-1.5 font-bold tabular-nums tracking-[-0.02em] text-ink ${grande ? "text-[40px] leading-[1.05] md:text-[52px]" : "text-[30px] leading-[1.1] md:text-[36px]"}`}>
        {valore ?? <span className="text-ink-faint">—</span>}{valore !== null && unita && <span className="ml-1 text-[0.5em] font-semibold tracking-normal text-ink-muted">{unita}</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">{variazione}{info && <BadgeDato info={info} />}</div>
      {sotto && <div className="mt-1.5 text-[13px] leading-snug text-ink-muted">{sotto}</div>}
      <div className="mt-auto pt-3 text-xs font-semibold text-brand opacity-80 transition-opacity group-hover:opacity-100">{vai} <span aria-hidden>→</span></div>
    </>
  );
  // un punto della stessa pagina è un collegamento normale: solo così la sezione chiusa in cui sta si apre da sola (come in NumeroDettaglio)
  return href.startsWith("#") ? <a {...riquadro}>{dentro}</a> : <Link {...riquadro}>{dentro}</Link>;
}

/** Riquadro con una domanda per titolo: sotto, il grafico che risponde; in fondo, dove approfondire. */
export function Riquadro({ id, domanda, risposta, guida, children, approfondisci, className = "" }: {
  id?: string; domanda: string; risposta?: React.ReactNode; guida?: React.ReactNode; children: React.ReactNode;
  approfondisci?: { href: string; testo: string }[]; className?: string;
}) {
  return (
    <section id={id} className={`card flex flex-col p-5 md:p-6 ${className}`}>
      <h2 className="text-[17px] font-semibold leading-snug tracking-[-0.01em] text-ink">{domanda}{guida && <span className="ml-1.5 align-middle">{guida}</span>}</h2>
      {risposta && <p className="mt-1 text-sm leading-relaxed text-ink-muted">{risposta}</p>}
      <div className="mt-4 flex-1">{children}</div>
      {approfondisci && approfondisci.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-[13px] font-semibold">
          {approfondisci.map((a) => <Link key={a.href} href={a.href} className="text-brand hover:underline">{a.testo} <span aria-hidden>→</span></Link>)}
        </div>
      )}
    </section>
  );
}

const PALLINO: Record<Salute, { classe: string; testo: string }> = {
  ok: { classe: "bg-ok", testo: "in ordine" }, guarda: { classe: "bg-warn", testo: "da guardare" }, rosso: { classe: "bg-danger", testo: "da sistemare" }, nd: { classe: "bg-ink-faint", testo: "dato mancante" },
};
/** Lo stato di un'area: pallino e parola (mai solo il colore). */
export function StatoArea({ salute, testo }: { salute: Salute; testo?: string }) {
  return <span className="inline-flex items-start gap-1.5 text-xs font-semibold leading-snug text-ink-muted"><span aria-hidden className={`mt-[3px] inline-block h-2.5 w-2.5 shrink-0 rounded-full ${PALLINO[salute].classe}`} />{testo ?? PALLINO[salute].testo}</span>;
}

export type Porta = { href: string; titolo: string; descr: string };
/**
 * Le porte verso le pagine che ci sono già, raggruppate per domanda: è l'approfondimento. Qui non si inventa niente:
 * ogni porta è una pagina del menu, con il suo indirizzo di sempre.
 */
export function Porte({ titolo = "Approfondisci", gruppi }: { titolo?: string; gruppi: { domanda: string; porte: Porta[] }[] }) {
  return (
    <section aria-label={titolo} className="mt-2">
      <h2 className="mb-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{titolo}</h2>
      <p className="mb-4 text-sm text-ink-muted">Le pagine di sempre, in ordine di domanda. Qui sopra c&apos;è la sintesi; lì dentro ci sono tutte le righe.</p>
      <div className="grid gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-3">
        {gruppi.filter((g) => g.porte.length).map((g) => (
          <div key={g.domanda}>
            <h3 className="mb-2 text-sm font-semibold text-ink">{g.domanda}</h3>
            <ul className="flex flex-col">
              {g.porte.map((p) => (
                <li key={p.href} className="border-t border-line first:border-t-0">
                  <Link href={p.href} className="group flex items-baseline justify-between gap-3 py-2">
                    <span className="min-w-0"><span className="block text-sm font-semibold text-brand group-hover:underline">{p.titolo}</span><span className="block text-[13px] leading-snug text-ink-muted">{p.descr}</span></span>
                    <span aria-hidden className="shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand">→</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Le letture che in questo momento non sono riuscite: una riga in testa alla pagina, mai uno zero al loro posto. */
export function NonLetti({ nomi, className = "" }: { nomi?: string[]; className?: string }) {
  if (!nomi?.length) return null;
  return <p role="status" className={`max-w-3xl rounded-control bg-warn-soft px-3 py-2 text-sm text-warn ${className}`}>In questo momento non si riesce a leggere: {nomi.join(", ")}. I numeri che ne dipendono sono vuoti: mancano, non sono a zero. Ricarica la pagina tra poco.</p>;
}

/**
 * Testa di una panoramica: la domanda dell'area in grande e la risposta in una frase. Sul telefono è più bassa (giro del
 * 18/12/2026: nella prima schermata non c'era nessun numero): titolo e frase più piccoli, e «Conti fatti alle…» diventa
 * una scritta corta sulla riga dell'area, che al tocco si apre con la frase intera.
 */
export function Testa({ area, domanda, frase, alle, falliti }: { area: string; domanda: string; frase?: string; alle?: string; /** pezzi che in questo momento non si riescono a leggere */ falliti?: string[] }) {
  return (
    <header className="sm:mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <div className="text-[13px] font-semibold uppercase tracking-[0.08em] text-ink-muted">{area}</div>
        {alle && (
          <details className="text-[11px] leading-[18px] text-ink-faint open:basis-full sm:hidden">
            {/* il bersaglio resta di 44 px (regola del telefono), ma con i margini negativi la riga non si alza */}
            <summary className="-my-[13px] flex min-h-[44px] cursor-pointer list-none items-center whitespace-nowrap [&::-webkit-details-marker]:hidden">Conti delle {alle}<span aria-hidden className="ml-1">▾</span></summary>
            <p className="mt-0.5">Conti fatti alle {alle}: si rifanno quando cambiano i dati. Importi IVA esclusa.</p>
          </details>
        )}
      </div>
      <h1 className="mt-1 text-[24px] font-bold leading-[1.1] tracking-[-0.02em] sm:mt-1.5 sm:text-[28px] md:text-[40px]">{domanda}</h1>
      {frase && <p className="mt-1.5 max-w-3xl text-sm leading-snug text-ink sm:mt-2.5 sm:text-[15px] sm:leading-relaxed md:text-[17px]">{frase}</p>}
      {alle && <p className="mt-1.5 hidden text-xs text-ink-faint sm:block">Conti fatti alle {alle}: si rifanno quando cambiano i dati. Importi IVA esclusa.</p>}
      <NonLetti nomi={falliti} className="mt-2" />
    </header>
  );
}
