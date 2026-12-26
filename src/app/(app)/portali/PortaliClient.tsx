"use client";

import { conAnnulla, nascondi } from "@/lib/avvisi";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Aiuto } from "@/components/Aiuto";
import { Dropzone } from "@/components/Dropzone";
import { ThSpiegato } from "@/components/ThSpiegato";
import { NonAncoraSalvato, useDaConfermare } from "@/components/InVista";
import { confrontaPortali, frasiPortali, nomeGiaPresente } from "@/domain/portali/confronto";
import { riservato } from "@/lib/telematica/riservato";
import { istruzioniToni, linkChiamata } from "@/domain/portali/telefono";
import { erroreLeggendo, erroreSalvando } from "@/lib/erroreClient";
import { PORTALE_GLS } from "../spedizioni-gls/accesso";
import { eliminaPortale, mostraPassword, salvaPortali } from "./actions";

type Portale = { id: string; portale: string; url: string | null; username: string | null; haPassword: boolean; note: string | null; telefono: string | null; telefonoToni: string | null; aggiornatoIl: string; aggiornatoDa: string | null };
type Riga = { portale: string; url: string | null; username: string | null; password: string | null; note: string | null; telefono?: string | null; telefonoToni?: string | null };
const VUOTA: Riga = { portale: "", url: null, username: null, password: null, note: null, telefono: null, telefonoToni: null };

/** Numero del fornitore: con un tocco dal telefono parte la chiamata e, dopo qualche secondo, i tasti (opzione, PIN). */
function Telefono({ p }: { p: Portale }) {
  const link = linkChiamata(p.telefono, p.telefonoToni);
  if (!link) return <span className="text-ink-muted">—</span>;
  return (
    <span className="flex flex-col gap-1">
      <a className="btn-primary self-start whitespace-nowrap" href={link}>📞 Chiama</a>
      <span className="whitespace-nowrap text-xs">{p.telefono}</span>
      {p.telefonoToni && <span className="text-xs text-ink-muted">{istruzioniToni(p.telefonoToni)}</span>}
    </span>
  );
}

const cella = (v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") { const o = v as { text?: string; result?: unknown; richText?: { text: string }[]; hyperlink?: string }; return o.richText ? o.richText.map((x) => x.text).join("") : String(o.text ?? o.result ?? o.hyperlink ?? ""); }
  return String(v).trim();
};

/** Foglio "Portali" del passaggio di consegne: Portale | URL | Username | Password | Note. */
async function leggiPortali(f: File): Promise<Riga[]> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await f.arrayBuffer());
  for (const ws of wb.worksheets) {
    const righe: string[][] = [];
    ws.eachRow((r) => righe.push((r.values as unknown[]).slice(1).map(cella)));
    const hi = righe.findIndex((r) => r.some((c) => /^portale$/i.test(c)) && r.some((c) => /^password$/i.test(c)));
    if (hi < 0) continue;
    const h = righe[hi].map((c) => c.toLowerCase());
    const col = (n: string) => h.findIndex((c) => c.startsWith(n));
    return righe.slice(hi + 1).filter((r) => r[col("portale")]).map((r) => ({ portale: r[col("portale")], url: r[col("url")] || null, username: r[col("username")] || null, password: r[col("password")] || null, note: r[col("note")] || null }));
  }
  return [];
}

function Mostra({ p }: { p: Portale }) {
  const [aperto, setAperto] = useState(false);
  const [pw, setPw] = useState("");
  const [chiara, setChiara] = useState<string | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [lavoro, setLavoro] = useState(false);
  useEffect(() => { if (!chiara) return; const t = setTimeout(() => setChiara(null), 30_000); return () => clearTimeout(t); }, [chiara]);
  if (!p.haPassword) return <span className="text-ink-muted">—</span>;
  if (chiara) return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <code className="rounded bg-surface-sunken px-2 py-1">{chiara}</code>
      <button type="button" className="btn-secondary" onClick={() => navigator.clipboard.writeText(chiara).catch(() => {})}>Copia</button>
      <button type="button" className="btn-secondary" onClick={() => setChiara(null)}>Nascondi</button>
    </span>
  );
  if (!aperto) return <span className="inline-flex items-center gap-2"><span className="font-mono tracking-widest">••••••••</span><button type="button" className="btn-secondary" onClick={() => setAperto(true)}>Mostra la password</button></span>;
  return (
    <form className="inline-flex flex-wrap items-center gap-2" onSubmit={async (e) => { e.preventDefault(); setLavoro(true); setErrore(null); try { const r = await mostraPassword({ id: p.id, passwordAdmin: pw }); if ("password" in r && r.password) { setChiara(r.password); setAperto(false); } else setErrore(r.errore ?? "Non riesco a leggerla adesso: riprova."); } catch { setErrore("Non riesco a leggerla adesso: riprova."); } setLavoro(false); setPw(""); }}>
      <input className="input w-48" type="password" autoComplete="current-password" placeholder="la tua password del sito" value={pw} onChange={(e) => setPw(e.target.value)} required autoFocus aria-label={`La tua password del sito, per vedere quella di ${p.portale}`} />
      <button className="btn-primary" disabled={lavoro}>{lavoro ? "Controllo…" : "Mostrala"}</button>
      <button type="button" className="btn-secondary" onClick={() => { setAperto(false); setErrore(null); }}>Annulla</button>
      {errore && <span className="text-sm text-danger">{errore}</span>}
    </form>
  );
}

/** Il portale nel modulo, da cambiare: la password non c'è mai (il sito non la manda al browser) e il campo resta vuoto. */
const inModulo = (p: Portale): Riga => ({ portale: p.portale, url: p.url, username: p.username, password: null, note: p.note, telefono: p.telefono, telefonoToni: p.telefonoToni });

type Esito = { ok: boolean; testo: string } | null;
const Messaggio = ({ e }: { e: Esito }) => (e ? <p role={e.ok ? "status" : "alert"} className={`mt-2 rounded-control px-3 py-2 text-sm ${e.ok ? "bg-ok-soft text-ok" : "bg-danger-soft text-danger"}`}>{e.testo}</p> : null);

export function PortaliClient({ portali, superAdmin, spedizioni }: { portali: Portale[]; superAdmin: boolean; spedizioni: boolean }) {
  const router = useRouter();
  const [cerca, setCerca] = useState("");
  const [lavoro, setLavoro] = useState(false);
  const [nuovo, setNuovo] = useState<Riga>(VUOTA);
  /** il portale che si sta cambiando con «Modifica»: il nome è bloccato */
  const [inModifica, setInModifica] = useState<string | null>(null);
  const [esitoModulo, setEsitoModulo] = useState<Esito>(null);
  const modulo = useRef<HTMLElement>(null);
  const [attesa, setAttesa] = useState<{ fonte: string; righe: Riga[] } | null>(null);
  const [esitoFile, setEsitoFile] = useState<Esito>(null);
  const confronto = attesa && confrontaPortali(attesa.righe, portali, (p) => !superAdmin && riservato(p));
  const salvabile = !!confronto && !confronto.riservati.length;
  const daConfermare = useDaConfermare<HTMLDivElement>(salvabile, !!attesa);
  const giaCe = inModifica ? null : nomeGiaPresente(nuovo.portale, portali.map((p) => p.portale));

  const leggi = async (files: File[]) => {
    setLavoro(true); setEsitoFile(null); setAttesa(null);
    try {
      const righe = (await Promise.all(files.map(leggiPortali))).flat();
      if (!righe.length) { setEsitoFile({ ok: false, testo: "In questo file non trovo un foglio con le colonne Portale e Password. Serve quello del passaggio di consegne, con il foglio Portali." }); return; }
      setAttesa({ fonte: files.map((f) => f.name).join(", "), righe });
    } catch (e) { setEsitoFile({ ok: false, testo: erroreLeggendo(e) }); } finally { setLavoro(false); }
  };
  const confermaFile = async () => {
    if (!attesa) return;
    setLavoro(true); setEsitoFile(null);
    try {
      const r = await salvaPortali({ righe: attesa.righe, fonte: attesa.fonte });
      if ("errore" in r) { setEsitoFile({ ok: false, testo: r.errore }); return; }
      setEsitoFile({ ok: true, testo: `Salvato ✓ ${r.righe === 1 ? "un portale" : `${r.righe} portali`}.` }); setAttesa(null); router.refresh();
    } catch (e) { setEsitoFile({ ok: false, testo: erroreSalvando(e) }); } finally { setLavoro(false); }
  };
  const modifica = (p: Portale) => {
    setNuovo(inModulo(p)); setInModifica(p.portale); setEsitoModulo(null);
    setTimeout(() => { modulo.current?.scrollIntoView({ behavior: "smooth", block: "start" }); modulo.current?.focus({ preventScroll: true }); }, 30);
  };
  const svuota = () => { setNuovo(VUOTA); setInModifica(null); };
  const salva = async () => {
    if (giaCe?.uguale && !confirm(`C'è già un portale che si chiama «${giaCe.portale}». Salvando lo cambi, e quello che qui hai lasciato vuoto si cancella (la password no). Lo faccio?`)) return;
    setLavoro(true); setEsitoModulo(null);
    try {
      const r = await salvaPortali({ righe: [nuovo], fonte: "manuale" });
      if ("errore" in r) { setEsitoModulo({ ok: false, testo: r.errore }); return; }
      setEsitoModulo({ ok: true, testo: `Salvato ✓ ${nuovo.portale}.` }); svuota(); router.refresh();
    } catch (e) { setEsitoModulo({ ok: false, testo: erroreSalvando(e) }); } finally { setLavoro(false); }
  };

  const q = cerca.trim().toLowerCase(), visti = q ? portali.filter((p) => [p.portale, p.url, p.username, p.note].some((x) => x?.toLowerCase().includes(q))) : portali;
  return (
    <>
      <section className="card p-4 md:p-5">
        {portali.length > 5 && <input type="search" className="input mb-3 h-12 max-w-md" value={cerca} onChange={(e) => setCerca(e.target.value)} placeholder="Cerca un portale" aria-label="Cerca un portale" />}
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Il fornitore o il servizio.">Portale</ThSpiegato>
            <ThSpiegato cosa="L'indirizzo per entrare nel portale.">Indirizzo</ThSpiegato>
            <ThSpiegato cosa="Il nome utente dell'accesso.">Utente</ThSpiegato>
            <ThSpiegato cosa="Si vede solo riscrivendo la tua password del sito.">Password</ThSpiegato>
            <ThSpiegato cosa="Il numero da chiamare. «Chiama», dal telefono, fa il numero e dopo qualche secondo preme i tasti (opzione, PIN)." come="Se i tasti non passano, premili a mano: sono scritti sotto il numero.">Telefono</ThSpiegato>
            <ThSpiegato cosa="Orari, referenti e cose da sapere.">Note</ThSpiegato><th></th></tr></thead>
          <tbody>{portali.length === 0 ? <tr><td colSpan={7} className="text-ink-muted">Ancora nessun portale: aggiungili qui sotto.</td></tr> : visti.length === 0 ? <tr><td colSpan={7} className="text-ink-muted">Nessun portale con «{cerca.trim()}». <button type="button" className="font-semibold text-brand underline" onClick={() => setCerca("")}>Vedili tutti</button></td></tr> : visti.map((p) => (
            <tr key={p.id}>
              <td className="font-semibold">{p.portale}</td>
              <td className="max-w-56 break-all text-xs">{p.url && /^https?:\/\//.test(p.url) ? <a className="underline" href={p.url.split(" ")[0]} target="_blank" rel="noreferrer noopener">{p.url}</a> : p.url}</td>
              <td className="break-all">{p.username}</td>
              <td><Mostra p={p} /></td>
              <td><Telefono p={p} /></td>
              <td className="max-w-72 text-xs">{p.note}{p.portale === PORTALE_GLS && spedizioni && <span className="block text-ink-muted">Si usa e si cambia anche da <Link className="text-brand underline" href="/spedizioni-gls">Spedire un pacco con GLS</Link>.</span>}</td>
              <td><span className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={() => modifica(p)}>Modifica</button><button type="button" className="inline-flex min-h-[44px] items-center px-2 text-ink-muted underline hover:text-danger" onClick={(e) => { if (inModifica === p.portale) svuota(); const rimetti = nascondi(e.currentTarget); conAnnulla({ testo: `${p.portale} eliminato`, ripristina: rimetti, esegui: () => eliminaPortale(p.id), dopo: () => router.refresh() }); }}>Elimina</button></span></td>
            </tr>))}</tbody>
        </table></div>
        <p className="mt-2 text-xs text-ink-muted">La password si nasconde da sola dopo 30 secondi. Chi l&apos;ha guardata resta scritto in «Chi ha fatto cosa».</p>
      </section>

      <section ref={modulo} id="modulo" tabIndex={-1} className={`card scroll-mt-24 p-4 outline-none md:p-5 ${inModifica ? "border-2 border-brand" : ""}`}>
        <h2 className="mb-2 text-[19px] font-semibold">{inModifica ? `Cambia ${inModifica}` : "Aggiungi un portale"}</h2>
        <p className="mb-3 text-sm text-ink-muted">{inModifica ? "La password lasciata vuota resta quella di prima; gli altri campi vuoti si cancellano." : "Per cambiarne uno che c'è già premi «Modifica» sulla sua riga."}</p>
        <form className="grid gap-2 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void salva(); }}>
          <label className="flex flex-col text-sm">Portale<input className="input read-only:bg-surface-sunken" required readOnly={!!inModifica} value={nuovo.portale} onChange={(e) => setNuovo({ ...nuovo, portale: e.target.value })} /></label>
          <label className="flex flex-col text-sm">Indirizzo<input className="input" value={nuovo.url ?? ""} onChange={(e) => setNuovo({ ...nuovo, url: e.target.value || null })} /></label>
          <label className="flex flex-col text-sm">Utente<input className="input" autoComplete="off" value={nuovo.username ?? ""} onChange={(e) => setNuovo({ ...nuovo, username: e.target.value || null })} /></label>
          <label className="flex flex-col text-sm">Password<input className="input" type="password" autoComplete="new-password" placeholder={portali.some((p) => p.portale === inModifica && p.haPassword) ? "resta quella salvata" : ""} value={nuovo.password ?? ""} onChange={(e) => setNuovo({ ...nuovo, password: e.target.value || null })} /></label>
          <label className="flex flex-col text-sm">Telefono<input className="input" inputMode="tel" placeholder="Per esempio 800 123 456" value={nuovo.telefono ?? ""} onChange={(e) => setNuovo({ ...nuovo, telefono: e.target.value || null })} /></label>
          <label className="flex flex-col text-sm">Tasti dopo la risposta<input className="input" placeholder="Per esempio 2 1234#: opzione 2, poi il PIN" value={nuovo.telefonoToni ?? ""} onChange={(e) => setNuovo({ ...nuovo, telefonoToni: e.target.value || null })} /></label>
          <label className="flex flex-col text-sm sm:col-span-2">Note<input className="input" value={nuovo.note ?? ""} onChange={(e) => setNuovo({ ...nuovo, note: e.target.value || null })} /></label>
          {giaCe && (
            <p role="alert" className="flex flex-wrap items-center gap-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn sm:col-span-2">
              <span className="min-w-0 flex-1 basis-56">{giaCe.uguale ? <>C&apos;è già un portale che si chiama <b>{giaCe.portale}</b>: salvando cambi quello.</> : <>C&apos;è già <b>{giaCe.portale}</b>, scritto un po&apos; diverso: salvando ne nasce un secondo.</>}</span>
              <button type="button" className="btn-secondary" onClick={() => modifica(portali.find((p) => p.portale === giaCe.portale)!)}>Modifica {giaCe.portale}</button>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button className="btn-primary" disabled={lavoro}>{inModifica ? "Salva le modifiche" : "Salva il portale"}</button> <Aiuto k="portali.salva" />
            {inModifica && <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => { svuota(); setEsitoModulo(null); }}>Annulla</button>}
          </div>
        </form>
        <Messaggio e={esitoModulo} />
      </section>

      <section id="carica" className="flex scroll-mt-28 flex-col gap-2">
        <Dropzone compatta archivio={false} titolo="Trascina il file con il foglio Portali" accept=".xlsx" lavoro={lavoro} onFiles={leggi} aiuto="portali.importa"
          testo={<><code>Passaggio_Consegne_Mezzi.xlsx</code>, foglio Portali.</>} />
        <Messaggio e={esitoFile} />
        {attesa && confronto && (
          <div ref={daConfermare} tabIndex={-1} className="card scroll-mt-24 border-2 border-warn p-4 text-sm outline-none">
            {salvabile && <NonAncoraSalvato bottone="Conferma e salva" />}
            <p className="mt-1"><b className="break-all">{attesa.fonte}</b></p>
            <ul className="mt-1 list-disc pl-5">{frasiPortali(confronto).map((f) => <li key={f}>{f}</li>)}</ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn-primary" disabled={lavoro || !salvabile} onClick={() => void confermaFile()}>Conferma e salva</button>
              <button type="button" className="btn-secondary" disabled={lavoro} onClick={() => setAttesa(null)}>Annulla</button>
            </div>
          </div>
        )}
      </section>
    </>
  );
}
