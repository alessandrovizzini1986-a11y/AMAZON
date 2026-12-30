"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IMMAGINI, MAX_ALLEGATI_TOTALE, MAX_ALLEGATO, MAX_STORIA, MAX_TESTO_ALLEGATO, fogliInTesto, pezziRisposta, tipoAllegato } from "@/domain/assistente";

type Allegato = { tipo: "pdf" | "immagine" | "testo"; nome: string; dati: string; media?: string };
type Proposta = { id: string; riassunto: string; prima: string; dopo: string; decisa?: "conferma" | "annulla"; esito?: string; inCorso?: boolean };
type Msg = { ruolo: "utente" | "assistente"; testo: string; errore?: boolean; allegati?: Allegato[]; azioni?: Proposta[] };
const CHIAVE = "fleet:assistente";
const ESEMPI = ["Ferie residue per station", "Chi ha caricato file questa settimana?", "Anomalie presenze ancora aperte", "Come si fa la fine mese delle presenze?"];
const ESEMPI_TARIFFA = ["Riassumimi la proposta in cinque righe", "Perché il prezzo scende?", "Se escono solo 2 responsabili, cosa succede?", "Qual è il rischio più grande?"];
const ACCETTA = ".pdf,.png,.jpg,.jpeg,.webp,.gif,.xlsx,.xlsm,.csv,.txt";
const pesoDi = (a: Allegato) => (a.tipo === "testo" ? a.dati.length : (a.dati.length * 3) / 4);
const leggiBase64 = (f: File) => new Promise<string>((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.onerror = () => ko(r.error); r.readAsDataURL(f); });

/** Prepara un file per la chat: PDF e immagini così come sono, Excel e CSV trasformati in testo nel browser. */
async function preparaAllegato(f: File): Promise<Allegato> {
  const tipo = tipoAllegato(f.name, f.type);
  if (!tipo) throw new Error(`${f.name}: si possono allegare PDF, immagini, Excel (.xlsx) e CSV`);
  if (f.size > MAX_ALLEGATO) throw new Error(`${f.name}: è più di 3 MB`);
  if (tipo === "pdf") return { tipo, nome: f.name, dati: await leggiBase64(f) };
  if (tipo === "immagine") return { tipo, nome: f.name, dati: await leggiBase64(f), media: IMMAGINI.includes(f.type) ? f.type : f.name.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg" };
  if (tipo === "foglio") {
    // stesso lettore della pagina DPI: se un filtro della tabella blocca la libreria, riprova senza filtri
    const { fogliDiFile } = await import("@/lib/telepass/ztl");
    const fogli = await fogliDiFile(f).catch(() => { throw new Error(`${f.name}: non riesco a leggere questo Excel`); });
    return { tipo: "testo", nome: f.name, dati: fogliInTesto(fogli as { name: string; rows: (string | number | boolean | Date | null)[][] }[]) };
  }
  const t = await f.text();
  return { tipo: "testo", nome: f.name, dati: t.length > MAX_TESTO_ALLEGATO ? `${t.slice(0, MAX_TESTO_ALLEGATO)}\n… (file tagliato)` : t };
}

function Riga({ testo, chiudi }: { testo: string; chiudi: () => void }) {
  return <>{pezziRisposta(testo).map((p, j) => p.tipo === "link"
    ? <Link key={j} href={p.href} onClick={chiudi} className="font-semibold text-brand underline">{p.testo}</Link>
    : p.tipo === "grassetto" ? <b key={j}>{p.testo}</b> : <span key={j}>{p.testo}</span>)}</>;
}

/** Risposta dell'assistente: paragrafi, elenchi, titoletti e tabelle markdown (righe che iniziano con "|"). */
function Risposta({ testo, chiudi }: { testo: string; chiudi: () => void }) {
  const blocchi: ({ tipo: "riga"; testo: string } | { tipo: "tabella"; righe: string[][] })[] = [];
  for (const riga of testo.split("\n")) {
    if (/^\s*\|/.test(riga)) {
      if (/^[\s|:-]+$/.test(riga) && riga.includes("-")) continue; // riga di separazione |---|---|
      const celle = riga.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const ultimo = blocchi.at(-1);
      if (ultimo?.tipo === "tabella") ultimo.righe.push(celle); else blocchi.push({ tipo: "tabella", righe: [celle] });
    } else blocchi.push({ tipo: "riga", testo: riga });
  }
  return (
    <>{blocchi.map((b, i) => b.tipo === "tabella" ? (
      <div key={i} className="my-2 overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead><tr>{b.righe[0].map((c, j) => <th key={j} className="border-b border-line px-1.5 py-1 text-left font-semibold">{c}</th>)}</tr></thead>
          <tbody>{b.righe.slice(1).map((r, k) => <tr key={k} className="border-b border-[#eef1f4]">{r.map((c, j) => <td key={j} className="px-1.5 py-1 tabular-nums"><Riga testo={c} chiudi={chiudi} /></td>)}</tr>)}</tbody>
        </table>
      </div>
    ) : /^#{1,4}\s/.test(b.testo) ? <p key={i} className="mt-1 font-semibold"><Riga testo={b.testo.replace(/^#{1,4}\s/, "")} chiudi={chiudi} /></p>
      : /^\s*[-*]\s/.test(b.testo) ? <p key={i} className="pl-3 -indent-2">• <Riga testo={b.testo.replace(/^\s*[-*]\s/, "")} chiudi={chiudi} /></p>
      : <p key={i} className={b.testo.trim() ? "" : "h-2"}><Riga testo={b.testo} chiudi={chiudi} /></p>)}</>
  );
}

/** Conversazione con l'assistente: finestra in basso a destra (telefono: dal basso, lascia vedere il sito sopra). Resta finché la scheda è aperta. */
export function AssistentePannello({ aperto, chiudi, riduci, onRisposta, tariffa = false }: { tariffa?: boolean; aperto: boolean; chiudi: () => void; riduci: () => void; onRisposta?: () => void }) {
  const pagina = usePathname();
  const [msg, setMsg] = useState<Msg[]>(() => { try { return JSON.parse(sessionStorage.getItem(CHIAVE) ?? "[]"); } catch { return []; } });
  const [testo, setTesto] = useState("");
  const [attesa, setAttesa] = useState(false);
  const [grande, setGrande] = useState(false);
  const [pronti, setPronti] = useState<Allegato[]>([]);
  const [avviso, setAvviso] = useState("");
  const fondo = useRef<HTMLDivElement>(null), campo = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // in memoria di sessione solo i nomi degli allegati, non il contenuto (troppo pesante)
    try { sessionStorage.setItem(CHIAVE, JSON.stringify(msg.slice(-30).map((m) => ({ ...m, allegati: m.allegati?.map((a) => ({ ...a, dati: "" })) })))); } catch { /* niente */ }
    fondo.current?.scrollIntoView({ block: "end" });
  }, [msg, attesa]);
  useEffect(() => {
    if (!aperto) return;
    campo.current?.focus();
    // Esc riduce a icona (la conversazione resta)
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") riduci(); };
    document.addEventListener("keydown", esc); return () => document.removeEventListener("keydown", esc);
  }, [aperto, riduci]);
  const aggiungi = async (fs: File[]) => {
    setAvviso("");
    const nuovi: Allegato[] = [];
    for (const f of fs.slice(0, 5)) { try { nuovi.push(await preparaAllegato(f)); } catch (e) { setAvviso(e instanceof Error ? e.message : "file non leggibile"); } }
    const tutti = [...pronti, ...nuovi];
    if (tutti.reduce((a, x) => a + pesoDi(x), 0) > MAX_ALLEGATI_TOTALE) { setAvviso("Al massimo 3 MB di allegati per domanda."); return; }
    setPronti(tutti.slice(0, 5));
  };
  const manda = async (domanda: string) => {
    const q = domanda.trim() || (pronti.length ? "Guarda il file allegato." : "");
    if (!q || attesa) return;
    const nuovo: Msg = { ruolo: "utente", testo: q.slice(0, 4000), ...(pronti.length ? { allegati: pronti } : {}) };
    const storia = [...msg.filter((m) => !m.errore), nuovo].slice(-MAX_STORIA);
    // gli allegati viaggiano con tutta la conversazione, ma senza superare il peso massimo: si tengono i più recenti
    let peso = 0;
    const invio = [...storia].reverse().map(({ ruolo, testo: t, allegati }) => {
      const tieni = (allegati ?? []).filter((a) => a.dati && (peso += pesoDi(a)) <= MAX_ALLEGATI_TOTALE);
      const persi = (allegati ?? []).length - tieni.length;
      return { ruolo, testo: persi ? `${t}\n(allegati non più disponibili: ${persi})` : t, ...(tieni.length ? { allegati: tieni } : {}) };
    }).reverse();
    setMsg([...msg, nuovo]); setTesto(""); setPronti([]); setAvviso(""); setAttesa(true);
    try {
      const r = await fetch("/api/assistente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messaggi: invio, pagina }) });
      const j = await r.json().catch(() => ({}));
      onRisposta?.();
      setMsg((m) => [...m, j.risposta ? { ruolo: "assistente", testo: j.risposta, ...(Array.isArray(j.azioni) && j.azioni.length ? { azioni: j.azioni } : {}) } : { ruolo: "assistente", testo: j.errore ?? (r.status === 413 ? "Allegati troppo pesanti: premi Nuova e riprova con meno file." : "Non riesco a rispondere ora: riprova tra poco."), errore: true }]);
    } catch { setMsg((m) => [...m, { ruolo: "assistente", testo: "Sei offline o il sito non risponde: riprova tra poco.", errore: true }]); }
    setAttesa(false);
  };
  /** Conferma o annulla una modifica proposta: l'esito resta nella scheda e nella conversazione (così l'assistente sa com'è andata). */
  const decidi = async (iMsg: number, p: Proposta, scelta: "conferma" | "annulla") => {
    const aggiorna = (patch: Partial<Proposta>) => setMsg((ms) => ms.map((m, i) => (i === iMsg ? { ...m, azioni: m.azioni?.map((a) => (a.id === p.id ? { ...a, ...patch } : a)) } : m)));
    aggiorna({ inCorso: true });
    let esito = "";
    try {
      const r = await fetch("/api/assistente/azione", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: p.id, scelta }) });
      const j = await r.json().catch(() => ({}));
      esito = j.esito ?? j.errore ?? "Non riesco a completare: riprova.";
    } catch { esito = "Sei offline: riprova tra poco."; }
    aggiorna({ inCorso: false, decisa: scelta, esito });
    setMsg((ms) => [...ms, { ruolo: "assistente", testo: `${scelta === "conferma" ? "✔" : "✖"} ${p.riassunto}: ${esito}` }]);
  };
  if (!aperto) return null;
  // nel body, fuori dall'intestazione: così sta sopra la barra in basso del telefono
  return createPortal(
    <div role="dialog" aria-label="Assistente del sito"
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void aggiungi([...e.dataTransfer.files]); }}
      className={`fixed inset-0 z-[100] flex h-[100dvh] flex-col border-line bg-surface-raised shadow-2xl md:inset-auto md:bottom-4 md:right-4 md:rounded-2xl md:border ${grande ? "md:h-[calc(100dvh-96px)] md:w-[min(720px,calc(100vw-32px))]" : "md:h-[min(620px,calc(100dvh-96px))] md:w-[420px]"}`}>
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2.5">
        <div className="min-w-0"><p className="font-semibold">✦ Assistente <span className="badge-info ml-1">prova</span></p><p className="truncate text-xs text-ink-muted">{tariffa ? "Legge la proposta di tariffa e rifà i conti. Non cambia niente." : "Legge istruzioni, dati e file con i tuoi permessi. Cambia un dato solo se confermi."}</p></div>
        <div className="flex shrink-0 items-center gap-1">
          {msg.length > 0 && <button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => { setMsg([]); setPronti([]); }}>Nuova</button>}
          <button type="button" className="hidden h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-surface md:flex" onClick={() => setGrande(!grande)} aria-label={grande ? "Rimpicciolisci" : "Ingrandisci"} title={grande ? "Rimpicciolisci" : "Ingrandisci"}>{grande ? "⤡" : "⤢"}</button>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-2xl leading-none text-ink-muted hover:bg-surface" onClick={riduci} aria-label="Riduci a icona" title="Riduci a icona (Esc): la conversazione resta">–</button>
          <button type="button" className="flex h-10 w-10 items-center justify-center rounded-full text-xl text-ink-muted hover:bg-surface" onClick={chiudi} aria-label="Chiudi" title="Chiudi (la riapri con Chiedi)">×</button>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto px-4 py-3 text-sm leading-relaxed" aria-live="polite">
        {msg.length === 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-ink-muted">{tariffa ? "Chiedimi quello che vuoi sulla proposta di tariffa: i prezzi, i conti, un «e se…». Se vuoi cambiare qualcosa, dimmelo: lo mando al titolare." : "Chiedimi dati del sito, come si fa qualcosa, dove si trova una pagina. Puoi allegare un file (📎): PDF, foto, Excel."}</p>
            {(tariffa ? ESEMPI_TARIFFA : ESEMPI).map((e) => <button key={e} type="button" className="rounded-control border border-line px-3 py-2 text-left hover:border-brand hover:text-brand" onClick={() => manda(e)}>{e}</button>)}
          </div>
        )}
        {msg.map((m, i) => (
          <div key={i} className={`mb-3 flex ${m.ruolo === "utente" ? "justify-end" : ""}`}>
            <div className={`max-w-[92%] rounded-2xl px-3 py-2 ${m.ruolo === "utente" ? "bg-brand text-white" : m.errore ? "bg-warn-soft text-warn" : "bg-surface"}`}>
              {m.allegati?.length ? <p className="mb-1 text-xs opacity-90">{m.allegati.map((a) => `📎 ${a.nome}`).join("  ")}</p> : null}
              {m.ruolo === "utente" ? m.testo : <Risposta testo={m.testo} chiudi={chiudi} />}
              {m.azioni?.map((p) => (
                <div key={p.id} className="mt-2 rounded-control border border-brand/40 bg-surface-raised p-2.5 text-xs">
                  <p className="font-semibold">Modifica da confermare</p>
                  <p className="mt-0.5">{p.riassunto}</p>
                  <p className="mt-1"><span className="text-ink-muted">Ora:</span> {p.prima}</p>
                  <p><span className="text-ink-muted">Diventa:</span> <b>{p.dopo}</b></p>
                  {p.decisa ? <p className={`mt-1.5 font-semibold ${p.esito?.startsWith("Fatto") ? "text-ok" : "text-ink-muted"}`}>{p.esito}</p> : (
                    <div className="mt-2 flex gap-2">
                      <button type="button" className="btn-primary px-3 py-1.5 text-xs" disabled={p.inCorso} onClick={() => decidi(i, p, "conferma")}>{p.inCorso ? "…" : "Conferma"}</button>
                      <button type="button" className="btn-secondary px-3 py-1.5 text-xs" disabled={p.inCorso} onClick={() => decidi(i, p, "annulla")}>Annulla</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
        {attesa && <p className="text-ink-muted">Sto cercando…</p>}
        <div ref={fondo} />
      </div>
      <form className="border-t border-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]" onSubmit={(e) => { e.preventDefault(); void manda(testo); }}>
        {(pronti.length > 0 || avviso) && (
          <div className="mb-2 flex flex-wrap gap-1.5 text-xs">
            {pronti.map((a, i) => <span key={i} className="flex items-center gap-1 rounded-full bg-surface px-2 py-1">📎 {a.nome}<button type="button" aria-label={`Togli ${a.nome}`} className="px-1 text-ink-muted hover:text-danger" onClick={() => setPronti(pronti.filter((_, j) => j !== i))}>×</button></span>)}
            {avviso && <span className="font-semibold text-danger">{avviso}</span>}
          </div>
        )}
        <div className="flex items-end gap-2">
          <input ref={file} type="file" multiple accept={ACCETTA} className="hidden" onChange={(e) => { void aggiungi([...(e.target.files ?? [])]); e.target.value = ""; }} />
          <button type="button" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border border-line text-lg hover:border-brand" onClick={() => file.current?.click()} aria-label="Allega un file" title="Allega un file (PDF, foto, Excel, CSV)">📎</button>
          <textarea ref={campo} rows={2} maxLength={2000} value={testo} onChange={(e) => setTesto(e.target.value)} placeholder="Scrivi la domanda…" className="input min-h-[44px] flex-1 resize-none"
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void manda(testo); } }} />
          <button type="submit" className="btn-primary" disabled={attesa || (!testo.trim() && !pronti.length)}>Invia</button>
        </div>
        <p className="mt-1.5 text-xs text-ink-muted">Risponde un&apos;intelligenza artificiale (Claude) e può sbagliare: controlla dal link. I file che alleghi vanno ad Anthropic.</p>
      </form>
    </div>,
    document.body,
  );
}
