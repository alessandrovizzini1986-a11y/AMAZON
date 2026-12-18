"use client";

import { Aggiornato } from "@/components/Aggiornato";
import { avvisa, conAnnulla } from "@/lib/avvisi";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { Guida } from "@/components/Guida";
import { fogliDiFile } from "@/lib/telepass/ztl";
import {
  andamento, avvisiForm, chiave, giacenze, leggiForm, leggiOrdineIncollato, pezziOrdine, quantitaOrdine, somma, totaleOrdine,
  NOME_PRODOTTO, NUMERI_SCARPE, PRODOTTI, STATION_DPI, TAGLIE_VESTIARIO, VESTIARIO,
  type Inventario, type Ordine, type Prodotto, type Quantita,
} from "@/domain/dpi/dpi";
import { caricaForm, creaOrdine, statoOrdine } from "./actions";

const data = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "—");
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const n = (x: number) => (x ? x.toLocaleString("it-IT") : "·");
const COLONNE: Prodotto[] = ["SCARPE", "GILET", "GUANTI", "PANTALONE", "MAGLIETTA", "FELPA", "GIACCA", "CAPPELLO"];
const STATO: Record<string, string> = { RICHIESTO: "Richiesto", CONFERMATO: "Confermato", ARRIVATO: "Arrivato", ANNULLATO: "Annullato" };
const piu = (...qs: Quantita[]) => { const o: Quantita = {}; for (const q of qs) for (const [k, v] of Object.entries(q)) o[k] = (o[k] ?? 0) + v; return o; };

export function DpiClient({ inventari, ordini, oggi }: { inventari: Inventario[]; ordini: Ordine[]; oggi: string }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState("");
  const [sel, setSel] = useState<string>("RETE");
  const g = useMemo(() => giacenze(inventari, ordini, oggi), [inventari, ordini, oggi]);
  const avvisi = useMemo(() => avvisiForm(inventari, oggi), [inventari, oggi]);
  const amazon = g.filter((x) => x.station !== "GLS");
  const mesi = useMemo(() => Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(Number(oggi.slice(0, 4)), Number(oggi.slice(5, 7)) - 1 - (11 - i), 1)); return d.toISOString().slice(0, 7); }), [oggi]);
  const storia = useMemo(() => andamento(inventari, STATION_DPI.filter((s) => s !== "GLS"), mesi), [inventari, mesi]);

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg("");
    try {
      const letto = leggiForm(await fogliDiFile(f));
      if (!letto?.inventari.length) { setMsg(`${f.name}: non trovo il foglio delle risposte del form (servono le colonne Id, DS, Data e Gilet).`); return; }
      const r = await caricaForm({ nomeFile: f.name, inventari: letto.inventari as Parameters<typeof caricaForm>[0]["inventari"] });
      avvisa(r.nuovi ? `${r.nuovi} form nuovi salvati` : "Nessun form nuovo: erano già tutti salvati", { tipo: r.nuovi ? "ok" : "info" });
      setMsg(`${f.name}: ${r.totale} form letti dal foglio "${letto.foglio}", ${r.nuovi} nuovi.${letto.scartate.length ? ` Scartati: ${letto.scartate.join("; ")}.` : ""}`);
      router.refresh();
    } catch (x) { setMsg(x instanceof Error ? x.message : String(x)); } finally { setLavoro(false); }
  };

  // quantità mostrate nel dettaglio: una station, oppure tutta la rete Amazon
  const vista = sel === "RETE" ? amazon : g.filter((x) => x.station === sel);
  const contato = piu(...vista.map((x) => x.contato)), dopo = piu(...vista.map((x) => x.arrivatoDopo)), arrivo = piu(...vista.map((x) => x.inArrivo));
  const taglie = TAGLIE_VESTIARIO.filter((t) => t !== "XS" || [...VESTIARIO, "CAPPELLO"].some((p) => (contato[chiave(p, t)] ?? 0) + (dopo[chiave(p, t)] ?? 0) + (arrivo[chiave(p, t)] ?? 0) > 0));
  // ultimo grande ordine arrivato per Amazon: quanto ne resta in giro
  const scorta = ordini.find((o) => o.stato === "ARRIVATO" && o.destinazione !== "GLS" && pezziOrdine(o) >= 200) ?? null;
  const rete = piu(...amazon.map((x) => piu(x.contato, x.arrivatoDopo)));

  return (
    <div className="flex flex-col gap-6">
      <Dropzone compatta riservato titolo="Trascina qui l'export del form di inventario" accept=".xlsx" lavoro={lavoro} onFiles={carica} aiuto="dpi.form"
        testo={<>Inventario_DPI_e_DIVISE.xlsx, scaricato da Microsoft Forms. Il sito legge solo il foglio delle risposte e aggiunge i form nuovi: puoi ricaricare lo stesso file ogni mese. Salvati: {inventari.length} form{inventari.length ? <>, l&apos;ultimo compilato <Aggiornato il={[...inventari].sort((a, b) => a.compilatoIl.localeCompare(b.compilatoIl)).pop()!.compilatoIl} prefisso="" vecchioDopo={35} /></> : null}.</>} />
      {msg && <p className="rounded-control bg-brand-light px-4 py-3 text-sm">{msg}</p>}

      {avvisi.length > 0 && (
        <section className="card border-warn p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Da guardare nei form<Guida cosa="Le station il cui inventario è poco affidabile, con il motivo." da="Il form di inventario compilato dalle station: l'export di Microsoft Forms caricato in questa pagina." come="Il sito segnala: nessun form; ultimo form più vecchio di 35 giorni; divise identiche negli ultimi 3 form o più; lo stesso numero su tutte le taglie; divise scese a zero di colpo; due form nello stesso giorno." perche="La giacenza vale quanto il conteggio: questi form vanno fatti rifare o chiariti prima di ordinare." /></h2>
          <p className="mb-3 text-sm text-ink-muted">La giacenza vale quanto il conteggio: questi form vanno fatti rifare o chiariti con la station.</p>
          <ul className="flex flex-col gap-1 text-sm">{avvisi.map((a, i) => <li key={i}><b>{a.station}</b>: {a.testo}</li>)}</ul>
        </section>
      )}

      <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Giacenze per station<Guida cosa="Per ogni station, quanti pezzi ha di ogni prodotto, la data dell'ultimo form e i pezzi in arrivo." da="Il form di inventario compilato dalle station e gli ordini segnati in fondo a questa pagina." come="Il numero è quello contato nell'ultimo form. Il «+» verde sono i pezzi di ordini arrivati dopo quel form. «In arrivo» sono gli ordini richiesti o confermati. La data è in giallo se il form ha più di 35 giorni. L'ultima riga somma le 7 station Amazon." perche="Per vedere cosa c'è e cosa sta arrivando prima di fare un ordine." /></h2>
        <p className="mb-3 text-sm text-ink-muted">Pezzi contati nell&apos;ultimo form. <b>+</b> = arrivati con un ordine dopo quel form. <span className="text-brand">In arrivo</span> = ordini richiesti o confermati. Tocca una station per vedere le taglie.</p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th>Ultimo form</th><th>Compilato da</th>{COLONNE.map((p) => <th key={p} className="text-right">{NOME_PRODOTTO[p]}</th>)}<th className="text-right">In arrivo</th></tr></thead>
            <tbody>
              {g.map((x) => (
                <tr key={x.station} className={`cursor-pointer ${sel === x.station ? "bg-brand-light" : ""}`} onClick={() => setSel(x.station)}>
                  <td className="font-semibold">{x.station}</td>
                  <td className={x.giorni !== null && x.giorni > 35 ? "font-semibold text-warn" : ""}>{x.ultimo ? `${data(x.ultimo.data)} (${x.giorni} gg)` : "mai"}</td>
                  <td className="text-ink-muted">{x.ultimo?.compilatoDa ?? ""}</td>
                  {COLONNE.map((p) => <td key={p} className="text-right font-mono">{n(somma(x.contato, p))}{somma(x.arrivatoDopo, p) ? <span className="text-ok"> +{somma(x.arrivatoDopo, p)}</span> : ""}</td>)}
                  <td className="text-right font-mono text-brand">{n(somma(x.inArrivo))}</td>
                </tr>
              ))}
              <tr className={`cursor-pointer font-semibold ${sel === "RETE" ? "bg-brand-light" : ""}`} onClick={() => setSel("RETE")}>
                <td>Amazon (7 station)</td><td /><td />
                {COLONNE.map((p) => <td key={p} className="text-right font-mono">{n(amazon.reduce((a, x) => a + somma(x.contato, p) + somma(x.arrivatoDopo, p), 0))}</td>)}
                <td className="text-right font-mono text-brand">{n(amazon.reduce((a, x) => a + somma(x.inArrivo), 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="card p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-auto text-[19px] font-semibold">Taglie: {sel === "RETE" ? "tutta Amazon" : sel}<Guida cosa="La giacenza divisa per taglia (divise) e per numero (scarpe), per la station scelta o per tutta Amazon." da="Il form di inventario compilato dalle station e gli ordini segnati in fondo a questa pagina." come="Ogni numero è il contato nell'ultimo form più gli ordini arrivati dopo. In blu, accanto, i pezzi in arrivo. Per tutta Amazon si sommano le 7 station." perche="Un ordine si fa per taglia: qui vedi quali taglie mancano davvero." /></h2>
          <select className="input h-10 w-auto" value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Station">
            <option value="RETE">Tutta Amazon</option>{STATION_DPI.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Divise</th>{taglie.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">TU</th><th className="text-right">Totale</th><th className="text-right">In arrivo</th></tr></thead>
            <tbody>
              {[...VESTIARIO, "CAPPELLO" as Prodotto].filter((p) => p !== "CAPPELLO" || somma(piu(contato, dopo, arrivo), p) > 0).map((p) => (
                <tr key={p}>
                  <td className="font-semibold">{NOME_PRODOTTO[p]}</td>
                  {[...taglie, "TU"].map((t) => { const k = chiave(p, t); return <td key={t} className="text-right font-mono">{n((contato[k] ?? 0) + (dopo[k] ?? 0))}{arrivo[k] ? <span className="text-brand"> +{arrivo[k]}</span> : ""}</td>; })}
                  <td className="text-right font-mono font-semibold">{n(somma(contato, p) + somma(dopo, p))}</td>
                  <td className="text-right font-mono text-brand">{n(somma(arrivo, p))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Scarpe</th>{NUMERI_SCARPE.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">Totale</th></tr></thead>
            <tbody><tr><td className="font-semibold">Paia</td>{NUMERI_SCARPE.map((t) => <td key={t} className="text-right font-mono">{n((contato[chiave("SCARPE", t)] ?? 0) + (dopo[chiave("SCARPE", t)] ?? 0))}</td>)}<td className="text-right font-mono font-semibold">{n(somma(contato, "SCARPE") + somma(dopo, "SCARPE"))}</td></tr></tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-ink-muted">Gilet: <b>{n(somma(contato, "GILET") + somma(dopo, "GILET"))}</b> · Guanti: <b>{n(somma(contato, "GUANTI") + somma(dopo, "GUANTI"))}</b>. In blu, accanto al numero, i pezzi in arrivo.</p>
      </section>

      {scorta && (
        <section className="card p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">La scorta dell&apos;ultimo ordine grande: quanta ne resta<Guida cosa="L'ultimo ordine grande arrivato per Amazon, taglia per taglia: quanto era stato ordinato, quanto c'è oggi in giacenza e quanto è uscito." da="Gli ordini segnati in questa pagina e l'ultimo form di inventario delle 7 station Amazon." come="Si prende l'ordine arrivato più recente con almeno 200 pezzi. «In giacenza oggi» è la somma delle 7 station. «Usciti» = ordinati meno giacenza: è una stima per difetto, perché nelle station c'erano già pezzi prima dell'ordine." perche="È la prima cosa da guardare prima di fare un'altra scorta." /></h2>
          <p className="mb-3 text-sm text-ink-muted">Ordine {scorta.numero || "senza numero"} del {data(scorta.data)}{scorta.fornitore ? ` (${scorta.fornitore})` : ""}, arrivato il {data(scorta.arrivatoIl)}: {pezziOrdine(scorta).toLocaleString("it-IT")} pezzi. Confronto con quello che le 7 station Amazon hanno contato nell&apos;ultimo form. È la prima cosa da guardare prima di fare un&apos;altra scorta.</p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Prodotto</th><th /> {TAGLIE_VESTIARIO.slice(1).map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">Totale</th></tr></thead>
              <tbody>
                {VESTIARIO.filter((p) => somma(quantitaOrdine(scorta), p) > 0).flatMap((p) => {
                  const q = quantitaOrdine(scorta);
                  const riga = (nome: string, f: (t: string) => number, cls = "") => <tr key={p + nome} className={cls}><td className="font-semibold">{nome === "Ordinati" ? NOME_PRODOTTO[p] : ""}</td><td className="text-ink-muted">{nome}</td>{TAGLIE_VESTIARIO.slice(1).map((t) => <td key={t} className="text-right font-mono">{n(f(t))}</td>)}<td className="text-right font-mono font-semibold">{n(TAGLIE_VESTIARIO.slice(1).reduce((a, t) => a + f(t), 0))}</td></tr>;
                  return [
                    riga("Ordinati", (t) => q[chiave(p, t)] ?? 0),
                    riga("In giacenza oggi", (t) => rete[chiave(p, t)] ?? 0),
                    riga("Usciti", (t) => Math.max(0, (q[chiave(p, t)] ?? 0) - (rete[chiave(p, t)] ?? 0)), "text-ink-muted"),
                  ];
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-faint">«Usciti» è ordinati meno giacenza: è una stima per difetto, perché nelle station c&apos;erano già pezzi prima dell&apos;ordine.</p>
        </section>
      )}

      <section className="card p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Andamento della rete Amazon<Guida cosa="Quanti pezzi avevano in tutto le station Amazon alla fine di ognuno degli ultimi 12 mesi, prodotto per prodotto." da="Il form di inventario compilato dalle station: l'export di Microsoft Forms caricato in questa pagina." come="Per ogni mese si somma l'ultimo form di ogni station compilato entro la fine di quel mese. La colonna «Station» dice quante station avevano un form." perche="Un numero che sale senza un ordine, o che non scende mai, è un form da ricontrollare." /></h2>
        <p className="mb-3 text-sm text-ink-muted">Pezzi a fine mese, sommando l&apos;ultimo form di ogni station fino a quel giorno. Un numero che sale senza un ordine, o che non scende mai, è un form da ricontrollare.</p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Mese</th><th className="text-right">Station</th>{COLONNE.slice(0, 7).map((p) => <th key={p} className="text-right">{NOME_PRODOTTO[p]}</th>)}</tr></thead>
            <tbody>{storia.filter((s) => s.station > 0).map((s) => <tr key={s.mese}><td>{s.mese.slice(5)}/{s.mese.slice(0, 4)}</td><td className="text-right font-mono">{s.station}</td>{COLONNE.slice(0, 7).map((p) => <td key={p} className="text-right font-mono">{n(s.totali[p])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>

      <Ordini ordini={ordini} oggi={oggi} onFatto={() => router.refresh()} />
    </div>
  );
}

function Ordini({ ordini, oggi, onFatto }: { ordini: Ordine[]; oggi: string; onFatto: () => void }) {
  const [aperto, setAperto] = useState<string | null>(null);
  const [nuovo, setNuovo] = useState(false);
  const [testo, setTesto] = useState("");
  const [f, setF] = useState({ numero: "", data: oggi, destinazione: "GLS", fornitore: "", note: "" });
  const [err, setErr] = useState("");
  const letto = useMemo(() => leggiOrdineIncollato(testo), [testo]);
  const salva = async () => {
    setErr("");
    try {
      await creaOrdine({ ...f, numero: f.numero || letto.numero, destinazione: f.destinazione as (typeof STATION_DPI)[number], righe: letto.righe });
      setNuovo(false); setTesto(""); onFatto(); avvisa("Ordine salvato");
    } catch (x) { setErr(x instanceof Error ? x.message : String(x)); }
  };
  const cambia = async (o: Ordine, stato: string) => {
    let arrivatoIl: string | null = null;
    if (stato === "ARRIVATO") { arrivatoIl = window.prompt("Data di arrivo (AAAA-MM-GG)", oggi); if (!arrivatoIl) return; }
    if (stato === "ANNULLATO") { conAnnulla({ testo: `Ordine ${o.numero || ""} annullato`.replace("  ", " "), esegui: () => statoOrdine({ id: o.id, stato, arrivatoIl: null }), dopo: onFatto }); return; }
    try { await statoOrdine({ id: o.id, stato, arrivatoIl }); onFatto(); avvisa(stato === "ARRIVATO" ? "Ordine segnato come arrivato" : "Ordine confermato"); } catch (x) { avvisa(x instanceof Error ? x.message : String(x), { tipo: "errore" }); }
  };
  return (
    <section className="card p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-[19px] font-semibold">Ordini<Guida cosa="Gli ordini di divise e DPI: per chi sono, il fornitore, lo stato e le righe." da="Li scrivi tu qui, incollando la tabella dell'ordine da Excel o dalla mail." come="Un ordine richiesto o confermato conta tra i pezzi in arrivo. Quando lo segni arrivato entra nella giacenza della station, finché un form più recente non lo ha già contato." perche="Così la giacenza tiene conto anche di quello che è già stato ordinato e non si ordina due volte." /></h2>
        <button type="button" className="btn-primary h-10" onClick={() => setNuovo((x) => !x)}>{nuovo ? "Chiudi" : "Nuovo ordine"}</button>
      </div>
      {nuovo && (
        <div className="mb-4 flex flex-col gap-3 rounded-control border border-line p-3">
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <label className="text-sm">N. ordine<input className="input mt-1" value={f.numero} placeholder={letto.numero} onChange={(e) => setF({ ...f, numero: e.target.value })} /></label>
            <label className="text-sm">Data<input type="date" className="input mt-1" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} /></label>
            <label className="text-sm">Per<select className="input mt-1" value={f.destinazione} onChange={(e) => setF({ ...f, destinazione: e.target.value })}>{STATION_DPI.map((s) => <option key={s}>{s}</option>)}</select></label>
            <label className="text-sm">Fornitore<input className="input mt-1" value={f.fornitore} onChange={(e) => setF({ ...f, fornitore: e.target.value })} /></label>
          </div>
          <label className="text-sm">Righe dell&apos;ordine: copia la tabella da Excel o dalla mail e incollala qui (Articolo, Taglia, Qtà, Codice, Categoria, Prezzo)
            <textarea className="input mt-1 h-36 font-mono text-xs" value={testo} onChange={(e) => setTesto(e.target.value)} /></label>
          <label className="text-sm">Note<input className="input mt-1" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></label>
          {letto.righe.length > 0 && <p className="text-sm">Lette <b>{letto.righe.length}</b> righe, <b>{pezziOrdine(letto)}</b> pezzi, <b>{eur(totaleOrdine(letto))} €</b>.{letto.righe.some((r) => !r.prodotto) && <span className="text-warn"> Articoli non riconosciuti (non entrano nelle giacenze): {[...new Set(letto.righe.filter((r) => !r.prodotto).map((r) => r.articolo))].join(", ")}.</span>}</p>}
          {err && <p className="text-sm text-danger">{err}</p>}
          <div><button type="button" className="btn-primary h-10" disabled={!letto.righe.length} onClick={salva}>Salva ordine</button></div>
        </div>
      )}
      {ordini.length === 0 ? <p className="text-sm text-ink-muted">Nessun ordine registrato.</p> : (
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Data</th><th>N. ordine</th><th>Per</th><th>Fornitore</th><th className="text-right">Pezzi</th><th className="text-right">Totale €</th><th>Stato</th><th /></tr></thead>
            <tbody>
              {ordini.flatMap((o) => [
                <tr key={o.id}>
                  <td>{data(o.data)}</td><td className="font-mono">{o.numero || "—"}</td><td className="font-semibold">{o.destinazione}</td><td>{o.fornitore}</td>
                  <td className="text-right font-mono">{pezziOrdine(o).toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(totaleOrdine(o))}</td>
                  <td className={o.stato === "ARRIVATO" ? "text-ok" : o.stato === "ANNULLATO" ? "text-ink-faint line-through" : "font-semibold text-brand"}>{STATO[o.stato]}{o.arrivatoIl ? ` il ${data(o.arrivatoIl)}` : ""}</td>
                  <td className="whitespace-nowrap">
                    <button type="button" className="btn-secondary mr-1 h-8 px-2 text-xs" onClick={() => setAperto(aperto === o.id ? null : o.id)}>{aperto === o.id ? "Chiudi" : "Righe"}</button>
                    {o.stato === "RICHIESTO" && <button type="button" className="btn-secondary mr-1 h-8 px-2 text-xs" onClick={() => cambia(o, "CONFERMATO")}>Confermato</button>}
                    {(o.stato === "RICHIESTO" || o.stato === "CONFERMATO") && <><button type="button" className="btn-secondary mr-1 h-8 px-2 text-xs" onClick={() => cambia(o, "ARRIVATO")}>Arrivato</button><button type="button" className="btn-secondary h-8 px-2 text-xs" onClick={() => cambia(o, "ANNULLATO")}>Annulla</button></>}
                  </td>
                </tr>,
                aperto === o.id ? (
                  <tr key={o.id + "r"}><td colSpan={8} className="bg-surface-muted">
                    {o.note && <p className="mb-2 text-sm"><b>Note:</b> {o.note}</p>}
                    <table className="table-base text-xs">
                      <thead><tr><th>Articolo</th><th>Taglia</th><th className="text-right">Qtà</th><th>Codice</th><th className="text-right">Prezzo €</th><th className="text-right">Importo €</th></tr></thead>
                      <tbody>{o.righe.map((r, i) => <tr key={i}><td>{r.articolo}</td><td>{r.taglia}</td><td className="text-right font-mono">{r.qta}</td><td className="font-mono">{r.codice}</td><td className="text-right font-mono">{eur(r.prezzo)}</td><td className="text-right font-mono">{eur(r.qta * r.prezzo)}</td></tr>)}</tbody>
                    </table>
                  </td></tr>
                ) : null,
              ])}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
