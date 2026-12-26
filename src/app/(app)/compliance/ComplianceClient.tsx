"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { RigaVista } from "@/lib/compliance/dati";
import { giorniA, it, MESI, NOME_REGOLA, nomeMese, REGOLE, type Regola } from "@/domain/compliance/scadenze";
import { chiusa, COLORE_STATO, mia, NOME_STATO, puoSpuntare, puoTogliereSpunta, scaduta, STATI, type Stato } from "@/domain/compliance/stato";
import { FAC_SIMILE } from "@/domain/compliance/seed";
import { mailRichiesta, mailSollecito, mailto, nomeEntita } from "@/domain/compliance/mail";
import { daIndirizzo, type DaCreare, type Differenza } from "@/domain/compliance/importa";
import { SmistaFile } from "./SmistaFile";
import { Cruscotto } from "./Cruscotto";
import { MessaggiRapidi } from "./MessaggiRapidi";
import { Guida } from "@/components/Guida";
import { chiediNomeFile } from "./chiediNomeFile";
import { erroreSalvando } from "@/lib/erroreClient";
import { anteprimaImport, applicaImport, cambiaStatoRiga, generaMeseAzione, salvaTemplate, segnaRichiesti, spuntaRiga as segnaCaricato, togliSpunta } from "./actions";

type Tpl = { id: string; entita: string; area: string; folder: string; documento: string; formato: string; nomeFileStandard: string; regolaScadenza: string; mesiAttivi: string; owner: string; ownerEmail: string; usato: boolean };
type Vista = "HOME" | "OGGI" | "MESE" | "TRE" | "SCADENZE" | "SMISTA" | "FAC" | "MAIL" | "GESTIONE";
const VISTE: Vista[] = ["HOME", "OGGI", "MESE", "TRE", "SCADENZE", "SMISTA", "FAC", "MAIL", "GESTIONE"];
const GUIDA_SCAD = "«Entro il» è la nostra scadenza: 5 giorni lavorativi prima che il portale chiuda.";
type Props = { righe: RigaVista[]; oggi: string; admin: boolean; io: { id: string; nome: string; cognome: string }; template: Tpl[] };

const ora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });
const fac = (codice: string | null) => (codice ? FAC_SIMILE[codice] ?? [] : []);
const urlFac = (file: string) => `/api/compliance/fac-simile/${encodeURIComponent(file)}`;

function Etichetta({ r, oggi }: { r: RigaVista; oggi: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${COLORE_STATO[r.stato]}`}>{NOME_STATO[r.stato]}</span>
      {scaduta(r, r.workflow, oggi) && <span className="rounded-full bg-black px-2 py-0.5 text-xs font-semibold text-white">Scaduto</span>}
    </span>
  );
}

function Mancano({ data, oggi }: { data: string | null; oggi: string }) {
  if (!data) return <span className="text-ink-faint">—</span>;
  const g = giorniA(data, oggi);
  return <span className="whitespace-nowrap">{it(data)} <span className={`text-xs ${g < 0 ? "font-semibold text-red-700" : g <= 7 ? "font-semibold text-orange-700" : "text-ink-muted"}`}>({g < 0 ? `${-g} ${g === -1 ? "giorno" : "giorni"} fa` : g === 0 ? "oggi" : g === 1 ? "domani" : `tra ${g} giorni`})</span></span>;
}

export function ComplianceClient({ righe, oggi, admin, io, template }: Props) {
  const router = useRouter();
  const [vista, setVistaStato] = useState<Vista>("HOME");
  // la vista sta nell'indirizzo (?vista=SCADENZE): si può tornarci e arrivarci da un collegamento, senza cambiare pagina
  const setVista = (v: Vista) => { setVistaStato(v); const u = new URL(window.location.href); if (v === "HOME") u.searchParams.delete("vista"); else u.searchParams.set("vista", v); window.history.replaceState(window.history.state, "", u.pathname + u.search); };
  useEffect(() => { const v = new URLSearchParams(window.location.search).get("vista")?.toUpperCase(); if (v && VISTE.includes(v as Vista) && (admin || (v !== "MAIL" && v !== "GESTIONE"))) setVistaStato(v as Vista); }, [admin]);
  const [soloMie, setSoloMie] = useState(false);
  const [entita, setEntita] = useState<"TUTTE" | "PS" | "ADECCO">("TUTTE");
  const mesi = useMemo(() => [...new Set(righe.map((r) => `${r.anno}-${String(r.mese).padStart(2, "0")}`))].sort(), [righe]);
  const [meseSel, setMeseSel] = useState(() => mesi.filter((m) => m <= oggi.slice(0, 7)).slice(-2)[0] ?? mesi[0] ?? oggi.slice(0, 7));
  const [attesa, parti] = useTransition();
  const [errore, setErrore] = useState<string | null>(null);
  // arrivo dal segnalibro del portale: i dati sono nell'indirizzo dopo il cancelletto. Li passo all'import e pulisco l'indirizzo
  const [daPortale, setDaPortale] = useState<string | null>(null);
  useEffect(() => {
    const leggi = () => {
      const j = daIndirizzo(window.location.hash);
      if (j === null) return;
      router.replace(window.location.pathname, { scroll: false });
      if (admin) { setDaPortale(null); setTimeout(() => { setDaPortale(j); setVista("GESTIONE"); }, 0); } else setErrore("I dati del portale li può portare qui solo chi gestisce il registro.");
    };
    leggi();
    // la scheda del registro può essere già aperta quando il segnalibro riparte
    window.addEventListener("hashchange", leggi);
    return () => window.removeEventListener("hashchange", leggi);
  }, [admin]); // eslint-disable-line react-hooks/exhaustive-deps
  const fai = (f: () => Promise<unknown>) => parti(async () => { setErrore(null); try { const r = await f(); if (r && typeof r === "object" && "errore" in r) setErrore(String(r.errore)); router.refresh(); } catch (e) { setErrore(erroreSalvando(e)); } });

  const filtrate = righe.filter((r) => (entita === "TUTTE" || r.entita === entita) && (!soloMie || mia(r.owner, io)));
  const aperte = filtrate.filter((r) => !chiusa(r.stato, r.workflow)).sort((a, b) => (a.scadenzaInterna ?? "9999").localeCompare(b.scadenzaInterna ?? "9999") || a.entita.localeCompare(b.entita));

  const spuntaRiga = (r: RigaVista) => { const n = chiediNomeFile(r.nomeFileStandard); if (n === null) return; fai(() => segnaCaricato(r.id, n)); };

  const Riga = ({ r }: { r: RigaVista }) => (
    <article className="card flex flex-col gap-2 p-3 md:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-ink-muted">{nomeEntita(r.entita)} · {r.area} · {nomeMese(r.anno, r.mese)}</div>
          <Link href={`/compliance/riga/${r.id}`} className="font-semibold text-brand hover:underline">{r.folder}</Link>
          <div className="text-sm text-ink-muted">{r.documento} <span className="whitespace-nowrap">({r.formato})</span></div>
        </div>
        <Etichetta r={r} oggi={oggi} />
      </div>
      <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
        <div><span className="text-ink-muted">Lo manda: </span>{r.owner}</div>
        <div><span className="text-ink-muted">Entro il: </span><Mancano data={r.scadenzaInterna} oggi={oggi} /></div>
        <div><span className="text-ink-muted">Il portale chiude il: </span><Mancano data={r.scadenzaPortale} oggi={oggi} /></div>
      </div>
      {r.stato === "RESPINTO" && r.motivoRifiuto && <p className="rounded-control bg-red-50 px-2 py-1 text-sm text-red-800">Respinto dal portale: {r.motivoRifiuto}</p>}
      {r.caricatoDa && r.caricatoIl && <p className="text-sm">✓ Caricato da <b>{r.caricatoDa}</b> il {ora(r.caricatoIl)}{r.nomeFileCaricato ? <> · <span className="break-all">{r.nomeFileCaricato}</span></> : ""}</p>}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {puoSpuntare(r.stato) && <button type="button" className="btn-primary min-h-[40px] px-3" disabled={attesa} onClick={() => spuntaRiga(r)}>L&apos;ho caricato sul portale</button>}
        {puoTogliereSpunta(r, { id: io.id, admin }) && <button type="button" className="btn-secondary min-h-[40px] px-3" disabled={attesa} onClick={() => fai(() => togliSpunta(r.id))}>Togli la spunta</button>}
        {fac(r.facSimile).map((f) => <a key={f.file} className="underline" href={urlFac(f.file)}>Fac-simile{fac(r.facSimile).length > 1 ? `: ${f.nome.replace(/.*\(|\)/g, "")}` : ""}</a>)}
        {admin && (
          <select className="input ml-auto h-10 w-auto text-sm" aria-label={`Stato di ${r.folder}`} value={r.stato} disabled={attesa}
            onChange={(e) => { const s = e.target.value as Stato; let m = ""; if (s === "RESPINTO") { m = window.prompt("Che motivo dà il portale? Per esempio FileNonConforme", "") ?? ""; if (!m.trim()) return; } fai(() => cambiaStatoRiga(r.id, s, m, r.note ?? "")); }}>
            {STATI.map((s) => <option key={s} value={s}>{NOME_STATO[s]}</option>)}
          </select>
        )}
      </div>
    </article>
  );

  const [anno, mm] = meseSel.split("-").map(Number);
  const delMese = righe.filter((r) => r.anno === anno && r.mese === mm && (entita === "TUTTE" || r.entita === entita));
  const pct = (q: RigaVista[]) => { const u = q.filter((r) => r.stato !== "NON_APPLICABILE"); return u.length ? Math.round((u.filter((r) => chiusa(r.stato, r.workflow)).length / u.length) * 100) : 0; };
  const csv = `/api/compliance/csv?mese=${meseSel}${entita === "TUTTE" ? "" : `&entita=${entita}`}`;
  const tre = mesi.slice(Math.max(0, mesi.indexOf(meseSel) - 1), Math.max(0, mesi.indexOf(meseSel) - 1) + 3);

  return (
    <div className="flex flex-col gap-4">
      <nav className="flex flex-col gap-2" aria-label="Viste del registro">
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap">
          {([["HOME", "Situazione", "cosa manca, mese per mese"], ["SMISTA", "Dove va questo file?", "trascina un documento"], ...(admin ? [["MAIL", "Messaggi", "pronti da mandare"]] : []), ["FAC", "Fac-simile", "come va fatto ogni documento"]] as [Vista, string, string][]).map(([v, n, d]) => (
            <button key={v} type="button" onClick={() => setVista(v)} aria-current={vista === v ? "page" : undefined} className={`flex min-h-[56px] flex-col items-start justify-center rounded-control border-2 px-4 py-2 text-left md:min-w-[190px] ${vista === v ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink"}`}>
              <span className="text-[15px] font-semibold leading-tight">{n}</span><span className="text-xs text-ink-muted">{d}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
          <span className="text-ink-muted">Oppure:</span>
          {([["OGGI", "Tutti quelli da fare"], ["MESE", "Tabella del mese"], ["TRE", "Tre mesi a confronto"], ["SCADENZE", "Giorno per giorno"], ...(admin ? [["GESTIONE", "Gestione del registro"]] : [])] as [Vista, string][]).map(([v, n]) => <button key={v} type="button" onClick={() => setVista(v)} aria-current={vista === v ? "page" : undefined} className={`min-h-[36px] rounded-full px-3 ${vista === v ? "bg-brand-light font-semibold text-brand" : "text-brand underline"}`}>{n}</button>)}
        </div>
      </nav>
      {vista !== "FAC" && vista !== "GESTIONE" && vista !== "SMISTA" && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {(["TUTTE", "PS", "ADECCO"] as const).map((e) => <button key={e} type="button" onClick={() => setEntita(e)} aria-pressed={entita === e} className={`inline-flex min-h-[40px] items-center rounded-full border px-4 font-semibold ${entita === e ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised text-ink hover:border-brand"}`}>{e === "TUTTE" ? "Tutte" : e === "PS" ? "Professional Solutions" : "Adecco"}</button>)}
          {(vista === "OGGI" || vista === "SCADENZE") && <label className="ml-1 flex min-h-[40px] items-center gap-2"><input type="checkbox" className="h-5 w-5" checked={soloMie} onChange={(e) => setSoloMie(e.target.checked)} />Solo quelli che toccano a me</label>}
          {(vista === "MESE" || vista === "TRE" || vista === "HOME") && <select className="input h-10 w-auto" aria-label="Mese di competenza" value={meseSel} onChange={(e) => setMeseSel(e.target.value)}>{mesi.map((m) => <option key={m} value={m}>{nomeMese(Number(m.slice(0, 4)), Number(m.slice(5)))}</option>)}</select>}
        </div>
      )}
      {errore && <p role="alert" className="rounded-control bg-red-50 px-3 py-2 text-sm text-red-800">{errore}</p>}

      {vista === "HOME" && <Cruscotto righe={righe} oggi={oggi} meseSel={meseSel} setMeseSel={setMeseSel} entita={entita} io={io} attesa={attesa} spunta={spuntaRiga} gestisce={admin} apri={setVista} crea={(m) => fai(async () => { await generaMeseAzione(m.anno, m.mese); setMeseSel(`${m.anno}-${String(m.mese).padStart(2, "0")}`); })} />}

      {vista === "SMISTA" && <SmistaFile righe={righe} oggi={oggi} attesa={attesa} fai={fai} />}

      {vista === "OGGI" && <p className="text-sm font-semibold">Documenti ancora da fare, dal più urgente<Guida cosa="Tutti i documenti di qualsiasi mese che non sono ancora a posto." da="Quello che si segna in questo registro." come={`Un documento è a posto quando è validato, o caricato dove il portale non lo controlla. ${GUIDA_SCAD}`} perche="Per farli uno alla volta e segnarli appena il file è sul portale." /></p>}
      {vista === "OGGI" && (aperte.length === 0 ? <p className="card bg-ok-soft p-4 text-sm text-ok">✓ {soloMie ? "Tra i documenti nel registro non c'è niente che tocca a te" : "Nessun documento ancora da fare, tra quelli nel registro"}.</p> : <div className="flex flex-col gap-2">{aperte.map((r) => <Riga key={r.id} r={r} />)}</div>)}

      {vista === "MESE" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3 text-sm"><span>A posto il <b>{pct(delMese)}%</b> dei documenti di {nomeMese(anno, mm).toLowerCase()}<Guida cosa="Tutti i documenti del mese scelto, e quanti sono a posto." da="Quello che si segna in questo registro." come={`Un documento è a posto quando è validato, o caricato dove il portale non lo controlla. Gli anelli della «Situazione» contano anche quelli caricati in attesa di risposta: possono essere più alti. ${GUIDA_SCAD}`} perche="Per vedere tutto il mese in una tabella." /></span><a className="btn-secondary ml-auto" href={csv}>Scarica in CSV</a></div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1 pr-3 font-normal">Cartella del portale</th><th className="py-1 pr-3 font-normal">A che punto è</th><th className="py-1 pr-3 font-normal">Entro il</th><th className="py-1 pr-3 font-normal">Il portale chiude il</th><th className="py-1 pr-3 font-normal">Lo manda</th><th className="py-1 pr-3 font-normal">Caricato da</th></tr></thead>
              <tbody>
                {delMese.map((r, i) => (
                  <tr key={r.id} className={`border-t border-line align-top ${i > 0 && (delMese[i - 1].entita !== r.entita || delMese[i - 1].area !== r.area) ? "border-t-2 border-t-ink-faint" : ""}`}>
                    <td className="py-1.5 pr-3"><Link className="font-medium text-brand hover:underline" href={`/compliance/riga/${r.id}`}>{r.folder}</Link><div className="text-xs text-ink-muted">{r.entita} · {r.area}</div></td>
                    <td className="py-1.5 pr-3"><Etichetta r={r} oggi={oggi} /></td>
                    <td className="py-1.5 pr-3"><Mancano data={r.scadenzaInterna} oggi={oggi} /></td>
                    <td className="py-1.5 pr-3"><Mancano data={r.scadenzaPortale} oggi={oggi} /></td>
                    <td className="py-1.5 pr-3">{r.owner}</td>
                    <td className="py-1.5 pr-3">{r.caricatoDa && r.caricatoIl ? <>{r.caricatoDa}<div className="text-xs text-ink-muted">{ora(r.caricatoIl)}</div></> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {vista === "TRE" && (["PS", "ADECCO"] as const).filter((e) => entita === "TUTTE" || entita === e).map((e) => {
        const q = righe.filter((r) => r.entita === e && tre.includes(`${r.anno}-${String(r.mese).padStart(2, "0")}`));
        const folder = [...new Map(q.map((r) => [`${r.area}|${r.folder}`, r])).values()].sort((a, b) => b.area.localeCompare(a.area) || a.ordine - b.ordine);
        return (
          <section key={e} className="card overflow-x-auto p-3 md:p-4">
            <h2 className="mb-2 text-base font-semibold">{nomeEntita(e)}<Guida cosa="A che punto è ogni documento nei tre mesi vicini a quello scelto." da="Quello che si segna in questo registro." come="I colori sono spiegati sotto la tabella; il bordo nero vuol dire scaduto. La percentuale in testa dice quanti documenti del mese sono a posto." perche="Per vedere se un documento resta indietro mese dopo mese." /></h2>
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1 pr-2 font-normal">Cartella del portale</th>{tre.map((m) => <th key={m} className="py-1 pr-2 text-center font-normal">{MESI[Number(m.slice(5)) - 1].slice(0, 3)}<div>{pct(q.filter((r) => `${r.anno}-${String(r.mese).padStart(2, "0")}` === m))}%</div></th>)}</tr></thead>
              <tbody>{folder.map((f) => <tr key={`${f.area}|${f.folder}`} className="border-t border-line"><td className="py-1 pr-2">{f.folder}{f.area === "Fiscale" && <span className="text-xs text-ink-muted"> · Fiscale</span>}</td>{tre.map((m) => { const r = q.find((x) => x.area === f.area && x.folder === f.folder && `${x.anno}-${String(x.mese).padStart(2, "0")}` === m); return <td key={m} className="py-1 pr-2 text-center">{r ? <Link href={`/compliance/riga/${r.id}`} title={`${NOME_STATO[r.stato]}${scaduta(r, r.workflow, oggi) ? " · scaduto" : ""}`} className={`inline-block h-6 w-12 rounded ${COLORE_STATO[r.stato]} ${scaduta(r, r.workflow, oggi) ? "ring-2 ring-black" : ""}`}><span className="sr-only">{NOME_STATO[r.stato]}</span></Link> : <span className="text-ink-faint">–</span>}</td>; })}</tr>)}</tbody>
            </table>
            <p className="mt-2 flex flex-wrap gap-2 text-xs">{STATI.map((s) => <span key={s} className={`rounded px-1.5 py-0.5 ${COLORE_STATO[s]}`}>{NOME_STATO[s]}</span>)}<span className="rounded px-1.5 py-0.5 ring-2 ring-black">scaduto</span></p>
          </section>
        );
      })}

      {vista === "SCADENZE" && (() => {
        const q = aperte.filter((r) => r.scadenzaPortale && giorniA(r.scadenzaPortale, oggi) <= 60).sort((a, b) => a.scadenzaPortale!.localeCompare(b.scadenzaPortale!));
        const date = [...new Set(q.map((r) => r.scadenzaPortale!))];
        const guida = <p className="text-sm font-semibold">Quando chiude il portale, giorno per giorno<Guida cosa="I documenti ancora da fare che il portale ha già chiuso o chiude entro 60 giorni." da="Quello che si segna in questo registro." come="Raggruppati per il giorno in cui il portale chiude, dal più vicino." perche="Per vedere cosa scade prima." /></p>;
        return q.length === 0 ? <>{guida}<p className="card p-4 text-sm text-ink-muted">✓ Nessun documento ancora da fare chiude nei prossimi 60 giorni.</p></> : (
          <div className="flex flex-col gap-3">{guida}{date.map((d) => <section key={d} className="card p-3 md:p-4"><h2 className="mb-1 text-base font-semibold"><Mancano data={d} oggi={oggi} /> <span className="text-xs font-normal text-ink-muted">chiude il portale</span></h2><ul className="flex flex-col gap-1 text-sm">{q.filter((r) => r.scadenzaPortale === d).map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2"><Etichetta r={r} oggi={oggi} /><Link className="font-medium text-brand hover:underline" href={`/compliance/riga/${r.id}`}>{r.folder}</Link><span className="text-ink-muted">{r.entita} · {nomeMese(r.anno, r.mese)} · {r.owner}</span></li>)}</ul></section>)}</div>
        );
      })()}

      {vista === "FAC" && (
        <div className="flex flex-col gap-3">
          <div><a className="btn-primary" href="/api/compliance/fac-simile/tutti.zip">Scarica tutti i fac-simile</a></div>
          {([["Professional Solutions e Adecco", ["01", "02", "03", "04", "05", "06", "07", "08", "09"]], ["Solo Professional Solutions", ["11", "12", "13"]], ["Solo Adecco", ["A1", "A2"]], ["Li vede solo Amazon", ["14", "15", "16"]]] as [string, string[]][]).map(([t, codici]) => (
            <section key={t} className="card p-3 md:p-4"><h2 className="mb-2 text-base font-semibold">{t}<Guida cosa="Gli esempi di Amazon di come va fatto ogni documento." da="Il portale Compliance Tool, il 27/11/2026." perche="Un documento fatto in un altro modo viene respinto." /></h2><ul className="flex flex-col gap-1 text-sm">{codici.flatMap((c) => fac(c)).map((f) => <li key={f.file}><a className="flex min-h-[40px] items-center underline" href={urlFac(f.file)}>{f.nome} <span className="ml-1 text-xs text-ink-muted">({f.file.split(".").pop()})</span></a></li>)}</ul></section>
          ))}
          <p className="text-xs text-ink-muted">Per «Varie» e «F24 Dilazioni» il fac-simile non c&apos;è. Sul portale vanno PDF originali (Excel dove ammesso), al massimo di 2 MB.</p>
        </div>
      )}

      {vista === "MAIL" && admin && <Mail righe={righe.filter((r) => entita === "TUTTE" || r.entita === entita)} oggi={oggi} attesa={attesa} fai={fai} io={io} />}
      {vista === "GESTIONE" && admin && <Gestione template={template} attesa={attesa} fai={fai} oggi={oggi} daPortale={daPortale} />}
    </div>
  );
}

/** Richieste (righe da richiedere) e solleciti (richieste vicine alla scadenza interna), una mail per persona, entità e mese. */
function Mail({ righe, oggi, attesa, fai, io }: { righe: RigaVista[]; oggi: string; attesa: boolean; fai: (f: () => Promise<unknown>) => void; io: { nome: string; cognome: string } }) {
  const gruppi = (q: RigaVista[]) => [...q.reduce((m, r) => { const k = `${r.owner}|${r.entita}|${r.anno}|${r.mese}`; m.set(k, [...(m.get(k) ?? []), r]); return m; }, new Map<string, RigaVista[]>()).values()].sort((a, b) => (a[0].anno - b[0].anno) || (a[0].mese - b[0].mese) || a[0].owner.localeCompare(b[0].owner));
  const richieste = gruppi(righe.filter((r) => r.stato === "DA_RICHIEDERE")), solleciti = gruppi(righe.filter((r) => r.stato === "RICHIESTO" && r.scadenzaInterna && giorniA(r.scadenzaInterna, oggi) <= 3));
  const saluto = (owner: string) => (owner.includes("/") ? "a tutti" : owner.split(" ")[0]);
  const rm = (r: RigaVista) => ({ folder: r.folder, area: r.area, documento: r.documento, formato: r.formato, nomeFileStandard: r.nomeFileStandard, scadenzaInterna: r.scadenzaInterna, scadenzaPortale: r.scadenzaPortale, dataRichiesta: r.dataRichiesta });
  const Blocco = ({ g, tipo }: { g: RigaVista[]; tipo: "R" | "S" }) => {
    const p = { nome: saluto(g[0].owner), entita: g[0].entita, anno: g[0].anno, mese: g[0].mese, righe: g.map(rm) };
    const m = tipo === "R" ? mailRichiesta({ ...p, link: `${typeof window === "undefined" ? "" : window.location.origin}/compliance` }) : mailSollecito(p);
    return (
      <section className="card flex flex-col gap-2 p-3 md:p-4">
        <div><h3 className="font-semibold">{g[0].owner} · {nomeEntita(g[0].entita)} · {nomeMese(g[0].anno, g[0].mese)}</h3><p className="text-xs text-ink-muted">{g.length} {g.length === 1 ? "documento" : "documenti"}: {g.map((r) => r.folder).join(", ")}</p></div>
        {!g[0].ownerEmail && <p className="text-xs text-orange-700">Manca l&apos;email di {g[0].owner}: mettila in «Gestione del registro», o scrivi il destinatario nella mail.</p>}
        <div className="flex flex-wrap gap-2">
          <a className="btn-primary" href={mailto(g[0].ownerEmail, m)}>{tipo === "R" ? "Apri la mail di richiesta" : "Apri il sollecito"}</a>
          {tipo === "R" && <button type="button" className="btn-secondary" disabled={attesa} onClick={() => { if (window.confirm(`Hai mandato la mail a ${g[0].owner}? Segno come richiesti ${g.length === 1 ? "un documento" : `${g.length} documenti`}.`)) fai(() => segnaRichiesti(g.map((r) => r.id))); }}>L&apos;ho mandata: segna richiesti</button>}
        </div>
      </section>
    );
  };
  return (
    <div className="flex flex-col gap-4">
      <MessaggiRapidi righe={righe} oggi={oggi} io={io} attesa={attesa} fai={fai} />
      <h2 className="border-t border-line pt-3 text-[17px] font-semibold">Mail già scritte<Guida cosa="Le mail per chiedere o sollecitare i documenti, una per persona, azienda e mese." da="Quello che si segna in questo registro." perche="Per una richiesta completa, quando il messaggio su Teams non basta." /></h2>
      <p className="text-sm text-ink-muted">Il pulsante apre la tua posta con il testo già scritto. Dopo averla mandata, segnalo qui.</p>
      <div><h2 className="mb-2 text-[17px] font-semibold">Mail di richiesta: {richieste.length}<Guida cosa="Le mail ancora da mandare. Il numero conta le mail, non i documenti." da="I documenti segnati «Da richiedere»." perche="Quando la segni mandata, esce da questo elenco." /></h2>{richieste.length ? <div className="grid gap-2 md:grid-cols-2">{richieste.map((g) => <Blocco key={g[0].id} g={g} tipo="R" />)}</div> : <p className="text-sm text-ink-muted">✓ Nessun documento da chiedere, tra quelli nel registro.</p>}</div>
      <div><h2 className="mb-2 text-[17px] font-semibold">Mail di sollecito: {solleciti.length}<Guida cosa="I documenti già chiesti e non ancora arrivati, con la nostra scadenza entro 3 giorni." da="I documenti segnati «Richiesto»." come={GUIDA_SCAD} perche="Per sollecitare in tempo, prima che il portale chiuda." /></h2>{solleciti.length ? <div className="grid gap-2 md:grid-cols-2">{solleciti.map((g) => <Blocco key={g[0].id} g={g} tipo="S" />)}</div> : <p className="text-sm text-ink-muted">✓ Nessuno da sollecitare.</p>}</div>
    </div>
  );
}

function Gestione({ template, attesa, fai, oggi, daPortale }: { template: Tpl[]; attesa: boolean; fai: (f: () => Promise<unknown>) => void; oggi: string; daPortale: string | null }) {
  const [mese, setMese] = useState(oggi.slice(0, 7));
  const [esito, setEsito] = useState<string | null>(null);
  const [json, setJson] = useState(daPortale ?? "");
  const [ante, setAnte] = useState<{ diff: Differenza[]; daCreare: DaCreare[]; ignorati: string[]; sconosciuti: string[]; lettoIl: string } | null>(null);
  const [crea, setCrea] = useState(false);
  const [errJson, setErrJson] = useState<string | null>(null);
  const [salvato, setSalvato] = useState<string | null>(null);
  const [mod, setMod] = useState<Tpl | null>(null);
  const vedi = (testo: string) => fai(async () => { setErrJson(null); setSalvato(null); const r = await anteprimaImport(testo); if ("errore" in r) { setErrJson(r.errore); setAnte(null); } else setAnte(r); });
  // dati arrivati dal segnalibro: mostro subito le differenze, senza incollare nulla. Applicare resta una scelta
  useEffect(() => { if (daPortale) { setJson(daPortale); setErrJson(null); setCrea(false); vedi(daPortale); } }, [daPortale]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-2 p-3 md:p-4">
        <h2 className="text-base font-semibold">Crea i documenti di un mese<Guida cosa="Mette nel registro tutti i documenti di un mese, con le loro scadenze." da="L'elenco dei documenti, in fondo a questa pagina." perche="Finché non ci sono, il registro non può dire cosa manca." /></h2>
        <p className="text-sm text-ink-muted">Si può premere più volte: quelli che ci sono già non cambiano.</p>
        <div className="flex flex-wrap items-center gap-2"><input type="month" className="input h-10 w-auto" value={mese} onChange={(e) => setMese(e.target.value)} aria-label="Mese di competenza" /><button type="button" className="btn-primary" disabled={attesa || !mese} onClick={() => fai(async () => { const r = await generaMeseAzione(Number(mese.slice(0, 4)), Number(mese.slice(5))); setEsito(r.create ? `✓ ${r.create === 1 ? "Un documento aggiunto" : `${r.create} documenti aggiunti`}.` : "C'erano già tutti."); })}>Crea i documenti</button>{esito && <span className="text-sm text-ok">{esito}</span>}</div>
      </section>
      <section className="card flex flex-col gap-2 p-3 md:p-4">
        <h2 className="text-base font-semibold">Il registro dice le stesse cose del portale?<Guida cosa="Le differenze tra quello che c'è sul portale e quello che è segnato qui." da="La lettura del portale che fai tu, con il preferito o incollando il testo." come="Prima vedi le differenze, poi decidi se salvarle. Non si cancella niente e non cambia chi ha caricato e quando." perche="Per trovare chi ha caricato senza segnarlo, e cosa è stato validato o respinto." /></h2>
        <p className="text-sm text-ink-muted">Con il preferito del portale i dati arrivano da soli. Se non ce l&apos;hai, incolla qui il testo letto dal portale.</p>
        {daPortale && <p className="rounded-control bg-brand-light px-3 py-2 text-sm text-brand">I dati del portale sono arrivati. Guarda le differenze e salvale.</p>}
        <textarea className="input min-h-[120px] font-mono text-xs" value={json} onChange={(e) => { setJson(e.target.value); setAnte(null); }} placeholder='{"letto_il": "2026-11-27T16:10:00", "righe": [ … ]}' aria-label="Testo letto dal portale" />
        <div><button type="button" className="btn-secondary" disabled={attesa || !json.trim()} onClick={() => vedi(json)}>Vedi le differenze</button></div>
        {salvato && <p role="status" className="text-sm text-ok">{salvato}</p>}
        {errJson && <p role="alert" className="text-sm text-red-700">{errJson}</p>}
        {ante && (
          <div className="flex flex-col gap-2 text-sm">
            <p>{ante.diff.length ? <><b>{ante.diff.length}</b> {ante.diff.length === 1 ? "differenza" : "differenze"}</> : "✓ Nessuna differenza"} con il portale letto il {ante.lettoIl.replace("T", " ")}.</p>
            {ante.daCreare.length > 0 && (
              <div className="rounded-control bg-orange-50 px-2 py-2 text-orange-900">
                <label className="flex min-h-[40px] items-center gap-2 font-semibold"><input type="checkbox" className="h-5 w-5" checked={crea} onChange={(e) => setCrea(e.target.checked)} />Aggiungi anche {ante.daCreare.length === 1 ? "il documento che nel registro manca" : `i ${ante.daCreare.length} documenti che nel registro mancano`}</label>
                <ul className="mt-1 list-disc pl-5">{ante.daCreare.map((c) => <li key={c.chi}>{c.chi} → {NOME_STATO[c.stato]}</li>)}</ul>
              </div>
            )}
            {ante.ignorati.length > 0 && <p className="text-ink-muted">Lasciati fuori, perché non li usiamo: {ante.ignorati.join("; ")}</p>}
            {ante.sconosciuti.length > 0 && <p className="rounded-control bg-orange-50 px-2 py-1 text-orange-800">Sul portale ci sono cartelle che il registro non conosce: {ante.sconosciuti.join("; ")}</p>}
            <ul className="flex flex-col gap-1">{ante.diff.map((d) => <li key={d.id} className="border-t border-line pt-1"><b>{d.chi}</b>{d.statoDopo && <>: {NOME_STATO[d.statoPrima]} → <b>{NOME_STATO[d.statoDopo]}</b>{d.motivo ? ` (${d.motivo})` : ""}</>}{d.scadenzaDopo && <> · scadenza {it(d.scadenzaPrima) || "—"} → <b>{it(d.scadenzaDopo)}</b></>}{d.avviso && <div className="text-orange-800">{d.avviso}</div>}</li>)}</ul>
            {(ante.diff.some((d) => d.statoDopo || d.scadenzaDopo) || (crea && ante.daCreare.length > 0)) && <div><button type="button" className="btn-primary" disabled={attesa} onClick={() => fai(async () => { const r = await applicaImport(json, crea); if ("errore" in r) return r; setAnte(null); setJson(""); setCrea(false); setSalvato(`Salvato ✓ Documenti cambiati: ${r.applicate}${r.create ? `, aggiunti: ${r.create}` : ""}.`); })}>Salva le differenze</button></div>}
          </div>
        )}
      </section>
      <section className="card flex flex-col gap-2 p-3 md:p-4">
        <h2 className="text-base font-semibold">Elenco dei documenti<Guida cosa="Tutte le cartelle del portale: chi manda il documento, la sua email e quando scade." da="L'elenco letto dal portale, corretto qui." perche="Da qui nascono i documenti di ogni mese, i messaggi e le mail." /></h2>
        <p className="text-sm text-ink-muted">Le modifiche valgono per i mesi creati da adesso in poi. Per la scadenza di un documento solo, apri la sua scheda.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1 pr-3 font-normal">Cartella del portale</th><th className="py-1 pr-3 font-normal">Lo manda</th><th className="py-1 pr-3 font-normal">Email</th><th className="py-1 pr-3 font-normal">Scadenza</th><th className="py-1 pr-3 font-normal">Lo usiamo</th><th /></tr></thead>
            <tbody>{template.map((t) => <tr key={t.id} className="border-t border-line"><td className="py-1 pr-3">{t.folder}<div className="text-xs text-ink-muted">{t.entita} · {t.area}</div></td><td className="py-1 pr-3">{t.owner}</td><td className="py-1 pr-3 break-all">{t.ownerEmail || <span className="text-orange-700">manca</span>}</td><td className="py-1 pr-3">{NOME_REGOLA[t.regolaScadenza as Regola] ?? t.regolaScadenza}{t.mesiAttivi && <div className="text-xs text-ink-muted">mesi {t.mesiAttivi}</div>}</td><td className="py-1 pr-3">{t.usato ? "sì" : "no"}</td><td className="py-1"><button type="button" className="btn-secondary px-2 py-1 text-xs" onClick={() => setMod(t)}>Modifica</button></td></tr>)}</tbody>
          </table>
        </div>
      </section>
      {mod && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-0 md:items-center md:p-4" role="dialog" aria-modal="true" aria-label={`Modifica ${mod.folder}`}>
          <form className="flex max-h-[90vh] w-full max-w-lg flex-col gap-2 overflow-y-auto rounded-t-2xl bg-surface-raised p-4 md:rounded-2xl" onSubmit={(e) => { e.preventDefault(); const m = mod; fai(async () => { await salvaTemplate(m); setMod(null); }); }}>
            <h3 className="font-semibold">{mod.folder} <span className="text-xs font-normal text-ink-muted">{mod.entita} · {mod.area}</span></h3>
            {([["documento", "Cosa caricare"], ["formato", "Formato"], ["nomeFileStandard", "Come si chiama il file di solito"], ["owner", "Chi lo manda"], ["ownerEmail", "Email"], ["mesiAttivi", "In quali mesi (per esempio 1,4,7,10; vuoto = tutti)"]] as [keyof Tpl, string][]).map(([k, n]) => <label key={k} className="flex flex-col gap-1 text-sm">{n}<input className="input h-10" value={String(mod[k])} onChange={(e) => setMod({ ...mod, [k]: e.target.value })} /></label>)}
            <label className="flex flex-col gap-1 text-sm">Quando scade<select className="input h-10" value={mod.regolaScadenza} onChange={(e) => setMod({ ...mod, regolaScadenza: e.target.value })}>{REGOLE.map((r) => <option key={r} value={r}>{NOME_REGOLA[r]}</option>)}</select></label>
            <label className="flex min-h-[40px] items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={mod.usato} onChange={(e) => setMod({ ...mod, usato: e.target.checked })} />Lo usiamo</label>
            <div className="mt-1 flex gap-2"><button className="btn-primary" disabled={attesa}>Salva il documento</button><button type="button" className="btn-secondary" onClick={() => setMod(null)}>Annulla</button></div>
          </form>
        </div>
      )}

    </div>
  );
}

