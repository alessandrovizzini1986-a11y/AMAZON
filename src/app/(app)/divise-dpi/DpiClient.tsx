"use client";

import { Aggiornato } from "@/components/Aggiornato";
import { avvisa, conAnnulla } from "@/lib/avvisi";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Dropzone } from "@/components/Dropzone";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BarreClassifica } from "@/components/panoramica/Grafici";
import { fogliDiFile } from "@/lib/telepass/ztl";
import {
  andamento, avvisiForm, chiave, giacenze, leggiForm, leggiOrdineIncollato, pezziOrdine, quantitaOrdine, somma, totaleOrdine,
  NOME_PRODOTTO, NUMERI_SCARPE, STATION_DPI, TAGLIE_VESTIARIO, VESTIARIO,
  type Inventario, type Ordine, type Prodotto, type Quantita,
} from "@/domain/dpi/dpi";
import { caricaForm, creaOrdine, statoOrdine } from "./actions";
import { GIORNI_FORM_VECCHIO, restoScorta, sintesiDpi, TAGLIE_SCORTA, type SintesiDpi } from "./sintesi";

const data = (d: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}` : "—");
const eur = (x: number) => x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** nelle tabelle uno zero è un puntino, per far risaltare i numeri */
const n = (x: number) => (x ? x.toLocaleString("it-IT") : "·");
const num = (x: number) => x.toLocaleString("it-IT");
const COLONNE: Prodotto[] = ["SCARPE", "GILET", "GUANTI", "PANTALONE", "MAGLIETTA", "FELPA", "GIACCA", "CAPPELLO"];
const STATO: Record<string, string> = { RICHIESTO: "Richiesto", CONFERMATO: "Confermato", ARRIVATO: "Arrivato", ANNULLATO: "Annullato" };
const piu = (...qs: Quantita[]) => { const o: Quantita = {}; for (const q of qs) for (const [k, v] of Object.entries(q)) o[k] = (o[k] ?? 0) + v; return o; };
const DA_FORM = "Il form di inventario compilato dalle station: l'export di Microsoft Forms caricato in fondo a questa pagina.";
const DA_FORM_E_ORDINI = "Il form di inventario compilato dalle station (caricato in fondo a questa pagina) e gli ordini segnati nella sezione «Ordini».";

/** Apre una sezione chiusa e la porta in vista. Dal DOM e non con lo stato: una sezione chiusa a mano deve potersi riaprire. */
const apriSezione = (id: string) => setTimeout(() => {
  const el = document.getElementById(id);
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
}, 0);
/**
 * Per i collegamenti dentro la pagina: apre la sezione senza scrivere l'ancora nell'indirizzo. Con l'ancora nell'indirizzo
 * `TabelleMobile` riaprirebbe la sezione (e ci tornerebbe sopra) a ogni cambio della pagina, anche dopo che l'utente l'ha chiusa.
 */
const vaiA = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); apriSezione(id); };

/** Un numero di sintesi in testa alla pagina: porta alla sezione che lo spiega, e la apre. `valore` null = il dato manca: «—», mai zero. */
function Numero({ sezione, etichetta, valore, tono = "", children }: { sezione: string; etichetta: string; valore: string | null; tono?: string; children?: React.ReactNode }) {
  return (
    <a href={`#${sezione}`} onClick={vaiA(sezione)} className="flex min-w-0 flex-col gap-0.5 rounded-control border border-line bg-surface p-3 hover:bg-surface-sunken md:p-4">
      <span className="text-sm text-ink-muted">{etichetta}</span>
      <span className={`whitespace-nowrap text-[22px] font-semibold leading-tight tracking-tight tabular-nums md:text-[32px] ${tono}`}>{valore ?? <span className="text-ink-faint">—</span>}</span>
      {children}
    </a>
  );
}

export function DpiClient({ inventari, ordini, oggi }: { inventari: Inventario[]; ordini: Ordine[]; oggi: string }) {
  const router = useRouter();
  const [lavoro, setLavoro] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [sel, setSel] = useState<string>("RETE");
  const g = useMemo(() => giacenze(inventari, ordini, oggi), [inventari, ordini, oggi]);
  const avvisi = useMemo(() => avvisiForm(inventari, oggi), [inventari, oggi]);
  const amazon = g.filter((x) => x.station !== "GLS");
  const mesi = useMemo(() => Array.from({ length: 12 }, (_, i) => { const d = new Date(Date.UTC(Number(oggi.slice(0, 4)), Number(oggi.slice(5, 7)) - 1 - (11 - i), 1)); return d.toISOString().slice(0, 7); }), [oggi]);
  const storia = useMemo(() => andamento(inventari, STATION_DPI.filter((s) => s !== "GLS"), mesi), [inventari, mesi]);
  // la sintesi in testa: somme delle righe che la pagina mostra già, nessun conto nuovo
  const S = useMemo(() => sintesiDpi(g, ordini), [g, ordini]);

  const carica = async (files: File[]) => {
    const f = files[0]; if (!f) return;
    setLavoro(true); setMsg(""); setErr("");
    try {
      const letto = leggiForm(await fogliDiFile(f));
      if (!letto?.inventari.length) { setErr(`${f.name}: non trovo il foglio delle risposte del form (servono le colonne Id, DS, Data e Gilet). Non è stato salvato niente.`); return; }
      const r = await caricaForm({ nomeFile: f.name, inventari: letto.inventari as Parameters<typeof caricaForm>[0]["inventari"] });
      avvisa(r.nuovi ? `${r.nuovi} form nuovi salvati` : "Nessun form nuovo: erano già tutti salvati", { tipo: r.nuovi ? "ok" : "info" });
      setMsg(`${f.name}: ${r.totale} form letti dal foglio "${letto.foglio}", ${r.nuovi} nuovi.${letto.scartate.length ? ` Scartati: ${letto.scartate.join("; ")}.` : ""}`);
      router.refresh();
    } catch (x) { setErr(`${f.name}: ${x instanceof Error ? x.message : String(x)}`); } finally { setLavoro(false); }
  };

  // quantità mostrate nel dettaglio: una station, oppure tutta la rete Amazon
  const vista = sel === "RETE" ? amazon : g.filter((x) => x.station === sel);
  const contato = piu(...vista.map((x) => x.contato)), dopo = piu(...vista.map((x) => x.arrivatoDopo)), arrivo = piu(...vista.map((x) => x.inArrivo));
  const taglie = TAGLIE_VESTIARIO.filter((t) => t !== "XS" || [...VESTIARIO, "CAPPELLO"].some((p) => (contato[chiave(p, t)] ?? 0) + (dopo[chiave(p, t)] ?? 0) + (arrivo[chiave(p, t)] ?? 0) > 0));
  const divise = [...VESTIARIO, "CAPPELLO" as Prodotto].filter((p) => p !== "CAPPELLO" || somma(piu(contato, dopo, arrivo), p) > 0);
  const ha = (p: string) => somma(contato, p) + somma(dopo, p);
  // station della vista che non hanno mai compilato il form: lì il dato manca, non è zero
  const senzaForm = vista.filter((x) => !x.ultimo).map((x) => x.station);
  const amazonSenzaForm = amazon.filter((x) => !x.ultimo).map((x) => x.station);
  // ultimo grande ordine arrivato per Amazon: quanto ne resta in giro
  const scorta = ordini.find((o) => o.stato === "ARRIVATO" && o.destinazione !== "GLS" && pezziOrdine(o) >= 200) ?? null;
  const rete = piu(...amazon.map((x) => piu(x.contato, x.arrivatoDopo)));
  const resto = scorta ? restoScorta(scorta, rete) : null;
  const ultimoForm = inventari.length ? [...inventari].sort((a, b) => a.compilatoIl.localeCompare(b.compilatoIl)).pop()!.compilatoIl : null;
  const stationAvvisi = [...new Set(avvisi.map((a) => a.station))];
  const mesiStoria = storia.filter((s) => s.station > 0);
  const totMese = (s: (typeof storia)[number]) => COLONNE.slice(0, 7).reduce((a, p) => a + (s.totali[p] ?? 0), 0);
  const ultimoMese = mesiStoria[mesiStoria.length - 1] ?? null;
  // dalla tabella delle giacenze alle taglie della station: la sezione si apre e viene in vista
  const scegli = (station: string) => { setSel(station); apriSezione("taglie"); };

  return (
    <div className="flex flex-col gap-6">
      {/* in testa: i numeri che contano e un grafico; tutto il resto si apre (titolare 18/12/2026) */}
      <section className="card p-4 md:p-5" aria-label="Divise e DPI in sintesi">
        <h2 className="mb-1 text-[19px] font-semibold">Cosa c&apos;è, cosa arriva, cosa va ricontrollato<Guida
          cosa="I quattro numeri che contano su divise e DPI e, sotto, i pezzi in giacenza station per station."
          da={DA_FORM_E_ORDINI}
          come={`Pezzi in giacenza = per le station Amazon, i pezzi contati nell'ultimo form più quelli arrivati con un ordine dopo quel form; GLS è a parte. Da guardare = le segnalazioni sui form (mai compilati, più vecchi di ${GIORNI_FORM_VECCHIO} giorni, numeri ricopiati o poco credibili). Ordini aperti = richiesti o confermati, non ancora arrivati. Usciti dall'ultima scorta = ordinati meno giacenza di oggi, taglia per taglia: è una stima per difetto. Una station senza form è un dato che manca: non conta zero.`}
          perche="Per sapere in una schermata cosa c'è, cosa sta arrivando e quali conteggi non sono affidabili, prima di fare un ordine. Ogni numero apre la sua sezione." /></h2>
        <p className="mb-3 text-xs text-ink-muted">Form salvati: {num(inventari.length)}{ultimoForm ? <>, l&apos;ultimo compilato <Aggiornato il={ultimoForm} prefisso="" vecchioDopo={GIORNI_FORM_VECCHIO} /></> : null}. Hai l&apos;export nuovo del form? <a className="text-brand underline" href="#carica">Caricalo in fondo alla pagina</a>.</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Numero sezione="giacenze" etichetta="Pezzi in giacenza, Amazon" valore={S.pezzi === null ? null : num(S.pezzi)}>
            <span className="text-xs text-ink-muted">{S.pezzi === null ? "Nessun form caricato: il dato manca." : <>
              {S.conForm < S.stationAmazon ? <b className="text-warn">Parziale: {S.conForm} station su {S.stationAmazon} hanno un form. </b> : <>Ultimo form di {S.stationAmazon} station. </>}
              {S.arrivatiDopo > 0 ? <>Di cui {num(S.arrivatiDopo)} arrivati dopo il form. </> : null}
              GLS a parte: {S.gls === null ? "nessun form" : `${num(S.gls)} pezzi`}.
            </>}</span>
          </Numero>
          <Numero sezione={avvisi.length ? "avvisi" : "giacenze"} etichetta="Da guardare nei form" valore={num(avvisi.length)} tono={avvisi.length ? "text-warn" : ""}>
            <span className="text-xs text-ink-muted">{avvisi.length ? <>{avvisi.length === 1 ? "segnalazione" : "segnalazioni"} in {stationAvvisi.length} station: form da far rifare o chiarire prima di ordinare.</> : "Nessuna segnalazione: i form sono recenti e credibili."}</span>
          </Numero>
          <Numero sezione="ordini" etichetta="Ordini aperti" valore={num(S.ordiniAperti)}>
            <span className="text-xs text-ink-muted">{ordini.length === 0 ? "Nessun ordine registrato." : <>
              {S.ordiniAperti > 0 ? <>{num(S.inArrivoAmazon)} pezzi in arrivo per Amazon{S.inArrivoGls ? <>, {num(S.inArrivoGls)} per GLS</> : null}. </> : "Niente in arrivo. "}
              {S.ultimoOrdine ? <>Ultimo ordine: {data(S.ultimoOrdine.data)} per {S.ultimoOrdine.destinazione}, {STATO[S.ultimoOrdine.stato].toLowerCase()}.</> : null}
            </>}</span>
          </Numero>
          <Numero sezione={scorta ? "scorta" : "ordini"} etichetta="Usciti dall'ultima scorta" valore={resto ? num(resto.usciti) : null}>
            <span className="text-xs text-ink-muted">{resto && scorta ? <>su {num(resto.ordinati)} divise dell&apos;ordine del {data(scorta.data)}; oggi in giacenza {num(resto.giacenza)}. Stima per difetto.</> : "Nessun ordine grande arrivato per Amazon (almeno 200 pezzi)."}</span>
          </Numero>
        </div>
        {inventari.length > 0 && (
          <figure className="m-0 mt-4">
            <figcaption className="mb-2 text-sm font-semibold">Pezzi in giacenza, station per station</figcaption>
            <BarreClassifica formato="numero" largoValore={170} descrizione="Pezzi in giacenza per station: contati nell'ultimo form più quelli arrivati con un ordine dopo. In grigio le station con il form vecchio."
              righe={S.barre.map((b) => ({ nome: b.station, valore: b.pezzi, spento: b.vecchio, dopo: `${b.pezzi === null ? "nessun form" : `form ${b.giorni} gg fa`}${b.inArrivo ? ` · +${num(b.inArrivo)} in arrivo` : ""}` }))} />
            <p className="mt-2 text-xs text-ink-muted">Tutti i prodotti insieme (scarpe, gilet, guanti, divise); sotto il numero, di quanti giorni fa è il form e i pezzi in arrivo. In grigio le station con il form più vecchio di {GIORNI_FORM_VECCHIO} giorni: il numero può non essere più vero. «manca» = nessun form, non zero. GLS non si somma ad Amazon. <a className="text-brand underline" href="#giacenze" onClick={vaiA("giacenze")}>Prodotto per prodotto</a> · <a className="text-brand underline" href="#taglie" onClick={vaiA("taglie")}>taglia per taglia</a></p>
          </figure>
        )}
      </section>

      {avvisi.length > 0 && (
        <Esplodi id="avvisi" titolo="Da guardare nei form" riassunto={<>{num(avvisi.length)} {avvisi.length === 1 ? "segnalazione" : "segnalazioni"} in {stationAvvisi.length} station: {stationAvvisi.join(", ")}</>}>
          <h3 className="mb-1 font-semibold">Form da far rifare o chiarire<Guida cosa="Le station il cui inventario è poco affidabile, con il motivo." da={DA_FORM} come={`Il sito segnala: nessun form; ultimo form più vecchio di ${GIORNI_FORM_VECCHIO} giorni; divise identiche negli ultimi 3 form o più; lo stesso numero su tutte le taglie; divise scese a zero di colpo; due form nello stesso giorno.`} perche="La giacenza vale quanto il conteggio: questi form vanno fatti rifare o chiariti prima di ordinare." /></h3>
          <p className="mb-3 text-sm text-ink-muted">La giacenza vale quanto il conteggio: questi form vanno fatti rifare o chiariti con la station.</p>
          <ul className="flex flex-col gap-1 text-sm">{avvisi.map((a, i) => <li key={i}><b>{a.station}</b>: {a.testo}</li>)}</ul>
        </Esplodi>
      )}

      <Esplodi id="giacenze" titolo="Giacenze per station"
        riassunto={S.pezzi === null ? "Nessun form caricato: le giacenze mancano." : <>{num(S.pezzi)} pezzi in {S.conForm} station Amazon{S.conForm < S.stationAmazon ? ` su ${S.stationAmazon}` : ""} · {num(S.inArrivoAmazon)} in arrivo{S.piuVecchio ? <> · form più vecchio: {S.piuVecchio.station}, {S.piuVecchio.giorni} giorni</> : null} · GLS a parte: {S.gls === null ? "nessun form" : `${num(S.gls)} pezzi`}</>}>
        <h3 className="mb-1 font-semibold">Prodotto per prodotto<Guida cosa="Per ogni station, quanti pezzi ha di ogni prodotto, la data dell'ultimo form e i pezzi in arrivo." da={DA_FORM_E_ORDINI} come={`Il numero è quello contato nell'ultimo form. Il «+» verde sono i pezzi di ordini arrivati dopo quel form. «In arrivo» sono gli ordini richiesti o confermati. La data è in giallo se il form ha più di ${GIORNI_FORM_VECCHIO} giorni. L'ultima riga somma le station Amazon, senza GLS. Un puntino vuol dire zero pezzi contati; «mai» vuol dire che la station non ha mai compilato il form.`} perche="Per vedere cosa c'è e cosa sta arrivando prima di fare un ordine." /></h3>
        <p className="mb-3 text-sm text-ink-muted">Pezzi contati nell&apos;ultimo form. <b>+</b> = arrivati con un ordine dopo quel form. <span className="text-brand">In arrivo</span> = ordini richiesti o confermati. Tocca una station per vedere le sue taglie.</p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station che ha compilato il form. Toccandola si aprono le sue taglie.">Station</ThSpiegato>
              <ThSpiegato cosa="La data dell'ultimo form di inventario della station e quanti giorni fa." come={`In giallo oltre i ${GIORNI_FORM_VECCHIO} giorni: manca il form del mese. «mai» = nessun form.`}>Ultimo form</ThSpiegato>
              <ThSpiegato cosa="Chi ha compilato l'ultimo form, come scritto nel form." da="Il form di inventario.">Compilato da</ThSpiegato>
              {COLONNE.map((p) => <ThSpiegato key={p} className="text-right" cosa={`${NOME_PRODOTTO[p]}: pezzi contati nell'ultimo form, tutte le taglie insieme.`} come="In verde, con il «+», i pezzi arrivati con un ordine dopo quel form.">{NOME_PRODOTTO[p]}</ThSpiegato>)}
              <ThSpiegato className="text-right" cosa="Pezzi degli ordini richiesti o confermati per la station, non ancora arrivati." come="Contano solo gli articoli che il sito riconosce come un prodotto delle giacenze." da="Gli ordini segnati nella sezione «Ordini».">In arrivo</ThSpiegato>
            </tr></thead>
            <tbody>
              {g.map((x) => (
                <tr key={x.station} className={`cursor-pointer ${sel === x.station ? "bg-brand-light" : ""}`} onClick={() => scegli(x.station)}>
                  <td className="font-semibold"><button type="button" className="text-brand hover:underline" aria-label={`${x.station}: vedi le taglie`}>{x.station}</button></td>
                  <td className={x.giorni !== null && x.giorni > GIORNI_FORM_VECCHIO ? "font-semibold text-warn" : ""}>{x.ultimo ? `${data(x.ultimo.data)} (${x.giorni} gg)` : "mai"}</td>
                  <td className="text-ink-muted">{x.ultimo?.compilatoDa ?? ""}</td>
                  {COLONNE.map((p) => <td key={p} className="text-right font-mono">{x.ultimo ? n(somma(x.contato, p)) : "—"}{somma(x.arrivatoDopo, p) ? <span className="text-ok"> +{somma(x.arrivatoDopo, p)}</span> : ""}</td>)}
                  <td className="text-right font-mono text-brand">{n(somma(x.inArrivo))}</td>
                </tr>
              ))}
              <tr className={`cursor-pointer font-semibold ${sel === "RETE" ? "bg-brand-light" : ""}`} onClick={() => scegli("RETE")}>
                <td>Totale Amazon ({amazon.length} station, senza GLS)</td><td /><td />
                {COLONNE.map((p) => <td key={p} className="text-right font-mono">{n(amazon.reduce((a, x) => a + somma(x.contato, p) + somma(x.arrivatoDopo, p), 0))}</td>)}
                <td className="text-right font-mono text-brand">{n(amazon.reduce((a, x) => a + somma(x.inArrivo), 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {amazonSenzaForm.length > 0 && <p className="mt-2 text-sm text-warn">Il totale Amazon è parziale: {amazonSenzaForm.join(", ")} non {amazonSenzaForm.length === 1 ? "ha" : "hanno"} mai compilato il form. Lì i pezzi mancano («—»), non sono zero.</p>}
      </Esplodi>

      <Esplodi id="taglie" titolo={`Taglie: ${sel === "RETE" ? "tutta Amazon" : sel}`}
        riassunto={senzaForm.length === vista.length ? "Nessun form: le taglie mancano." : <>{divise.map((p) => `${NOME_PRODOTTO[p]} ${num(ha(p))}`).join(" · ")} · Scarpe {num(ha("SCARPE"))} paia · Gilet {num(ha("GILET"))} · Guanti {num(ha("GUANTI"))}</>}>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="mr-auto font-semibold">Divise per taglia, scarpe per numero<Guida cosa="La giacenza divisa per taglia (divise) e per numero (scarpe), per la station scelta o per tutta Amazon." da={DA_FORM_E_ORDINI} come="Ogni numero è il contato nell'ultimo form più gli ordini arrivati dopo. In blu, accanto, i pezzi in arrivo. Per tutta Amazon si sommano le station Amazon, senza GLS. L'ultima riga somma le divise taglia per taglia." perche="Un ordine si fa per taglia: qui vedi quali taglie mancano davvero." /></h3>
          <select className="input h-10 w-auto" value={sel} onChange={(e) => setSel(e.target.value)} aria-label="Station">
            <option value="RETE">Tutta Amazon</option>{STATION_DPI.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        {senzaForm.length > 0 && <p className="mb-3 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn">{senzaForm.length === vista.length ? <>{sel === "RETE" ? "Nessuna station Amazon ha" : `${sel} non ha`} mai compilato il form: qui sotto i pezzi mancano, i puntini non sono zeri veri.</> : <>Totale parziale: {senzaForm.join(", ")} non {senzaForm.length === 1 ? "ha" : "hanno"} mai compilato il form.</>}</p>}
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Divise</th>{taglie.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">TU</th><th className="text-right">Totale</th><th className="text-right">In arrivo</th></tr></thead>
            <tbody>
              {divise.map((p) => (
                <tr key={p}>
                  <td className="font-semibold">{NOME_PRODOTTO[p]}</td>
                  {[...taglie, "TU"].map((t) => { const k = chiave(p, t); return <td key={t} className="text-right font-mono">{n((contato[k] ?? 0) + (dopo[k] ?? 0))}{arrivo[k] ? <span className="text-brand"> +{arrivo[k]}</span> : ""}</td>; })}
                  <td className="text-right font-mono font-semibold">{n(ha(p))}</td>
                  <td className="text-right font-mono text-brand">{n(somma(arrivo, p))}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td>Totale divise</td>
                {[...taglie, "TU"].map((t) => <td key={t} className="text-right font-mono">{n(divise.reduce((a, p) => a + (contato[chiave(p, t)] ?? 0) + (dopo[chiave(p, t)] ?? 0), 0))}</td>)}
                <td className="text-right font-mono">{n(divise.reduce((a, p) => a + ha(p), 0))}</td>
                <td className="text-right font-mono text-brand">{n(divise.reduce((a, p) => a + somma(arrivo, p), 0))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr><th>Scarpe</th>{NUMERI_SCARPE.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">Totale</th></tr></thead>
            <tbody><tr><td className="font-semibold">Paia</td>{NUMERI_SCARPE.map((t) => <td key={t} className="text-right font-mono">{n((contato[chiave("SCARPE", t)] ?? 0) + (dopo[chiave("SCARPE", t)] ?? 0))}</td>)}<td className="text-right font-mono font-semibold">{n(ha("SCARPE"))}</td></tr></tbody>
          </table>
        </div>
        <p className="mt-2 text-sm text-ink-muted">Gilet: <b>{senzaForm.length === vista.length ? "—" : num(ha("GILET"))}</b> · Guanti: <b>{senzaForm.length === vista.length ? "—" : num(ha("GUANTI"))}</b>. In blu, accanto al numero, i pezzi in arrivo. Nelle tabelle un puntino vuol dire zero.</p>
      </Esplodi>

      {scorta && resto && (
        <Esplodi id="scorta" titolo="La scorta dell'ultimo ordine grande: quanta ne resta"
          riassunto={<>Ordine {scorta.numero || "senza numero"} del {data(scorta.data)}: {num(resto.ordinati)} divise ordinate · {num(resto.giacenza)} in giacenza oggi · almeno {num(resto.usciti)} uscite</>}>
          <h3 className="mb-1 font-semibold">Taglia per taglia<Guida cosa="L'ultimo ordine grande arrivato per Amazon, taglia per taglia: quanto era stato ordinato, quanto c'è oggi in giacenza e quanto è uscito." da="Gli ordini segnati in questa pagina e l'ultimo form di inventario delle station Amazon." come="Si prende l'ordine arrivato più recente con almeno 200 pezzi. «In giacenza oggi» è la somma delle station Amazon. «Usciti» = ordinati meno giacenza, taglia per taglia e mai sotto zero: è una stima per difetto, perché nelle station c'erano già pezzi prima dell'ordine. Le ultime tre righe sommano le divise dell'ordine." perche="È la prima cosa da guardare prima di fare un'altra scorta." /></h3>
          <p className="mb-3 text-sm text-ink-muted">Ordine {scorta.numero || "senza numero"} del {data(scorta.data)}{scorta.fornitore ? ` (${scorta.fornitore})` : ""}, arrivato il {data(scorta.arrivatoIl)}: {pezziOrdine(scorta).toLocaleString("it-IT")} pezzi in tutto. Confronto con quello che le station Amazon hanno contato nell&apos;ultimo form. È la prima cosa da guardare prima di fare un&apos;altra scorta.</p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>Prodotto</th><th>Voce</th>{TAGLIE_SCORTA.map((t) => <th key={t} className="text-right">{t}</th>)}<th className="text-right">Totale</th></tr></thead>
              <tbody>
                {(() => {
                  const q = quantitaOrdine(scorta);
                  const riga = (chiaveRiga: string, nome: string, voce: string, f: (t: string) => number, cls = "") => <tr key={chiaveRiga} className={cls}><td className="font-semibold">{nome}</td><td className="text-ink-muted">{voce}</td>{TAGLIE_SCORTA.map((t) => <td key={t} className="text-right font-mono">{n(f(t))}</td>)}<td className="text-right font-mono font-semibold">{n(TAGLIE_SCORTA.reduce((a, t) => a + f(t), 0))}</td></tr>;
                  const usciti = (p: Prodotto, t: string) => Math.max(0, (q[chiave(p, t)] ?? 0) - (rete[chiave(p, t)] ?? 0));
                  const tutti = (f: (p: Prodotto, t: string) => number) => (t: string) => resto.prodotti.reduce((a, p) => a + f(p, t), 0);
                  return [
                    ...resto.prodotti.flatMap((p) => [
                      riga(`${p}o`, NOME_PRODOTTO[p], "Ordinati", (t) => q[chiave(p, t)] ?? 0),
                      riga(`${p}g`, "", "In giacenza oggi", (t) => rete[chiave(p, t)] ?? 0),
                      riga(`${p}u`, "", "Usciti", (t) => usciti(p, t), "text-ink-muted"),
                    ]),
                    riga("To", "Totale ordinati", "", tutti((p, t) => q[chiave(p, t)] ?? 0), "font-semibold"),
                    riga("Tg", "Totale in giacenza oggi", "", tutti((p, t) => rete[chiave(p, t)] ?? 0), "font-semibold"),
                    riga("Tu", "Totale usciti", "", tutti(usciti), "font-semibold"),
                  ];
                })()}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-faint">«Usciti» è ordinati meno giacenza: è una stima per difetto, perché nelle station c&apos;erano già pezzi prima dell&apos;ordine.</p>
        </Esplodi>
      )}

      <Esplodi id="andamento" titolo="Andamento della rete Amazon"
        riassunto={ultimoMese ? <>{ultimoMese.mese.slice(5)}/{ultimoMese.mese.slice(0, 4)}: {num(totMese(ultimoMese))} pezzi in {ultimoMese.station} station · {mesiStoria.length} {mesiStoria.length === 1 ? "mese" : "mesi"} con almeno un form negli ultimi 12</> : "Nessun form negli ultimi 12 mesi."}>
        <h3 className="mb-1 font-semibold">Pezzi a fine mese<Guida cosa="Quanti pezzi avevano in tutto le station Amazon alla fine di ognuno degli ultimi 12 mesi, prodotto per prodotto." da={DA_FORM} come="Per ogni mese si somma l'ultimo form di ogni station compilato entro la fine di quel mese. La colonna «Station» dice quante station avevano un form. «Totale» somma i prodotti della riga. Non c'è la riga dei totali: ogni mese è una fotografia, sommare i mesi non ha senso." perche="Un numero che sale senza un ordine, o che non scende mai, è un form da ricontrollare." /></h3>
        <p className="mb-3 text-sm text-ink-muted">Pezzi a fine mese, sommando l&apos;ultimo form di ogni station fino a quel giorno. Un numero che sale senza un ordine, o che non scende mai, è un form da ricontrollare. Ogni riga è una fotografia: i mesi non si sommano tra loro.</p>
        {mesiStoria.length === 0 ? <p className="text-sm text-ink-muted">Nessun form negli ultimi 12 mesi.</p> : (
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr>
                <ThSpiegato cosa="Il mese: i numeri sono quelli di fine mese.">Mese</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Quante station Amazon avevano almeno un form compilato entro la fine del mese." come="Con meno station il totale è più basso solo perché ne mancano: non è un calo vero.">Station</ThSpiegato>
                {COLONNE.slice(0, 7).map((p) => <ThSpiegato key={p} className="text-right" cosa={`${NOME_PRODOTTO[p]}: pezzi a fine mese nelle station Amazon con un form.`} come="Somma dell'ultimo form di ogni station compilato entro la fine del mese.">{NOME_PRODOTTO[p]}</ThSpiegato>)}
                <ThSpiegato className="text-right" cosa="Tutti i prodotti della riga insieme." come="Somma delle colonne da Scarpe a Giacche.">Totale</ThSpiegato>
              </tr></thead>
              <tbody>{mesiStoria.map((s) => <tr key={s.mese}><td>{s.mese.slice(5)}/{s.mese.slice(0, 4)}</td><td className="text-right font-mono">{s.station}</td>{COLONNE.slice(0, 7).map((p) => <td key={p} className="text-right font-mono">{n(s.totali[p])}</td>)}<td className="text-right font-mono font-semibold">{n(totMese(s))}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </Esplodi>

      <Ordini ordini={ordini} oggi={oggi} sintesi={S} onFatto={() => router.refresh()} />

      {/* il caricamento sta in fondo, in una riga: non è il motivo per cui si apre la pagina */}
      <div id="carica" className="flex scroll-mt-28 flex-col gap-3">
        <Dropzone compatta riservato titolo="Trascina qui l'export del form di inventario" tipi={["dpi-form"]} accept=".xlsx" lavoro={lavoro} onFiles={carica} aiuto="dpi.form"
          testo={<>Inventario_DPI_e_DIVISE.xlsx, scaricato da Microsoft Forms. Il sito legge solo il foglio delle risposte e aggiunge i form nuovi: puoi ricaricare lo stesso file ogni mese. Salvati: {inventari.length} form{ultimoForm ? <>, l&apos;ultimo compilato <Aggiornato il={ultimoForm} prefisso="" vecchioDopo={GIORNI_FORM_VECCHIO} /></> : null}.</>} />
        {msg && <p className="rounded-control bg-brand-light px-4 py-3 text-sm" role="status">{msg}</p>}
        {err && <p className="rounded-control bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">{err}</p>}
      </div>
    </div>
  );
}

function Ordini({ ordini, oggi, sintesi: S, onFatto }: { ordini: Ordine[]; oggi: string; sintesi: SintesiDpi; onFatto: () => void }) {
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
  // i totali non mescolano Amazon e GLS, e non contano gli ordini annullati
  const validi = ordini.filter((o) => o.stato !== "ANNULLATO");
  const totali = [
    { nome: "Totale Amazon", righe: validi.filter((o) => o.destinazione !== "GLS") },
    { nome: "Totale GLS", righe: validi.filter((o) => o.destinazione === "GLS") },
  ].filter((t) => t.righe.length > 0);
  return (
    <Esplodi id="ordini" titolo="Ordini"
      riassunto={ordini.length === 0 ? "Nessun ordine registrato." : <>{num(ordini.length)} {ordini.length === 1 ? "ordine" : "ordini"} · {S.ordiniAperti > 0 ? <>{num(S.ordiniAperti)} {S.ordiniAperti === 1 ? "aperto" : "aperti"}, {num(S.inArrivoAmazon + S.inArrivoGls)} pezzi in arrivo</> : "nessuno aperto"}{S.ultimoOrdine ? <> · ultimo: {data(S.ultimoOrdine.data)} per {S.ultimoOrdine.destinazione}, {STATO[S.ultimoOrdine.stato].toLowerCase()}</> : null}</>}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-auto font-semibold">Elenco degli ordini<Guida cosa="Gli ordini di divise e DPI: per chi sono, il fornitore, lo stato e le righe." da="Li scrivi tu qui, incollando la tabella dell'ordine da Excel o dalla mail." come="Un ordine richiesto o confermato conta tra i pezzi in arrivo. Quando lo segni arrivato entra nella giacenza della station, finché un form più recente non lo ha già contato. Le righe dei totali sommano pezzi ed euro degli ordini non annullati, Amazon e GLS separati." perche="Così la giacenza tiene conto anche di quello che è già stato ordinato e non si ordina due volte." /></h3>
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
            <thead><tr>
              <ThSpiegato cosa="La data dell'ordine.">Data</ThSpiegato>
              <ThSpiegato cosa="Il numero dell'ordine, se c'è.">N. ordine</ThSpiegato>
              <ThSpiegato cosa="La station (o GLS) per cui è l'ordine: è lì che entrano i pezzi quando arriva.">Per</ThSpiegato>
              <ThSpiegato cosa="Il fornitore scritto nell'ordine.">Fornitore</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Tutti i pezzi dell'ordine." come="Somma delle quantità delle righe, anche degli articoli che non entrano nelle giacenze.">Pezzi</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il valore dell'ordine in euro." come="Somma di quantità × prezzo delle righe, come incollate dall'ordine.">Totale €</ThSpiegato>
              <ThSpiegato cosa="Richiesto, confermato, arrivato (con la data) o annullato." come="Richiesto e confermato contano tra i pezzi in arrivo; arrivato entra nella giacenza; annullato non conta.">Stato</ThSpiegato>
              <th />
            </tr></thead>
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
                      <tbody>
                        {o.righe.map((r, i) => <tr key={i}><td>{r.articolo}</td><td>{r.taglia}</td><td className="text-right font-mono">{r.qta}</td><td className="font-mono">{r.codice}</td><td className="text-right font-mono">{eur(r.prezzo)}</td><td className="text-right font-mono">{eur(r.qta * r.prezzo)}</td></tr>)}
                        <tr className="font-semibold"><td>Totale</td><td /><td className="text-right font-mono">{pezziOrdine(o).toLocaleString("it-IT")}</td><td /><td /><td className="text-right font-mono">{eur(totaleOrdine(o))}</td></tr>
                      </tbody>
                    </table>
                  </td></tr>
                ) : null,
              ])}
              {totali.map((t) => (
                <tr key={t.nome} className="font-semibold">
                  <td>{t.nome}</td><td colSpan={3} className="text-xs font-normal text-ink-muted">{t.righe.length} {t.righe.length === 1 ? "ordine" : "ordini"}, senza gli annullati</td>
                  <td className="text-right font-mono">{t.righe.reduce((a, o) => a + pezziOrdine(o), 0).toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(t.righe.reduce((a, o) => a + totaleOrdine(o), 0))}</td><td /><td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Esplodi>
  );
}
