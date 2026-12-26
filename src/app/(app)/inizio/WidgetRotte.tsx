"use client";

import Link from "next/link";
import { useState } from "react";
import type { RigaWidget, VistaWidget } from "@/domain/inizioWidget";

// Il widget delle rotte di «In breve» (titolare 21/12/2026): come quello del telefono, con la grafica del sito.
// Oggi (dal giro del portale, provvisorio) o la settimana (giorni chiusi); station in riga; semaforo sulle sole Next.
// Nessun conto qui: i numeri arrivano già pronti da `visteWidget` (gli stessi del connettore).

const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : Math.round(n).toLocaleString("it-IT", { useGrouping: "always" }));
const segno = (n: number | null) => (n === null ? "—" : n === 0 ? "0" : `${n > 0 ? "+" : "−"}${num(Math.abs(n))}`);
const pct = (p: number | null) => (p === null ? "—" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })}%`);
const giorno = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "long", timeZone: "UTC" });
const ora = (iso: string) => new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

const STATO = { verde: { segno: "✓", parola: "Nella norma", classe: "bg-ok-soft text-ok" }, giallo: { segno: "!", parola: "Attenzione", classe: "bg-warn-soft text-warn" }, rosso: { segno: "✕", parola: "Molto sotto", classe: "bg-danger-soft text-danger" } } as const;

/** Il semaforo: un segno in un tondo, con la parola per chi legge con la voce. Senza colore non c'è niente. */
function Semaforo({ colore, conParola = false }: { colore: RigaWidget["colore"]; conParola?: boolean }) {
  if (!colore) return null;
  const s = STATO[colore];
  return conParola
    ? <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.classe}`}><span aria-hidden>{s.segno}</span>{s.parola}</span>
    : <span title={s.parola} className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold leading-none ${s.classe}`}><span aria-hidden>{s.segno}</span><span className="sr-only">{s.parola}</span></span>;
}

/** La barra dello scostamento: a sinistra del centro se mancano rotte, a destra se sono di più. Piena a ±15%. */
function Barra({ p }: { p: number | null }) {
  const largo = p === null ? 0 : Math.min(Math.abs(p), 15) / 15 * 50;
  return (
    <span aria-hidden className="relative block h-2.5 w-full min-w-[26px]">
      <span className="absolute inset-y-[-2px] left-1/2 w-px bg-line" />
      {largo > 0 && <span className={`absolute inset-y-0 rounded-[3px] ${p! < 0 ? "bg-[#f47230]" : "bg-[#257de0]"}`} style={p! < 0 ? { right: "50%", width: `${largo}%` } : { left: "50%", width: `${largo}%` }} />}
    </span>
  );
}

export function WidgetRotte({ oggi, settimana, guida, vai, giro }: {
  oggi: VistaWidget | null; settimana: VistaWidget; guida: React.ReactNode;
  /** dove si vedono le rotte giorno per giorno; null = chi guarda non può aprirla */ vai: string | null;
  /** dove si fa il giro del portale; null = chi guarda non lo fa */ giro: string | null;
}) {
  const [chi, setChi] = useState<"oggi" | "settimana">(oggi ? "oggi" : "settimana");
  const v = chi === "oggi" && oggi ? oggi : settimana, t = v.totale, eOggi = v.chi === "oggi";
  const piu = v.righe.length > 1;
  // con le rotte di una parte sola delle station il numero grande e la percentuale del totale farebbero credere a un crollo
  const aMeta = piu && v.mancano.length > 0;
  const intero = !aMeta && t.next !== null;
  const pill = (on: boolean) => `inline-flex h-9 items-center rounded-full px-4 text-sm font-semibold ${on ? "bg-brand-light text-brand" : "text-ink hover:text-brand"}`;
  // sul telefono otto colonne devono stare in 330 punti: celle strette, niente a capo
  const cella = "whitespace-nowrap px-[3px] py-2 text-right tabular-nums sm:px-2.5";
  return (
    <section id="rotte" className="card flex min-w-0 scroll-mt-28 flex-col p-4 md:p-5" aria-labelledby="rotte-t">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="rotte-t" className="mr-auto text-base font-bold text-ink">Stanno tagliando le rotte?<span className="ml-1 align-middle">{guida}</span></h2>
        <div role="tablist" aria-label="Oggi o la settimana" className="inline-flex rounded-full border border-line bg-surface p-0.5">
          <button type="button" role="tab" aria-selected={chi === "oggi" && !!oggi} disabled={!oggi} onClick={() => setChi("oggi")} className={`${pill(chi === "oggi" && !!oggi)} disabled:cursor-not-allowed disabled:opacity-50`}>Oggi</button>
          <button type="button" role="tab" aria-selected={!eOggi} onClick={() => setChi("settimana")} className={pill(!eOggi)}>Settimana</button>
        </div>
      </div>
      {!oggi && <p className="mt-2 text-[13px] text-ink-muted">Le rotte di oggi non ci sono ancora{giro ? <>. <Link href={giro} className="font-semibold text-brand hover:underline">Scaricale da Amazon con il giro del portale <span aria-hidden>→</span></Link></> : ": si scaricano da Amazon con il giro del portale."}</p>}

      <p className="mt-3">
        {/* senza il numero di tutte parla la frase sotto: un trattino così grande sembrava una pagina rotta */}
        {intero && <span className="mr-2 text-[44px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink md:text-[52px]">{num(t.next)}</span>}
        <span className="text-sm font-semibold text-ink-muted">{intero ? "rotte" : "Rotte"} Next{piu ? "" : ` a ${t.ds}`} · {v.giorno ? (eOggi ? giorno(v.giorno) : v.giorniChiusi === 1 ? giorno(v.giorno) : `fino a ${giorno(v.giorno)}`) : "settimana appena cominciata"}</span>
      </p>
      <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[17px] leading-snug" data-risposta>
        {t.totale === null ? <span><b>Non lo so ancora:</b> i numeri non sono ancora arrivati.</span>
          : v.mancano.length > 0 && t.differenza !== null && t.previste !== null
          ? <span><b>Non lo so ancora:</b> ho le rotte Next di {v.righe.length - v.mancano.length} station su {v.righe.length}. Lì sono {num(t.next)}, {t.differenza === 0 ? "quante ne aveva previste Amazon" : <><b>{num(Math.abs(t.differenza))} in {t.differenza < 0 ? "meno" : "più"}</b> delle {num(t.previste)} previste</>}. Mancano {v.mancano.join(", ")}.</span>
          : t.differenza === null || t.previste === null ? <span>Non so dire se sono poche: mi mancano le rotte previste da Amazon.</span>
          : t.differenza === 0 ? <span><b>No.</b> Sono tante quante ne aveva previste Amazon ({num(t.previste)}).</span>
          : <span><b>{t.differenza < 0 ? "Sì." : "No."}</b> <b className={t.differenza < 0 ? "text-danger" : "text-ok"}>{num(Math.abs(t.differenza))} in {t.differenza < 0 ? "meno" : "più"}</b> delle {num(t.previste)} previste da Amazon <span className="text-ink-muted">({pct(t.pct)})</span>.</span>}
        <Semaforo colore={t.colore} conParola />
      </p>
      {t.totale !== null && <p className="mt-1.5 text-sm tabular-nums text-ink">{aMeta && "Finora: "}Same day <b>{num(t.same)}</b> · SWA/Micro <b>{num(t.swa)}</b>{t.altre ? <> · Altre <b>{num(t.altre)}</b></> : null} · Totale <b>{num(t.totale)}</b></p>}
      <p className="mt-0.5 text-[13px] text-ink-muted">
        {eOggi ? <>{v.alle ? `Giro del portale delle ${ora(v.alle)}` : "Dal giro del portale"}: numeri provvisori, cambiano durante la giornata.{v.daAssegnare ? <> {v.daAssegnare === 1 ? "Una rotta è in programma ma non ha" : <><b className="text-ink">{num(v.daAssegnare)}</b> rotte sono in programma ma non hanno</>} ancora l&apos;autista sul portale.</> : null}</>
          : <>{v.giorniChiusi ? `${v.giorniChiusi === 1 ? "Un giorno chiuso" : `${v.giorniChiusi} giorni chiusi`} su 7.` : "Nessun giorno chiuso."}{v.indietro?.length ? ` Di ${v.indietro.join(", ")} manca qualche giorno: resta fuori anche dalle previste.` : ""} {t.annullate === null ? "Quante ne ha tagliate la mattina non lo so ancora." : t.annullate === 0 ? "La mattina Amazon non ne ha tagliata nessuna." : <>La mattina Amazon ne ha tagliate <b className="text-ink">{num(t.annullate)}</b>.</>}</>}
      </p>

      <div className="-mx-1.5 mt-3 overflow-x-auto sm:-mx-1">
        <table data-tabella="larga" data-tabella-intera data-senza-striscia className="w-full border-collapse text-[12.5px] sm:text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] font-semibold text-ink-muted sm:text-xs">
              <th scope="col" className="px-[3px] py-1.5 text-left sm:px-2.5">Station</th>
              <th scope="col" className="w-7 px-0 py-1.5 sm:w-[18%] sm:px-1"><span className="sr-only">Scostamento</span></th>
              <th scope="col" className={cella} title="Rotte Next Day">Next</th>
              <th scope="col" className={cella} title="Quante in più o in meno delle previste da Amazon">Diff.</th>
              <th scope="col" className={cella} title="La differenza in percentuale delle previste">%</th>
              <th scope="col" className={cella} title="Rotte Same Day">Same</th>
              <th scope="col" className={`${cella} !whitespace-normal leading-tight`} title="Ritiri SWA (DER1) e micro cargo (DLO4)">SWA/<wbr />Micro</th>
              {!eOggi && <th scope="col" className={cella} title="Rotte tagliate la mattina da Amazon">Ann.</th>}
            </tr>
          </thead>
          <tbody>
            {v.righe.map((r) => (
              <tr key={r.ds} className="border-b border-line/60">
                <th scope="row" className="whitespace-nowrap px-[3px] py-2 text-left font-bold sm:px-2.5"><span className="inline-flex items-center gap-1">{r.ds}<Semaforo colore={r.colore} /></span></th>
                <td className="px-0 py-2 sm:px-1"><Barra p={r.pct} /></td>
                <td className={`${cella} font-bold`}>{num(r.next)}</td>
                <td className={`${cella} font-semibold`}>{segno(r.differenza)}</td>
                <td className={cella}>{pct(r.pct)}</td>
                <td className={`${cella} ${r.same ? "" : "text-ink-muted"}`}>{num(r.same)}</td>
                <td className={`${cella} ${r.swa ? "" : "text-ink-muted"}`}>{num(r.swa)}</td>
                {!eOggi && <td className={`${cella} ${r.annullate ? "" : "text-ink-muted"}`}>{num(r.annullate)}</td>}
              </tr>
            ))}
          </tbody>
          {piu && (
            <tfoot>
              <tr className="border-t-2 border-line font-bold">
                <th scope="row" className="px-[3px] py-2 text-left sm:px-2.5">Totale</th>
                <td className="px-0 py-2 sm:px-1"><Barra p={aMeta ? null : t.pct} /></td>
                <td className={cella}>{num(t.next)}</td><td className={cella}>{segno(t.differenza)}</td><td className={cella}>{aMeta ? "—" : pct(t.pct)}</td><td className={cella}>{num(t.same)}</td><td className={cella}>{num(t.swa)}</td>
                {!eOggi && <td className={cella}>{num(t.annullate)}</td>}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="mt-2 text-xs leading-snug text-ink-muted">{!eOggi && "Ann. = tagliate la mattina da Amazon. "}«—» = il dato manca, non è zero.</p>
      {vai && <Link href={vai} className="mt-auto pt-3 text-sm font-semibold text-brand hover:underline">Vedi le rotte giorno per giorno <span aria-hidden>→</span></Link>}
    </section>
  );
}
