"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { DomandaVista, EsitoDomanda } from "@/domain/corsi/percorso";

type Risultato = { esiti: EsitoDomanda[]; giuste: number; su: number; superata?: boolean };

/**
 * Le domande della fine del giro (o di un ripasso): si risponde a tutte, si corregge sul server, e ogni risposta
 * sbagliata dice il perché e a quale fermata tornare. Le soluzioni arrivano solo dopo l'invio.
 */
export function Verifica({ domande, invia, soglia, titoli, ripasso = false }: {
  domande: DomandaVista[]; invia: (r: Record<string, number | null>) => Promise<Risultato>; soglia: number; titoli: Record<string, string>; ripasso?: boolean;
}) {
  const router = useRouter();
  const [scelte, setScelte] = useState<Record<string, number>>({});
  const [ris, setRis] = useState<Risultato | null>(null);
  const [busy, setBusy] = useState(false);
  const [errore, setErrore] = useState("");
  const fatte = domande.filter((d) => scelte[d.id] !== undefined).length;
  const manda = async () => {
    setBusy(true); setErrore("");
    try { setRis(await invia(Object.fromEntries(domande.map((d) => [d.id, scelte[d.id] ?? null])))); window.scrollTo({ top: 0, behavior: "smooth" }); }
    catch (e) { setErrore(e instanceof Error ? e.message : "Non sono riuscito a correggere: riprova."); }
    finally { setBusy(false); }
  };
  const esito = (id: string) => ris?.esiti.find((e) => e.id === id);
  const passata = ripasso ? true : !!ris?.superata;
  return (
    <div className="flex flex-col gap-4">
      {ris && (
        <section className={`card flex flex-col gap-2 p-4 md:p-6 ${passata ? "border-ok" : "border-warn"}`} role="status">
          <p className="text-[28px] font-semibold leading-tight">{ris.giuste} su {ris.su}</p>
          {ripasso
            ? <p className="text-sm">{ris.giuste === ris.su ? "Tutte giuste: è rimasto in mente." : "Sotto trovi il perché di quelle sbagliate e la fermata da rileggere."}</p>
            : passata
              ? <p className="text-sm font-semibold text-ok">Verifica superata. Manca solo la firma delle Golden Rule, qui sotto.</p>
              : <p className="text-sm">Ne servono {soglia}. Guarda il perché di quelle sbagliate, rileggi le fermate e riprova: le domande cambiano.</p>}
          <div className="flex flex-wrap gap-2">
            {!passata && <button type="button" className="btn-primary" onClick={() => { setRis(null); setScelte({}); router.refresh(); }}>Riprova con altre domande</button>}
            {ripasso && <Link href="/corsi/sicurezza" className="btn-primary">Torna alla mappa</Link>}
            {passata && !ripasso && <button type="button" className="btn-primary" onClick={() => router.refresh()}>Vai alle firme</button>}
          </div>
        </section>
      )}
      <ol className="flex flex-col gap-3">
        {domande.map((d, i) => {
          const e = esito(d.id);
          return (
            <li key={d.id} className={`card flex flex-col gap-2 p-4 ${e ? (e.ok ? "border-ok" : "border-danger") : ""}`}>
              <p className="font-medium"><span className="text-ink-muted">{i + 1}.</span> {d.domanda}</p>
              <div className="flex flex-col gap-1.5" role="radiogroup" aria-label={d.domanda}>
                {d.opzioni.map((o, k) => {
                  const scelta = scelte[d.id] === k;
                  const stile = e ? (k === e.giusta ? "border-ok bg-ok-soft" : scelta ? "border-danger bg-danger-soft" : "border-line opacity-60") : scelta ? "border-brand bg-surface-sunken" : "border-line hover:bg-surface";
                  return (
                    <button key={k} type="button" role="radio" aria-checked={scelta} disabled={!!ris} onClick={() => setScelte({ ...scelte, [d.id]: k })} className={`rounded-control border-2 px-3 py-2.5 text-left text-sm ${stile}`}>
                      {o}{e && k === e.giusta ? <span className="font-bold text-ok"> ✓</span> : null}
                    </button>
                  );
                })}
              </div>
              {e && <p className="text-sm"><b className={e.ok ? "text-ok" : "text-danger"}>{e.ok ? "Giusta. " : "Sbagliata. "}</b>{e.perche}{!e.ok && <> <Link href={`/corsi/sicurezza/${e.fermata}`} className="underline">Rileggi «{titoli[e.fermata] ?? "la fermata"}»</Link></>}</p>}
            </li>
          );
        })}
      </ol>
      {!ris && (
        <div className="sticky bottom-3 flex flex-wrap items-center gap-3 rounded-card border border-line bg-surface-raised p-3 shadow-card">
          <span className="text-sm" role="status">{fatte} di {domande.length} risposte</span>
          {errore && <span className="text-sm text-danger" role="alert">{errore}</span>}
          <button type="button" className="btn-primary ml-auto" disabled={busy || fatte < domande.length} onClick={manda}>{busy ? "Correggo…" : "Consegna le risposte"}</button>
        </div>
      )}
    </div>
  );
}

/** «Ho ricevuto, letto e compreso»: una firma per ogni Golden Rule, con data e ora. */
export function Firme({ carte, firmate, firma }: { carte: { id: string; titolo: string; frase: string }[]; firmate: Record<string, string>; firma: (carta: string) => Promise<string> }) {
  const router = useRouter();
  const [mie, setMie] = useState(firmate);
  const [busy, setBusy] = useState<string | null>(null);
  const [errore, setErrore] = useState("");
  const quando = (iso: string) => new Date(iso).toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const metti = async (id: string) => {
    setBusy(id); setErrore("");
    try { const il = await firma(id); const dopo = { ...mie, [id]: il }; setMie(dopo); if (Object.keys(dopo).length === carte.length) router.refresh(); }
    catch (e) { setErrore(e instanceof Error ? e.message : "Non sono riuscito a salvare la firma: riprova."); }
    finally { setBusy(null); }
  };
  const tutte = Object.keys(mie).length === carte.length;
  return (
    <section className="card flex flex-col gap-3 p-4 md:p-6">
      <h2 className="text-[19px] font-semibold">Firma le Golden Rule</h2>
      <p className="text-sm text-ink-muted">Una firma per regola. Vuol dire: <b>l&apos;ho ricevuta, l&apos;ho letta e l&apos;ho capita</b>. Se hai un dubbio rileggi la carta prima di firmare, o chiedi.</p>
      <ul className="flex flex-col gap-2">
        {carte.map((k) => (
          <li key={k.id} className={`flex flex-wrap items-center gap-3 rounded-control border-2 p-3 ${mie[k.id] ? "border-ok bg-ok-soft" : "border-line"}`}>
            <span className="min-w-0 flex-1"><Link href={`/corsi/sicurezza/carte#${k.id}`} className="font-semibold underline">{k.titolo}</Link><span className="block text-sm text-ink-muted">{k.frase}</span></span>
            {mie[k.id]
              ? <span className="text-sm font-semibold text-ok">Firmata il {quando(mie[k.id])}</span>
              : <button type="button" className="btn-primary" disabled={busy !== null} onClick={() => metti(k.id)}>{busy === k.id ? "Firmo…" : "Ho ricevuto, letto e compreso"}</button>}
          </li>
        ))}
      </ul>
      {errore && <p className="text-sm text-danger" role="alert">{errore}</p>}
      {tutte && <p className="rounded-control px-4 py-4 text-center text-[19px] font-semibold text-ink-inverse" style={{ background: "var(--color-brand)" }} role="status">Giro completo. Torna a casa in sicurezza.</p>}
    </section>
  );
}
