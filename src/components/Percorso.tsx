"use client";

import { segnaLavoro } from "@/lib/avvisi";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cosaResta, type Percorso as P } from "@/domain/percorsi/percorso";

const ICONA = { fatto: "✓", ora: "→", dopo: "·", facoltativo: "○" } as const;

/**
 * Fascia sottile con i passi di un lavoro: una riga con quello da fare adesso (il suo nome è il pulsante che ci porta) e
 * «Tutti i passi», che apre l'elenco. Un passo che si fa in un'altra pagina lo dice («Da fare altrove»): in testa a «Carica i file GLS»
 * «Salva i costi» sembrava la cosa da fare lì. Lo stato aperto/chiuso resta per questo browser.
 */
export function Percorso({ p }: { p: P }) {
  const chiave = `percorso:${p.id}`;
  const [aperto, setAperto] = useState(false), pagina = usePathname();
  useEffect(() => { try { setAperto(localStorage.getItem(chiave) === "1"); } catch { /* storage non disponibile */ } }, [chiave]);
  const cambia = () => { const v = !aperto; setAperto(v); try { localStorage.setItem(chiave, v ? "1" : "0"); } catch { /* ok */ } };
  const ora = p.passi.find((x) => x.stato === "ora");
  // i passi facoltativi non hanno un numero e non entrano nel conto, nemmeno quando sono fatti
  const numerati = p.passi.filter((x) => !x.facoltativo), numero = (x: P["passi"][number]) => numerati.indexOf(x) + 1;
  const fatti = numerati.filter((x) => x.stato === "fatto").length;
  // un passo solo è già scritto nella riga: un elenco da aprire non direbbe altro
  const piu = p.passi.length > 1;
  // sul telefono la fascia sparisce solo quando non c'è più niente da dire: finché resta qualcosa di aperto si vede
  const resta = cosaResta(p), altrove = !!ora?.href && ora.href.split(/[?#]/)[0] !== pagina;
  return (
    <section aria-label={`Percorso: ${p.titolo}`} className={`mb-3 rounded-control border px-4 py-2 text-sm print:hidden ${ora ? "border-brand/30 bg-brand-light" : p.nonSo || resta.length ? "border-line bg-surface" : `border-ok/30 bg-ok-soft ${piu && aperto ? "" : "max-sm:hidden"}`}`}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {!ora && <span className="font-semibold">{p.titolo}</span>}
        {ora ? (
          <>
            <span className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-semibold">{altrove ? "Da fare altrove:" : "Da fare:"}</span>
              {ora.href ? <Link href={ora.href} className="btn-secondary min-w-0 px-3 py-1.5 text-left text-sm">{ora.titolo} <span aria-hidden>→</span></Link> : <span>{ora.titolo}</span>}
            </span>
            {ora.nota && <span className="text-ink-muted">{ora.nota}</span>}
          </>
        ) : resta.length ? <span>{p.nonSo ? "I passi che vedo sono fatti" : "Passi fatti"}, ma resta: {resta.join(", ")}.</span> : p.nonSo ? <span>I passi che vedo sono fatti.</span> : <span className="text-ok">✓ tutto fatto</span>}
        {/* sul telefono, se c'è un passo da fare, quello che resta degli altri si legge aprendo i passi */}
        {ora && resta.length > 0 && <span className="text-ink-muted max-sm:hidden">Resta anche: {resta.join(", ")}.</span>}
        {/* quello che il sito non sa si legge sempre, anche sul telefono: senza, sembrerebbe tutto fatto */}
        {p.nonSo && <span className="text-ink-muted">{p.nonSo}</span>}
        {piu && <button type="button" onClick={cambia} aria-expanded={aperto} className="ml-auto text-xs font-semibold text-brand underline">{aperto ? "Nascondi i passi" : `Tutti i passi${numerati.length > 1 ? ` (${fatti} ${fatti === 1 ? "fatto" : "fatti"} su ${numerati.length})` : ""}`}</button>}
      </div>
      {piu && aperto && (
        <ol className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
          {ora && <li className="font-semibold">{p.titolo}</li>}
          {p.passi.map((x) => (
            <li key={x.id} className={`flex flex-wrap items-baseline gap-2 ${x.stato === "dopo" ? "text-ink-muted" : ""}`}>
              <span aria-hidden className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${x.stato === "fatto" ? "bg-ok text-white" : x.stato === "ora" ? "bg-brand text-white" : "border border-line"}`}>{ICONA[x.stato]}</span>
              <span className="sr-only">{x.stato === "fatto" ? "fatto" : x.stato === "ora" ? "da fare ora" : x.stato === "facoltativo" ? "facoltativo" : "da fare dopo"}:</span>
              <span>{!x.facoltativo && `${numero(x)}. `}{x.href ? <Link className="underline" href={x.href}>{x.titolo}</Link> : x.titolo}</span>
              {x.nota && <span className="text-xs text-ink-muted">{x.nota}</span>}
              {x.resta && <span className="text-xs text-warn">{x.resta}</span>}
              {x.facoltativo && <span className="text-xs text-ink-muted">(facoltativo)</span>}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * Avviso prima di lasciare la pagina quando c'è un risultato temporaneo non salvato: chiudendo la scheda
 * (avviso del browser) e cliccando un link interno (components/Interfaccia.tsx chiede conferma).
 */
export function useAvvisoUscita(attivo: boolean) {
  useEffect(() => {
    if (!attivo) return;
    segnaLavoro(1);
    return () => segnaLavoro(-1);
  }, [attivo]);
}
