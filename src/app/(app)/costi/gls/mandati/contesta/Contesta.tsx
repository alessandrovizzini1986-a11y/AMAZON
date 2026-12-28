"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { segnaCaso } from "@/app/(app)/controlli/actions";
import { Guida } from "@/components/Guida";
import { SegnaCaso } from "@/components/SegnaCaso";
import type { StatoCaso } from "@/domain/casi";
import { conBolla, euroPenale, lettera, testoMail, type Contestazione } from "@/domain/gls/contestaPenali";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { meseScritto } from "@/lib/mesi";
import { fraseScelte } from "./sintesi";

const it = (g: string) => g.split("-").reverse().join("/");
const somma = (xs: readonly Contestazione[]) => xs.reduce((a, x) => a + x.chiedo, 0);
/** La risposta del sito, o la frase da mostrare. */
async function chiedi(parametri: [string, string][]): Promise<Response> {
  const r = await fetch(`/api/gls/penali?${new URLSearchParams(parametri)}`, { cache: "no-store" });
  if (r.ok && !r.redirected) return r;
  const e = (await r.json().catch(() => null)) as { errore?: string } | null;
  throw Object.assign(new Error("risposta"), { frase: e?.errore ?? "Il sito non ha risposto bene: ricarica la pagina e riprova." });
}
const fraseErrore = (e: unknown) => (e as { frase?: string })?.frase ?? erroreLeggendo(e);

function Scheda({ x, stato, scelta, gira, bolla, giraBolla, oggi, decide }: { decide: boolean; x: Contestazione; stato?: StatoCaso; scelta: boolean; gira: () => void; bolla: boolean | null; giraBolla: () => void; oggi: string }) {
  const [righe, setRighe] = useState<string | null>(null), [errore, setErrore] = useState(""), [copiato, setCopiato] = useState(false), decisa = stato?.stato === "GESTITO";
  const leggi = async () => { if (righe !== null) return; try { setErrore(""); setRighe(((await (await chiedi([["id", x.id], ["formato", "righe"]])).json()) as { testo: string }).testo); } catch (e) { setErrore(fraseErrore(e)); } };
  const copia = async () => { try { await navigator.clipboard.writeText(x.testo); setCopiato(true); setTimeout(() => setCopiato(false), 2500); } catch { setErrore("Non riesco a copiare da solo: seleziona il testo e copialo."); } };
  return (
    <article className="card min-w-0 space-y-3 p-4 text-sm">
      <div className="flex items-start gap-3">
        {!decisa && <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={scelta} onChange={gira} aria-label={`Metti nel pacchetto la penale ${x.numero}`} />}
        <div className="min-w-0 flex-1">
          <h3 className="text-[16px] font-semibold leading-snug">{x.titolo}</h3>
          <p className="mt-0.5"><span className="font-mono">{x.numero}</span> · mandato di {meseScritto(x.mandato)}</p>
        </div>
        <p className="shrink-0 whitespace-nowrap text-right font-mono text-[17px] font-semibold">{euroPenale(x.chiedo)}</p>
      </div>
      {!decisa && <p className="flex flex-wrap gap-1.5">
        {x.entro >= oggi ? <span className="badge-danger">da contestare entro il {it(x.entro)}</span> : <span className="badge-neutral">30 giorni passati: solo verifica</span>}
        {x.forza === "forte" ? <span className="badge-ok">la prova basta</span> : <span className="badge-warn">manca qualcosa</span>}
      </p>}
      <dl className="space-y-2 rounded-control bg-surface-sunken p-3">
        <div><dt className="font-semibold">Da dove nasce</dt><dd>{x.origine.file ? <>Mandato <span className="font-mono text-xs">{x.origine.file}</span></> : `Mandato di ${meseScritto(x.mandato)}`}{x.origine.riga ? `, riga ${x.origine.altraRiga && x.tipo === "doppia" ? `${x.origine.riga} (uguale alla ${x.origine.altraRiga})` : x.origine.riga}` : ""}: «{x.origine.causale}», {euroPenale(x.messa)}. Nota: «{x.origine.nota}».</dd></div>
        <div><dt className="font-semibold">Dove si vede la prova</dt><dd>{x.alleghiProve ? "" : "Nelle due righe del mandato. "}{x.prove.length > 0 && <>{!x.alleghiProve && "Questa invece resta tra noi, perché dice com'è andato il ritiro la prima volta:"}<ul className="space-y-1.5">{x.prove.map((p, i) => <li key={i}>{p.stampa} del <b>{it(p.giorno)}</b>, riga <b>{p.riga}</b>{p.pda ? `, palmare ${p.pda}` : ""}{p.zona ? `, zona ${p.zona}` : ""}: {p.cosa}.{/* la stampa intera ha nomi e indirizzi dei destinatari: la scarica solo il titolare */ decide && <> <a className="whitespace-nowrap text-brand underline" href={`/api/gls/file/${p.file}`}>Scarica la stampa intera</a></>}</li>)}</ul></>}</dd></div>
        <div><dt className="font-semibold">La regola</dt><dd>{x.regola}</dd></div>
      </dl>
      <details onToggle={(e) => { if (e.currentTarget.open) void leggi(); }}><summary className="cursor-pointer font-semibold text-brand">Vedi le righe dei file</summary>
        <pre className="mt-1 max-w-full overflow-x-auto rounded-control bg-surface-sunken p-3 text-[11px] leading-5">{righe ?? (errore ? "" : "Leggo i file…")}</pre>
      </details>
      <details><summary className="cursor-pointer font-semibold text-brand">Testo da copiare</summary>
        <p className="mt-1 select-all whitespace-pre-line rounded-control bg-surface-sunken p-3">{x.testo}</p>
        <button type="button" className="btn-secondary mt-2" onClick={copia}>{copiato ? "Copiato ✓" : "Copia questo testo"}</button>
      </details>
      {!decisa && (x.manca.length > 0 || bolla !== null) && <div className={`rounded-control px-3 py-2 ${x.manca.length ? "bg-warn-soft text-warn" : "bg-ok-soft text-ok"}`}>
        {x.manca.length > 0 && <><p className="font-semibold">Prima di mandarla</p><ul className="list-disc space-y-1 pl-5">{x.manca.map((m) => <li key={m.id}>{m.testo}</li>)}</ul></>}
        {bolla !== null && <label className="mt-2 flex items-start gap-2 font-semibold"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={bolla} onChange={giraBolla} />{bolla ? "Ce l'ho: ricordati di allegarla tu alla PEC" : "Ho la bolla firmata, o la conferma del cliente"}</label>}
      </div>}
      {errore && <p className="text-danger" role="alert">{errore}</p>}
      {decide ? <SegnaCaso controllo="PENALE_GLS" chiave={x.id} titolo={`${x.numero}: ${x.titolo}`.slice(0, 200)} stato={stato} domanda="Cosa hai deciso? (per esempio: mandata con PEC, non la contesto perché è giusta, GLS ha risposto di sì)" /> : decisa && <p className="text-ink-muted">Già decisa dal titolare{stato?.nota ? `: ${stato.nota}` : ""}.</p>}
    </article>
  );
}

export function Contesta({ xs: tutte, stati, societa, oggi, decide }: { xs: Contestazione[]; stati: Record<string, StatoCaso>; societa: string; oggi: string; /** segna le penali come mandate o decise: solo il titolare (`segnaCaso` lo ricontrolla) */ decide: boolean }) {
  const router = useRouter(), [attesa, parti] = useTransition(), [errore, setErrore] = useState(""), [copiato, setCopiato] = useState(false), [scarico, setScarico] = useState("");
  const [bolle, setBolle] = useState<ReadonlySet<string>>(new Set()), decisa = (x: Contestazione) => stati[x.id]?.stato === "GESTITO", tempo = (x: Contestazione) => x.entro >= oggi;
  const xs = tutte.map((x) => (bolle.has(x.id) ? conBolla(x) : x)), aperte = xs.filter((x) => !decisa(x)), fatte = xs.filter(decisa);
  // di base solo quelle con la prova che basta: le altre si aggiungono con un tocco, dopo aver letto cosa manca
  const [scelte, setScelte] = useState<ReadonlySet<string>>(() => new Set(tutte.filter((x) => x.forza === "forte").map((x) => x.id)));
  const mie = aperte.filter((x) => scelte.has(x.id)), conBolle = mie.filter((x) => bolle.has(x.id)), l = mie.length ? lettera(mie, oggi, societa) : null;
  const metti = (ys: Contestazione[]) => setScelte(new Set(ys.map((x) => x.id))), gira = (s: ReadonlySet<string>, id: string) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; };
  const scarica = async (formato: "zip" | "xlsx") => {
    setErrore(""); setScarico(formato);
    try {
      const r = await chiedi([...mie.map((x): [string, string] => ["id", x.id]), ...conBolle.map((x): [string, string] => ["bolla", x.id]), ["formato", formato]]);
      const nome = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") ?? "")?.[1] ?? `penali.${formato}`, u = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60_000);
    } catch (e) { setErrore(fraseErrore(e)); } finally { setScarico(""); }
  };
  const copia = async () => { try { await navigator.clipboard.writeText(testoMail(l!, societa)); setCopiato(true); setTimeout(() => setCopiato(false), 2500); } catch { setErrore("Non riesco a copiare da solo: apri «Leggi il testo», selezionalo e copialo."); } };
  const segnaTutte = () => {
    const nota = window.prompt(`Come e quando ${mie.length === 1 ? "l'hai mandata" : "le hai mandate"}?`, `Mandata con PEC il ${it(oggi)}`);
    if (nota === null) return;
    parti(async () => { try { setErrore(""); for (const x of mie) await segnaCaso({ controllo: "PENALE_GLS", chiave: x.id, titolo: `${x.numero}: ${x.titolo}`.slice(0, 200), stato: "GESTITO", nota }); } catch (e) { setErrore(erroreSalvando(e)); } router.refresh(); });
  };
  const gruppo = (titolo: string, ys: Contestazione[]) => ys.length > 0 && <section className="space-y-3"><h2 className="text-[19px] font-semibold">{titolo}: {ys.length}, {euroPenale(somma(ys))}</h2><div className="grid items-start gap-3 lg:grid-cols-2">{ys.map((x) => <Scheda key={x.id} x={x} stato={stati[x.id]} scelta={scelte.has(x.id)} gira={() => setScelte((s) => gira(s, x.id))} bolla={tutte.find((t) => t.id === x.id)!.manca.some((m) => m.id === "bolla") ? bolle.has(x.id) : null} giraBolla={() => { if (!bolle.has(x.id)) setScelte((s) => new Set(s).add(x.id)); setBolle((s) => gira(s, x.id)); }} oggi={oggi} decide={decide} />)}</div></section>;
  return (
    <>
      {aperte.length > 0 && (
        <section id="pacchetto" className="card scroll-mt-28 space-y-3 p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Il pacchetto da mandare<Guida cosa="Un file solo (zip) da allegare alla PEC: lettera in Word, Excel con le penali e le prove, righe copiate dai file di GLS." da="Mandati e stampe di GLS in archivio." come="Entrano solo le penali scelte. Quelle nei 30 giorni sono una contestazione, le altre una richiesta di verifica. I riquadri gialli restano qui." perche="I dati dei clienti sono coperti: a GLS bastano il giorno e il numero." /></h2>
          {!decide && <p className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Prima di mandarla chiedi al titolare se è già partita. Una penale resta qui finché lui non la segna come mandata.</p>}
          <p className="text-sm" role="status">{fraseScelte(mie, aperte, oggi)}</p>
          <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-ink-muted">Scegli:</span>
            <button type="button" className="btn-secondary" onClick={() => metti(aperte)}>Tutte</button>
            <button type="button" className="btn-secondary" onClick={() => metti([])}>Nessuna</button>
            {aperte.some(tempo) && aperte.some((x) => !tempo(x)) && <button type="button" className="btn-secondary" onClick={() => metti(aperte.filter(tempo))}>Solo nei 30 giorni</button>}
            {aperte.some((x) => x.forza === "forte") && aperte.some((x) => x.forza !== "forte") && <button type="button" className="btn-secondary" onClick={() => metti(aperte.filter((x) => x.forza === "forte"))}>Solo con la prova che basta</button>}
          </div>
          {l && <>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={!!scarico} onClick={() => scarica("zip")}>{scarico === "zip" ? "Lo preparo…" : "Scarica il pacchetto (zip)"}</button>
              <button type="button" className="btn-secondary" disabled={!!scarico} onClick={() => scarica("xlsx")}>{scarico === "xlsx" ? "Lo preparo…" : "Scarica solo l'Excel"}</button>
              <button type="button" className="btn-secondary" onClick={copia}>{copiato ? "Copiato ✓" : "Copia il testo della PEC"}</button>
              {decide && <button type="button" className="btn-secondary" disabled={attesa} onClick={segnaTutte}>{attesa ? "Salvo…" : mie.length === 1 ? "Segna come mandata" : `Segna le ${mie.length} come mandate`}</button>}
            </div>
            {conBolle.length > 0 && <p className="rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">Nel pacchetto {conBolle.length === 1 ? "la conferma del ritiro non c'è: aggiungi tu quella di" : "le conferme dei ritiri non ci sono: aggiungi tu quelle di"} <b>{conBolle.map((x) => x.numero).join(", ")}</b>.</p>}
            <details className="text-sm"><summary className="cursor-pointer font-semibold text-brand">Leggi il testo</summary>
              <p className="mt-2"><b>Oggetto:</b> <span className="select-all">{l.oggetto}</span></p>
              <p className="mt-2 select-all whitespace-pre-line rounded-control bg-surface-sunken p-3">{testoMail(l, societa)}</p>
            </details>
          </>}
          {errore && <p className="text-sm text-danger" role="alert">{errore}</p>}
        </section>
      )}
      {gruppo("Ancora nei 30 giorni", aperte.filter(tempo))}
      {gruppo("30 giorni passati, chiedi una verifica", aperte.filter((x) => !tempo(x)))}
      {gruppo("Già decise", fatte)}
    </>
  );
}
