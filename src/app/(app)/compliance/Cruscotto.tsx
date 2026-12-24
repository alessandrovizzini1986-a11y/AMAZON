"use client";

import Link from "next/link";
import { Guida } from "@/components/Guida";
import type { RigaVista } from "@/lib/compliance/dati";
import { giorniA, it, MESI, nomeMese } from "@/domain/compliance/scadenze";
import { mesiDaCreare, nasceScaduto, passiDelMese, type MeseRegistro, type Passo } from "@/domain/compliance/registro";
import { colorePortale, mia, puoSpuntare, type ColorePortale } from "@/domain/compliance/stato";
import { nomeEntita } from "@/domain/compliance/mail";

// gli stessi colori del portale Compliance Tool
const TINTA: Record<ColorePortale, string> = { ROSSO: "#ef9a9a", GIALLO: "#ffe082", VERDE: "#a5d6a7", VERDE_PIENO: "#22b033", GRIGIO: "#d5dbe3" };
type Gruppo = "MANCA" | "ATTESA" | "FATTO";
const gruppo = (r: RigaVista): Gruppo => { const c = colorePortale(r.stato, r.workflow); return c === "ROSSO" ? "MANCA" : c === "GIALLO" ? "ATTESA" : "FATTO"; };
const COLONNA: Record<Gruppo, { titolo: string; sotto: string; tinta: string; testo: string; guida: { cosa: string; da: string; come?: string; perche?: string } }> = {
  MANCA: { titolo: "Manca", sotto: "non caricato o respinto", tinta: "#ef9a9a", testo: "#9b1c1c", guida: { cosa: "I documenti del mese scelto che sul portale non ci sono ancora, o che Amazon ha respinto.", da: "Il registro Compliance del sito. Il sito non si collega al portale: si segna chi ha caricato cosa.", come: "Sono le righe non ancora segnate come caricate (da richiedere, richieste, ricevute) e quelle respinte. L'etichetta dice quanto manca alla chiusura del portale.", perche: "È il lavoro da fare: ogni riga dice a chi tocca e quanto tempo resta." } },
  ATTESA: { titolo: "In validazione", sotto: "caricato, Amazon controlla", tinta: "#ffe082", testo: "#7a5b00", guida: { cosa: "I documenti del mese scelto già caricati sul portale, che Amazon deve ancora controllare.", da: "Il registro Compliance del sito. Il sito non si collega al portale: si segna chi ha caricato cosa.", come: "Sono le righe segnate come caricate nei folder dove è prevista la validazione.", perche: "Non c'è niente da fare, solo da aspettare: se Amazon respinge, la riga torna tra quelle che mancano." } },
  FATTO: { titolo: "A posto", sotto: "validato o caricato senza controllo", tinta: "#a5d6a7", testo: "#1b6b2a", guida: { cosa: "I documenti del mese scelto che sono a posto.", da: "Il registro Compliance del sito. Il sito non si collega al portale: si segna chi ha caricato cosa.", come: "Sono le righe validate da Amazon, più quelle caricate nei folder dove non è prevista la validazione.", perche: "Per vedere cosa è chiuso e non pensarci più." } },
};

/** Quanto manca, in una pastiglia: più è vicino, più è forte. */
function Tempo({ data, oggi }: { data: string | null; oggi: string }) {
  if (!data) return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">senza scadenza</span>;
  const g = giorniA(data, oggi);
  const [t, c] = g < 0 ? [`scaduto il ${it(data).slice(0, 5)}`, "bg-black text-white"] : g === 0 ? ["chiude OGGI", "bg-red-600 text-white"] : g === 1 ? ["chiude domani", "bg-red-600 text-white"] : g <= 7 ? [`${g} giorni`, "bg-orange-500 text-white"] : [`${g} giorni`, "bg-slate-200 text-slate-700"];
  return <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${c}`}>{t}</span>;
}

/** L'anello di un mese: la parte blu è la quota di folder non più rossi, come sul portale. */
function Anello({ pct, sigla, grande, vuoto, onClick }: { pct: number; sigla: string; grande: boolean; vuoto: boolean; onClick: () => void }) {
  const d = grande ? 92 : 58, sp = grande ? 11 : 7, r = (d - sp) / 2, c = 2 * Math.PI * r;
  return (
    <button type="button" onClick={onClick} disabled={vuoto} aria-label={`${sigla}: ${vuoto ? "nessuna riga" : `${pct}% caricato`}`} aria-pressed={grande} className="relative shrink-0 rounded-full disabled:opacity-35" style={{ width: d, height: d }}>
      <svg width={d} height={d} className="-rotate-90" aria-hidden>
        <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke="#d9dce0" strokeWidth={sp} />
        {!vuoto && <circle cx={d / 2} cy={d / 2} r={r} fill="none" stroke={pct === 100 ? "#22b033" : "#3498db"} strokeWidth={sp} strokeLinecap="round" strokeDasharray={`${(c * pct) / 100} ${c}`} />}
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className={`font-semibold text-[#6b7178] ${grande ? "text-base" : "text-xs"}`}>{sigla}</span>
        {grande && !vuoto && <span className="mt-0.5 text-xs text-[#6b7178]">{pct}%</span>}
      </span>
    </button>
  );
}

function Voce({ r, oggi, io, attesa, spunta }: { r: RigaVista; oggi: string; io: { nome: string; cognome: string }; attesa: boolean; spunta: (r: RigaVista) => void }) {
  const g = gruppo(r), tua = mia(r.owner, io);
  return (
    <li className="flex items-stretch overflow-hidden rounded-control border border-[#e3e6ea] bg-white">
      <span className="w-2 shrink-0" style={{ background: TINTA[colorePortale(r.stato, r.workflow)] }} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-1 px-3 py-2">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/compliance/riga/${r.id}`} className="min-w-0 break-words text-sm font-semibold text-ink hover:underline">{r.area === "Fiscale" ? "Fiscale · " : ""}{r.folder}</Link>
          {g === "MANCA" && <Tempo data={r.scadenzaPortale} oggi={oggi} />}
        </div>
        {g === "MANCA" && <div className="text-xs text-ink-muted">{tua ? <b className="text-orange-700">Tocca a te</b> : <>Lo manda <b>{r.owner}</b></>}{r.stato === "RICEVUTO" ? " · ricevuto, da caricare" : r.stato === "RICHIESTO" ? " · già richiesto" : ""}</div>}
        {r.stato === "RESPINTO" && <div className="rounded bg-red-50 px-2 py-1 text-xs text-red-800"><b>Respinto:</b> {r.motivoRifiuto || "senza motivo scritto"}</div>}
        {g === "ATTESA" && r.caricatoDa && <div className="text-xs text-ink-muted">caricato da {r.caricatoDa}</div>}
        {g === "MANCA" && puoSpuntare(r.stato) && <div><button type="button" className="text-xs font-semibold text-brand underline" disabled={attesa} onClick={() => spunta(r)}>L&apos;ho caricato sul portale</button></div>}
      </div>
    </li>
  );
}

/**
 * La pagina di partenza del registro: prima le urgenze di tutti i mesi, poi per ogni entità gli anelli dei mesi
 * (come sul portale) e il mese scelto diviso in tre colonne — manca, in validazione, a posto.
 */
export function Cruscotto({ righe, oggi, meseSel, setMeseSel, entita, io, attesa, spunta, gestisce, apri, crea }: { righe: RigaVista[]; oggi: string; meseSel: string; setMeseSel: (m: string) => void; entita: "TUTTE" | "PS" | "ADECCO"; io: { nome: string; cognome: string }; attesa: boolean; spunta: (r: RigaVista) => void; gestisce: boolean; apri: (v: "GESTIONE" | "MAIL" | "SMISTA") => void; crea: (m: MeseRegistro) => void }) {
  const anno = Number(meseSel.slice(0, 4)), mese = Number(meseSel.slice(5));
  const vive = righe.filter((r) => r.usato && r.stato !== "NON_APPLICABILE" && (entita === "TUTTE" || r.entita === entita));
  const urgenti = vive.filter((r) => gruppo(r) === "MANCA" && (r.stato === "RESPINTO" || (r.scadenzaPortale !== null && giorniA(r.scadenzaPortale, oggi) <= 3))).sort((a, b) => (a.scadenzaPortale ?? "9999").localeCompare(b.scadenzaPortale ?? "9999"));
  const urgente = (r: RigaVista) => (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-control bg-red-50 px-3 py-2">
                  <div className="min-w-0"><Link href={`/compliance/riga/${r.id}`} className="block break-words text-sm hover:underline"><span className="font-semibold">{r.folder}</span><span className="block text-xs text-ink-muted">{r.entita === "PS" ? "Prof. Solutions" : "Adecco"} · {MESI[r.mese - 1].toLowerCase()} · {mia(r.owner, io) ? "tocca a te" : r.owner}{r.stato === "RESPINTO" ? " · RESPINTO" : ""}</span></Link>
                    {puoSpuntare(r.stato) && <button type="button" className="min-h-[32px] text-left text-xs font-semibold text-brand underline" disabled={attesa} onClick={() => spunta(r)}>L&apos;ho caricato sul portale</button>}</div>
                  <Tempo data={r.scadenzaPortale} oggi={oggi} />
                </li>
  );
  const quali = (["PS", "ADECCO"] as const).filter((e) => entita === "TUTTE" || entita === e);
  const mancanti = mesiDaCreare(righe, oggi), nomi = mancanti.map((m) => nomeMese(m.anno, m.mese).toLowerCase());
  const passi = passiDelMese(vive.filter((r) => r.anno === anno && r.mese === mese), gestisce);
  const portaA: Record<Passo["id"], "GESTIONE" | "MAIL" | "SMISTA" | null> = { crea: "GESTIONE", chiedi: "MAIL", nome: "SMISTA", carica: null, controlla: null };
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {mancanti.length > 0 && (
        <section className="card flex flex-col gap-2 border-2 border-amber-400 p-3 md:p-4">
          <h2 className="text-base font-semibold">I documenti di {nomi.length > 1 ? `${nomi.slice(0, -1).join(", ")} e ${nomi.at(-1)}` : nomi[0]} non sono ancora nel registro<Guida cosa="I mesi già finiti per cui nel registro non c'è neanche una riga." da="Il registro Compliance del sito." come="Le righe di un mese nascono quando chi gestisce il registro preme il pulsante. Si guardano i mesi dal secondo del registro fino all'ultimo finito." perche="Finché le righe non ci sono il registro non può dire cosa manca di quel mese." /></h2>
          <p className="text-sm">Finché non ci sono, qui non si vede cosa manca di {mancanti.length > 1 ? "quei mesi" : "quel mese"}.{gestisce ? "" : " Chiedi a chi gestisce il registro di crearle."}{urgenti.length === 0 ? " Per gli altri mesi non c'è niente di respinto e niente che chiude nei prossimi 3 giorni." : ""}</p>
          {gestisce && <div className="flex flex-wrap gap-2">{mancanti.map((m, i) => <button key={nomi[i]} type="button" className="btn-primary min-h-[44px]" disabled={attesa} onClick={() => crea(m)}>Crea le righe di {nomi[i]}</button>)}</div>}
          {gestisce && mancanti.some((m) => nasceScaduto(m, oggi)) && <p className="text-xs text-ink-muted">Attenzione: i documenti che il portale ha già chiuso nascono scaduti e finiscono subito tra le urgenze. Se li avete già caricati, segnateli.</p>}
        </section>
      )}
      {(urgenti.length > 0 || mancanti.length === 0) && <section className={`card flex flex-col gap-2 p-3 md:p-4 ${urgenti.length ? "border-2 border-red-300" : "bg-ok-soft"}`}>
        {urgenti.length === 0 ? <p className="text-sm font-semibold text-ok">✓ Nessuna urgenza: niente di respinto e niente che chiude nei prossimi 3 giorni.</p> : (
          <>
            <h2 className="text-base font-semibold text-red-800">Urgenze: {urgenti.length} {urgenti.length === 1 ? "documento" : "documenti"} da sistemare subito<Guida cosa="I documenti che non possono aspettare, di qualsiasi mese." da="Il registro Compliance del sito. Il sito non si collega al portale: si segna chi ha caricato cosa." come="Entrano i documenti respinti da Amazon e quelli non ancora caricati che sono già scaduti o che il portale chiude entro 3 giorni. Prima quelli con la scadenza più vicina." perche="Alla scadenza il portale chiude il folder e non lo riapre: questi vanno fatti per primi." /></h2>
            <p className="text-xs text-ink-muted">Respinti da Amazon, già scaduti o in chiusura entro 3 giorni, di qualsiasi mese.</p>
            <ul className="grid gap-1.5 md:grid-cols-2 xl:grid-cols-3">{urgenti.slice(0, 9).map(urgente)}</ul>
            {urgenti.length > 9 && <details className="text-sm"><summary className="min-h-[36px] cursor-pointer py-1 font-semibold text-brand">Mostra le altre {urgenti.length - 9}</summary><ul className="mt-1 grid gap-1.5 md:grid-cols-2 xl:grid-cols-3">{urgenti.slice(9).map(urgente)}</ul></details>}
          </>
        )}
      </section>}

      <section className="card p-3 md:p-4">
        <h2 className="text-base font-semibold">A che punto siamo con {nomeMese(anno, mese).toLowerCase()}<Guida cosa="I passi del lavoro di ogni mese, in fila, con quello che manca a ognuno." da="Il registro Compliance del sito: gli stati dei documenti del mese scelto." come="Il segno ✓ c'è quando a quel passo non resta più niente. Tocca un passo per andare dove si fa." perche="Per sapere da dove ripartire senza cercare tra le viste." /></h2>
        <ol className="mt-2 flex flex-wrap gap-2">
          {passi.map((p, i) => {
            const vista = portaA[p.id], classe = `flex h-full w-full flex-col rounded-control border px-3 py-2 text-left hover:border-brand ${p.fatto ? "border-line bg-ok-soft" : "border-[#d5dbe3] bg-surface-raised"}`;
            const dentro = <><span className="text-sm font-semibold">{p.fatto ? "✓" : `${i + 1}.`} {p.nome}</span><span className="text-xs text-ink-muted">{p.conto}</span></>;
            return <li key={p.id} className="min-w-0 flex-[1_1_150px]">{vista ? <button type="button" className={classe} onClick={() => apri(vista)}>{dentro}</button> : <a className={classe} href="#mese-scelto">{dentro}</a>}</li>;
          })}
        </ol>
      </section>

      <div id="mese-scelto" className="flex min-w-0 scroll-mt-28 flex-col gap-4">
      {quali.map((e) => {
        const sue = vive.filter((r) => r.entita === e && r.anno === anno);
        const delMese = sue.filter((r) => r.mese === mese).sort((a, b) => (a.scadenzaPortale ?? "9999").localeCompare(b.scadenzaPortale ?? "9999") || a.ordine - b.ordine);
        const per = (g: Gruppo) => delMese.filter((r) => gruppo(r) === g);
        return (
          <section key={e} className="card flex min-w-0 flex-col gap-3 overflow-hidden p-3 md:p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-lg font-semibold">{nomeEntita(e)}<Guida cosa="Per questa azienda: un anello per ogni mese dell'anno e, sotto, i documenti del mese scelto divisi in tre colonne." da="Il registro Compliance del sito. Il sito non si collega al portale: si segna chi ha caricato cosa." come="L'anello è la quota di documenti del mese che non sono più tra quelli che mancano: diventa verde al 100%. Conta anche i documenti caricati che Amazon deve ancora validare: per questo può essere più alta della percentuale «Chiuse» della vista del mese, che conta solo le righe validate (o caricate dove Amazon non valida). La barra colorata conta i documenti del mese scelto per colonna. Non contano i folder non usati o non applicabili." perche="Ha gli stessi colori del portale: vedi subito in quale mese e in quale folder manca qualcosa." /></h2>
              <span className="text-sm text-ink-muted">{MESI[mese - 1]} {anno}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pb-1 md:gap-2.5">
              {MESI.map((n, i) => { const m = sue.filter((r) => r.mese === i + 1); return <Anello key={n} sigla={n.slice(0, 3).toUpperCase()} grande={i + 1 === mese} vuoto={m.length === 0} pct={m.length ? Math.round((m.filter((r) => gruppo(r) !== "MANCA").length / m.length) * 100) : 0} onClick={() => setMeseSel(`${anno}-${String(i + 1).padStart(2, "0")}`)} />; })}
            </div>
            {delMese.length === 0 ? <p className="text-sm text-ink-muted">Nel registro non ci sono righe di {MESI[mese - 1].toLowerCase()} per questa entità.</p> : (
              <>
                <div className="flex h-7 overflow-hidden rounded-full text-xs font-semibold" role="img" aria-label={`Manca ${per("MANCA").length}, in validazione ${per("ATTESA").length}, a posto ${per("FATTO").length}`}>
                  {(["MANCA", "ATTESA", "FATTO"] as Gruppo[]).map((g) => per(g).length > 0 && <div key={g} className="flex items-center justify-center" style={{ background: COLONNA[g].tinta, color: COLONNA[g].testo, width: `${(per(g).length / delMese.length) * 100}%` }}>{per(g).length}</div>)}
                </div>
                <div className="grid gap-3 lg:grid-cols-3">
                  {(["MANCA", "ATTESA", "FATTO"] as Gruppo[]).map((g) => (
                    <div key={g} className="flex min-w-0 flex-col gap-1.5">
                      <h3 className="flex items-baseline gap-2 border-b-4 pb-1" style={{ borderColor: COLONNA[g].tinta }}><span className="text-sm font-semibold" style={{ color: COLONNA[g].testo }}>{COLONNA[g].titolo} ({per(g).length})<Guida {...COLONNA[g].guida} /></span><span className="text-xs text-ink-muted">{COLONNA[g].sotto}</span></h3>
                      {per(g).length === 0 ? <p className="py-2 text-sm text-ink-faint">{g === "MANCA" ? "✓ niente" : "—"}</p> : g === "FATTO" ? (
                        <ul className="flex flex-wrap gap-1.5">{per(g).map((r) => <li key={r.id}><Link href={`/compliance/riga/${r.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-[#e3e6ea] bg-white px-2.5 py-1 text-xs hover:underline"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: TINTA[colorePortale(r.stato, r.workflow)] }} aria-hidden />{r.folder}</Link></li>)}</ul>
                      ) : <ul className="flex flex-col gap-1.5">{per(g).map((r) => <Voce key={r.id} r={r} oggi={oggi} io={io} attesa={attesa} spunta={spunta} />)}</ul>}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        );
      })}
      </div>
    </div>
  );
}
