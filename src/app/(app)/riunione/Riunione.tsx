"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AmazonDi, DatiRiunione, PeriodoAmazon, PeriodoGls } from "@/lib/riunione";
import { elenco, furgoniInsieme, proposte, type TesteSettimana } from "@/domain/riunione";
import { addGiorni } from "@/domain/forecast/settimane";
import { Esplodi } from "@/components/Esplodi";
import { useAvvisoUscita } from "@/components/Percorso";
import { Guida } from "@/components/Guida";
import { Cella, Detto, GraficoTocca, Nota, Primo, Scelta, Sezione, Th, TRATTEGGIO, Voce, type Colonna } from "./Pezzi";
import { AvevamoDeciso, Decidiamo, type Bozza } from "./Decisioni";
import { NOME_MEZZO, diMezzo, differenza, euroCorto, euroVoce, fiducia, fraseFurgoni, fraseGiornata, fraseGls, frasePenali, frasePersone, fraseStop, frasiAmazon, giorniPrima, giorno, inTesto, incompleto, primaDi, maiuscola, senzaVoto, nomeGls, nomeMese, nomePeriodo, num, percento, riga, spiegaCausale, tra, type Pezzo } from "./sintesi";

/**
 * La riunione di ogni settimana (titolare 24/12/2026, disegno 3 «un grafico che si tocca», scelto su tre provati con quindici domande
 * vere): si tocca una settimana o una station e la risposta cambia nello stesso punto, sempre con gli stessi confronti nello stesso
 * ordine (previsto, periodo prima, un anno fa). Tutti i numeri arrivano insieme: toccando non si aspetta niente.
 */
type Misura = "rotte" | "massime" | "euro";
const MISURE: { id: Misura; nome: string }[] = [{ id: "rotte", nome: "Rotte totali" }, { id: "massime", nome: "Rotte massime" }, { id: "euro", nome: "Euro" }];
/** Ogni tipo di rotta ha la sua tariffa: si confronta con sé stesso (regola del titolare). */
const TIPI = [{ id: "next", nome: "Next" }, { id: "same", nome: "Same day" }, { id: "mfn", nome: "SWA/Micro" }] as const;
const senzaTabelle = { "data-tabella": "larga", "data-tabella-intera": "", "data-senza-striscia": "" } as const;
const num1 = (x: number | null) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" }));
const STATO = { finita: "finita", "in corso": "in corso", prevista: "prevista" } as const;

/** `mancano`: il periodo è finito ma non ho le rotte di tutte le station (quali lo dice la frase sotto). */
function Stato({ s, mese, mancano = false }: { s: PeriodoAmazon["stato"]; mese?: boolean; mancano?: boolean }) {
  const t = mese ? { finita: "finito", "in corso": "in corso", prevista: "previsto" }[s] : STATO[s];
  return <span className={`shrink-0 rounded-full border-[1.5px] px-2.5 py-0.5 text-[12px] font-bold ${mancano ? "border-warn bg-warn-soft text-warn" : s === "finita" ? "border-brand bg-brand text-white" : "border-dashed border-brand text-brand"}`}>{mancano ? "mancano dei dati" : t}</span>;
}

export function Riunione({ dati, cliente, ds: dsIniziale }: { dati: DatiRiunione; cliente: "AMAZON" | "GLS"; ds: string | null }) {
  const [di, setDi] = useState(cliente), [ds, setDs] = useState<string | null>(dsIniziale), [mezzo, setMezzo] = useState<string | null>(null);
  // le due bozze stanno qui: passando da Amazon a GLS e ritorno quello che si stava scrivendo resta
  const [bozze, setBozze] = useState<Record<"AMAZON" | "GLS", Bozza | null>>({ AMAZON: null, GLS: null }), bozza = { AMAZON: { bozza: bozze.AMAZON, setBozza: (b: Bozza | null) => setBozze((x) => ({ ...x, AMAZON: b })) }, GLS: { bozza: bozze.GLS, setBozza: (b: Bozza | null) => setBozze((x) => ({ ...x, GLS: b })) } };
  useAvvisoUscita([bozze.AMAZON, bozze.GLS].some((b) => !!b?.testo.trim()));
  // la scelta resta nell'indirizzo: si può mandare a un collega o riaprire com'era
  useEffect(() => {
    const p = new URLSearchParams(); if (di === "GLS") p.set("cliente", "gls"); if (ds && di === "AMAZON") p.set("ds", ds);
    const u = `${window.location.pathname}${p.toString() ? `?${p}` : ""}${window.location.hash}`; if (u !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, "", u);
  }, [di, ds]);
  const testo = () => (di === "AMAZON" ? testoAmazon(dati, ds) : testoGls(dati));
  return (
    <div className="mx-auto max-w-[1240px]">
      <header className="flex items-center justify-between gap-3">
        <div><h1 className="text-[22px] font-semibold leading-tight lg:text-[26px]">Numeri per la riunione</h1><p className="text-[13px] text-ink-muted">{new Date(`${dati.oggi}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}: com&apos;è andata, cosa ci aspetta, cosa decidiamo</p></div>
        <Copia testo={testo} />
      </header>
      <div role="tablist" aria-label="Appalto" className="mt-2 grid grid-cols-2 border-b border-line lg:max-w-[320px]">
        {(["AMAZON", "GLS"] as const).map((x) => <button key={x} type="button" role="tab" aria-selected={di === x} onClick={() => setDi(x)} className={`-mb-px min-h-[44px] border-b-[3px] text-[16px] font-semibold ${di === x ? "border-brand text-brand" : "border-transparent text-ink-muted"}`}>{x === "AMAZON" ? "Amazon" : "GLS"}</button>)}
      </div>
      {dati.falliti.length > 0 && <p role="alert" className="mt-3 rounded-control border-l-[3px] border-warn bg-warn-soft px-3 py-2 text-[14px]">Adesso non riesco a leggere: {dati.falliti.join(", ")}. Quei numeri mancano, non sono zero. Ricarica la pagina tra un minuto.</p>}
      <AvevamoDeciso xs={dati.decisioni?.filter((d) => d.appalto === di) ?? null} oggi={dati.oggi} />
      {di === "AMAZON" ? <Amazon dati={dati} ds={ds} setDs={setDs} {...bozza.AMAZON} /> : <Gls dati={dati} mezzo={mezzo} setMezzo={setMezzo} {...bozza.GLS} />}
    </div>
  );
}

function Copia({ testo }: { testo: () => string }) {
  const [fatto, setFatto] = useState<"" | "ok" | "no">(""), [mostra, setMostra] = useState<string | null>(null);
  const vai = async () => {
    const t = testo();
    try { await navigator.clipboard.writeText(t); setFatto("ok"); setMostra(null); setTimeout(() => setFatto(""), 2500); } catch { setFatto("no"); setMostra(t); }
  };
  return (
    <div className="relative shrink-0">
      <button type="button" onClick={vai} className={`min-h-[44px] rounded-control px-3 text-[13.5px] font-semibold text-white ${fatto === "ok" ? "bg-ok" : "bg-brand"}`} aria-live="polite">{fatto === "ok" ? "Copiato ✓" : "Copia per la riunione"}</button>
      {mostra !== null && <div className="absolute right-0 top-full z-20 mt-2 w-[min(86vw,420px)] rounded-card border border-line bg-surface-raised p-3 shadow-lift"><p className="text-[13px]">Il telefono non mi lascia copiare da solo: tieni premuto sul testo e copialo.</p><textarea readOnly value={mostra} rows={9} className="mt-2 w-full rounded-control border border-line p-2 text-[13px]" onFocus={(e) => e.currentTarget.select()} /><button type="button" className="mt-1 text-[13px] font-semibold text-brand" onClick={() => setMostra(null)}>Chiudi</button></div>}
    </div>
  );
}

// ───────────────────────── Amazon ─────────────────────────
type ConBozza = { bozza: Bozza | null; setBozza: (b: Bozza | null) => void };
function Amazon({ dati, ds, setDs, bozza, setBozza }: { dati: DatiRiunione; ds: string | null; setDs: (x: string | null) => void } & ConBozza) {
  const a = dati.amazon, tutte = dati.flotta.map((f) => f.ds);
  const [passo, setPasso] = useState<"settimana" | "mese">("settimana"), [misura, setMisura] = useState<Misura>("rotte");
  const serie = useMemo(() => (a ? (ds ? a.perDs[ds] : a.tutte) : null), [a, ds]);
  const [sett, setSett] = useState(() => a?.tutte.settimane.filter((p) => p.stato === "finita").at(-1)?.chiave ?? ""), [mese, setMese] = useState(() => a?.tutte.mesi.find((m) => m.stato === "prevista")?.chiave ?? "");
  const risposta = useRef<HTMLDivElement>(null);
  const scelte = <Scelta nome="Station" voci={[{ id: "", nome: "Tutte" }, ...tutte.map((x) => ({ id: x, nome: x }))]} scelta={ds ?? ""} cambia={(x) => setDs(x || null)} />;
  if (!a || !serie) return <><div className="mt-3">{scelte}</div><Sezione id="rotte" titolo="Rotte e fatturato"><Voce>Adesso non riesco a leggere rotte e fatturato: ricarica la pagina tra un minuto.</Voce></Sezione><Risorse dati={dati} ds={ds} bozza={bozza} setBozza={setBozza} /></>;
  const periodi = passo === "settimana" ? serie.settimane : serie.mesi, chiave = passo === "settimana" ? sett : mese, scegli = passo === "settimana" ? setSett : setMese;
  const zero = periodi.findIndex((p) => p.stato === "in corso"), i = Math.max(0, periodi.findIndex((p) => p.chiave === chiave)), p = periodi[i], posto = i - zero;
  const valore = (x: PeriodoAmazon) => x[misura];
  const colonne: Colonna[] = periodi.map((x, k): Colonna => {
    const v = valore(x), n = k - zero, corto = passo === "mese" ? maiuscola(nomeMese(x.chiave)).slice(0, 3) : n === -1 ? "scorsa" : n === 0 ? "questa" : n === 1 ? "pross." : `${Number(x.dal.slice(8))}`;
    return { id: x.chiave, sopra: corto, sotto: passo === "mese" ? x.chiave.slice(0, 4) : Math.abs(n) <= 1 ? `${Number(x.dal.slice(8))}–${Number(x.al.slice(8))}` : nomeMese(x.dal).slice(0, 3), ora: v.ora, prima: v.annoFa, stato: x.stato, fatto: misura === "rotte" ? x.rotte.fatte : misura === "euro" ? x.euro.inFattura : null,
      etichetta: v.ora === null ? "—" : misura === "euro" ? num(v.ora / 1000) : num(v.ora), parla: `${nomePeriodo(x, n)}, ${tra(x.dal, x.al)}: ${v.ora === null ? "manca" : misura === "euro" ? euroVoce(v.ora) : num(v.ora)}${v.annoFa !== null ? `, un anno fa ${misura === "euro" ? euroVoce(v.annoFa) : num(v.annoFa)}` : ""}` };
  });
  const altre = passo === "settimana" ? [...serie.settimane.filter((_, k) => Math.abs(k - serie.settimane.findIndex((y) => y.stato === "in corso")) <= 1), ...serie.mesi.filter((m) => m.stato !== "finita")] : [...serie.mesi, ...serie.settimane.filter((y) => y.stato === "in corso")];
  const f = p.stato === "finita", conf = incompleto(p);
  return (
    <>
      <div className="mt-3">{scelte}</div>
      <div className="mt-2.5 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div>
          <div className="rounded-t-card border border-b-0 border-line bg-surface-raised px-2 pt-2.5">
            <div className="grid grid-cols-[1.35fr_1fr] gap-3 px-1">
              <Scelta nome="Cosa guardare" voci={MISURE} scelta={misura} cambia={setMisura} colonne="1fr 1.1fr 0.8fr" />
              <Scelta nome="Settimana o mese" voci={[{ id: "settimana", nome: "Settimana" }, { id: "mese", nome: "Mese" }]} scelta={passo} cambia={setPasso} colonne="1.35fr 1fr" />
            </div>
            <p className="mt-2 px-1 text-[12.5px] leading-tight text-ink-muted">Tocca {passo === "settimana" ? "una settimana" : "un mese"}. <span className="mx-0.5 inline-block h-[11px] w-2 rounded-[2px] bg-brand align-[-1px]" /> fatte <span className="mx-0.5 inline-block h-[11px] w-2 rounded-[2px] border border-brand align-[-1px]" style={{ backgroundImage: TRATTEGGIO }} /> previste <span className="mx-0.5 inline-block h-[11px] w-2 rounded-[2px] align-[-1px]" style={{ background: "#c5cbd3" }} /> un anno fa{misura === "euro" ? ", in migliaia di euro" : ""}</p>
            <GraficoTocca nome={`${MISURE.find((m) => m.id === misura)!.nome} ${passo === "settimana" ? "settimana per settimana" : "mese per mese"}`} colonne={colonne} scelta={p.chiave} tocca={scegli} />
          </div>
          <div ref={risposta} className="rounded-b-card border-2 border-brand bg-surface-raised p-3 lg:p-4" aria-live="polite">
            <div className="flex items-center justify-between gap-2"><h2 className="text-[14px] font-medium leading-tight text-ink-muted"><b className="text-[16px] font-semibold text-ink">{nomePeriodo(p, posto)}{ds ? ` a ${ds}` : ""}</b> {passo === "settimana" ? tra(p.dal, p.al) : p.chiave.slice(0, 4)}</h2><span className="flex shrink-0 items-center gap-1"><Stato s={p.stato} mese={passo === "mese"} mancano={conf} /><Guida cosa="Rotte totali, rotte massime ed euro del periodo scelto, contro quello che Amazon aveva previsto, il periodo prima e un anno fa." da="Fatture Amazon, poi Harmony, poi il giro del portale per le rotte fatte; il forecast di Amazon per quelle previste. Gli euro: fatture dove ci sono, altrimenti la stima di «Rotte previste»." come="Un anno fa = 52 settimane prima. Gli euro contano rotte, carburante, bonus e annullate, non gli incentivi: così il confronto è alla pari. Dove Amazon non ha ancora dato i ritiri SWA li aggiungo dalla stima di un anno fa, quindi gennaio può essere un po' più alto che in «Rotte previste»." perche="È la prima cosa che si chiede in riunione." /></span></div>
            <Voce>{frasiAmazon(p, posto).map((x, k) => <span key={k}>{k > 0 && " "}<Detto xs={x} /></span>)}</Voce>
            {!conf && <div className="mt-2.5"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
              <colgroup><col style={{ width: "24%" }} /><col /><col /><col style={{ width: "29%" }} /></colgroup>
              <thead><tr><Th primo /><Th>Rotte totali</Th><Th>Rotte massime</Th><Th>Euro</Th></tr></thead>
              <tbody className="divide-y divide-line">
                <tr className="bg-brand-light"><Primo><b className="font-semibold">{f ? "Fatto" : p.stato === "in corso" ? "Chiude a" : "Previsto"}</b></Primo><Cella grande v={num(p.rotte.ora)} /><Cella grande v={num(p.massime.ora)} /><Cella grande v={euroCorto(p.euro.ora)} /></tr>
                {(p.rotte.previste !== null || p.massime.previste !== null) && <tr><Primo>{f ? "Amazon diceva" : "Amazon dice"}</Primo><Cella v={num(p.rotte.previste)} d={differenza(p.rotte.ora, p.rotte.previste)} nota={percento(p.rotte.ora, p.rotte.previste)} /><Cella v={num(p.massime.previste)} d={f && p.massime.vere ? senzaVoto(differenza(p.massime.ora, p.massime.previste)) : null} /><Cella v="—" nota="solo rotte" /></tr>}
                <tr><Primo>{passo === "mese" ? "Mese prima" : "Settimana prima"}</Primo><Cella v={num(p.rotte.prima)} d={differenza(p.rotte.ora, p.rotte.prima)} /><Cella v={num(p.massime.prima)} d={senzaVoto(differenza(p.massime.ora, p.massime.prima))} /><Cella v={euroCorto(p.euro.prima)} d={differenza(p.euro.ora, p.euro.prima, { euro: true })} /></tr>
                <tr><Primo>Un anno fa</Primo><Cella v={num(p.rotte.annoFa)} d={differenza(p.rotte.ora, p.rotte.annoFa)} /><Cella v={num(p.massime.annoFa)} d={senzaVoto(differenza(p.massime.ora, p.massime.annoFa))} /><Cella v={euroCorto(p.euro.annoFa)} d={differenza(p.euro.ora, p.euro.annoFa, { euro: true })} /></tr>
              </tbody></table></div>}
            {!conf && p.tipi && <div className="mt-3"><h3 className="text-[14px] font-semibold">Tipo per tipo</h3><table className="mt-0.5 w-full table-fixed border-collapse" {...senzaTabelle}>
              <colgroup><col style={{ width: "28%" }} /><col /><col /><col /></colgroup><thead><tr><Th primo /><Th>Rotte</Th><Th>{f ? "Erano previste" : "Amazon dice"}</Th><Th>Un anno fa</Th></tr></thead>
              <tbody className="divide-y divide-line">{TIPI.filter(({ id }) => [p.tipi![id].ora, p.tipi![id].previste, p.tipi![id].annoFa].some((x) => x)).map(({ id, nome }) => { const x = p.tipi![id]; return <tr key={id}><Primo>{nome}</Primo><Cella v={num(x.ora)} /><Cella v={num(x.previste)} d={differenza(x.ora, x.previste)} /><Cella v={num(x.annoFa)} d={differenza(x.ora, x.annoFa)} /></tr>; })}</tbody></table></div>}
            {fiducia(p) && <Nota>{fiducia(p)}</Nota>}
            <Nota>Rotte massime = i furgoni che servono nel giorno più pieno{passo === "mese" ? " del mese" : ""}{ds ? "" : ", station per station"}.{f && !p.massime.vere ? " Finché non arriva la fattura sono quelle previste." : ""} Gli euro sono senza incentivi, adesso e un anno fa.</Nota>
          </div>
          <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface-raised">
            {altre.filter((x) => x.chiave !== p.chiave).map((x) => { const m = x.chiave.length === 7, lista = m ? serie.mesi : serie.settimane, n = lista.indexOf(x) - lista.findIndex((y) => y.stato === "in corso"); return (
              <li key={x.chiave}><button type="button" onClick={() => { setPasso(m ? "mese" : "settimana"); (m ? setMese : setSett)(x.chiave); risposta.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }} className="grid min-h-[48px] w-full grid-cols-[86px_1fr_12px] items-center gap-2 px-3 py-2 text-left text-[14.5px] leading-snug hover:bg-surface-sunken">
                <b className="font-semibold text-brand">{m ? maiuscola(nomeMese(x.chiave)) : n === -1 ? "Scorsa" : n === 0 ? "Questa" : "Prossima"}</b><span><Detto xs={riga(x)} /></span><span aria-hidden className="text-[18px] font-bold text-brand">›</span></button></li>); })}
          </ul>
        </div>
        <div className="mt-3 lg:mt-0"><StationPerStation dati={dati} chiave={p.chiave} mese={passo === "mese"} titolo={`${nomePeriodo(p, posto).toLowerCase()}`} ds={ds} setDs={setDs} /></div>
      </div>
      <Risorse dati={dati} ds={ds} bozza={bozza} setBozza={setBozza} />
    </>
  );
}

function StationPerStation({ dati, chiave, mese, titolo, ds, setDs }: { dati: DatiRiunione; chiave: string; mese: boolean; titolo: string; ds: string | null; setDs: (x: string | null) => void }) {
  const a = dati.amazon!, di = (x: AmazonDi) => (mese ? x.mesi : x.settimane).find((p) => p.chiave === chiave)!;
  const righe = dati.flotta.map((f) => ({ ds: f.ds, p: di(a.perDs[f.ds]) })), t = di(a.tutte), f = t.stato === "finita";
  const col = incompleto;
  return (
    <Sezione id="station" guida={<Guida cosa="La stessa settimana (o lo stesso mese) per ogni station: rotte, previste, un anno fa e rotte massime." da="Fatture Amazon, Harmony e giro del portale per le rotte fatte; il forecast di Amazon per quelle previste." come="Le rotte massime sono il giorno più pieno di ogni station; il totale le somma." perche="Per vedere chi tira su e chi tira giù." />} titolo={`Station per station, ${titolo}`}>
      <div className="mt-2"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
        <colgroup><col style={{ width: "15%" }} /><col style={{ width: "17%" }} /><col /><col /><col /></colgroup>
        <thead><tr><Th primo>Station</Th><Th>{f ? "Rotte fatte" : "Rotte"}</Th><Th>{f ? "Erano previste" : "Amazon dice"}</Th><Th>Un anno fa</Th><Th>Rotte massime, e su un anno fa</Th></tr></thead>
        <tbody className="divide-y divide-line">{righe.map(({ ds: s, p }) => (
          <tr key={s} className={ds === s ? "bg-brand-light" : ""}><th scope="row" className="p-0 text-left"><button type="button" onClick={() => setDs(ds === s ? null : s)} className="min-h-[44px] w-full pl-2 text-left text-[14px] font-bold text-brand">{s}</button></th>
            <Cella v={num(p.rotte.ora)} nota={col(p) ? "incompleto" : undefined} /><Cella v={num(p.rotte.previste)} d={col(p) ? null : differenza(p.rotte.ora, p.rotte.previste)} /><Cella v={num(p.rotte.annoFa)} d={col(p) ? null : differenza(p.rotte.ora, p.rotte.annoFa)} /><Cella v={num(p.massime.ora)} d={senzaVoto(differenza(p.massime.ora, p.massime.annoFa))} /></tr>))}
        </tbody>
        <tfoot><tr className="border-t-2 border-brand"><Primo><b>Tutte</b></Primo><Cella v={num(t.rotte.ora)} nota={col(t) ? "incompleto" : undefined} /><Cella v={num(t.rotte.previste)} d={col(t) ? null : differenza(t.rotte.ora, t.rotte.previste)} /><Cella v={num(t.rotte.annoFa)} d={col(t) ? null : differenza(t.rotte.ora, t.rotte.annoFa)} /><Cella v={num(t.massime.ora)} d={senzaVoto(differenza(t.massime.ora, t.massime.annoFa))} /></tr></tfoot>
      </table></div>
      <Nota>Tocca una station per vedere solo lei. Rotte massime = i furgoni che servono nel giorno più pieno: in più o in meno di un anno fa.</Nota>
    </Sezione>
  );
}

/** Furgoni, persone e decisioni: valgono per tutta la riunione, qualunque settimana si stia guardando. */
function Risorse({ dati, ds, bozza, setBozza }: { dati: DatiRiunione; ds: string | null } & ConBozza) {
  const f = dati.furgoni, uno = ds ? f.find((x) => x.ds === ds)! : null;
  const insieme = furgoniInsieme(f), nonLetto = dati.falliti.includes("furgoni") || dati.falliti.includes("forecast");
  const vista = uno ?? insieme, avanti = (dati.amazon?.tutte.settimane ?? []).filter((w) => w.stato === "prevista" && w.massime.ora !== null);
  const pers = dati.persone, xs: TesteSettimana[] = pers ? (ds ? pers.perDs.find((p) => p.ds === ds)?.settimane ?? [] : pers.tutte) : [];
  const idee = proposte({ furgoni: dati.conRiconsegne ? f : [], teste: pers?.perDs ?? null }).filter((p) => !ds || p.testo.includes(ds));
  return (
    <div className="mt-3 grid gap-3 lg:mt-4 lg:grid-cols-2 lg:items-start lg:gap-4">
      <Sezione id="furgoni" guida={<Guida cosa="Quanti furgoni servono nel giorno più pieno, quanti ne ho oggi e quanti ne restano finite le restituzioni del piano." da="Il forecast di Amazon (rotte massime), la scheda dei mezzi, Mezzi → Furgoni da restituire." come="Oggi ne ho = furgoni attivi più i sostitutivi, meno quelli in officina, come nel Cruscotto. Dopo = oggi, meno quelli da restituire (anche quelli con la data passata e senza esito), più gli arrivi del piano." perche="Per decidere cosa restituire e dove spostare." />} titolo={`Abbiamo abbastanza furgoni${ds ? ` a ${ds}` : ""}?`}>
        <Voce><Detto xs={fraseFurgoni(vista, f, ds, dati.conRiconsegne, nonLetto)} /></Voce>
        <div className="mt-2"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
          <colgroup><col style={{ width: "22%" }} /><col /><col /><col style={{ width: "30%" }} /></colgroup>
          <thead><tr><Th primo>Station</Th><Th>Ne servono</Th><Th>Oggi ne ho</Th><Th>Dopo le restituzioni</Th></tr></thead>
          <tbody className="divide-y divide-line">{f.filter((x) => !ds || x.ds === ds).map((x) => <tr key={x.ds}><Primo><b className="font-bold">{x.ds}</b></Primo><Cella v={num(x.servono)} /><Cella v={num(x.ho)} d={differenza(x.ho, x.servono)} /><Cella v={dati.conRiconsegne ? num(x.dopo) : "—"} d={dati.conRiconsegne ? differenza(x.dopo, x.servono) : null} /></tr>)}</tbody>
          {!ds && <tfoot><tr className="border-t-2 border-brand"><Primo><b>Tutte</b></Primo><Cella v={num(insieme.servono)} /><Cella v={num(insieme.ho)} d={differenza(insieme.ho, insieme.servono)} /><Cella v={dati.conRiconsegne ? num(insieme.dopo) : "—"} d={dati.conRiconsegne ? differenza(insieme.dopo, insieme.servono) : null} /></tr></tfoot>}
        </table></div>
        {vista.arrivi > 0 && <Nota>Nel piano ne arrivano anche: {elenco(f.filter((x) => x.arrivi > 0 && (!ds || x.ds === ds)).map((x) => `${num(x.arrivi)} a ${x.ds}`))}. Li ho già aggiunti.</Nota>}
        {dati.conRiconsegne && vista.senzaEsito > 0 && <Nota><b className="text-ink">Da chiarire: {vista.senzaEsito === 1 ? "un furgone" : `${num(vista.senzaEsito)} furgoni`}.</b> {vista.senzaEsito === 1 ? "Doveva già essere restituito" : "Dovevano già essere restituiti"} e nessuno ha scritto com&apos;è andata. {vista.senzaEsito === 1 ? "Lo conto come uscito: se è" : "Li conto come usciti: se sono"} già fuori dal numero di oggi, alla fine ne restano {num((vista.dopo ?? 0) + vista.senzaEsito)}. <Link href="/vehicles/riconsegne" className="font-semibold text-brand underline">Scrivi com&apos;è andata</Link></Nota>}
        {dati.conRiconsegne && vista.arriviSenzaEsito > 0 && <Nota>{vista.arriviSenzaEsito === 1 ? "Un altro doveva già essere arrivato" : `Altri ${num(vista.arriviSenzaEsito)} dovevano già essere arrivati`}{ds ? "" : ` a ${elenco(f.filter((x) => x.arriviSenzaEsito > 0).map((x) => x.ds))}`}. Non li aggiungo: se ci sono, sono già nel numero di oggi.</Nota>}
        {avanti.length > 0 && dati.conRiconsegne && <div className="mt-3"><h3 className="text-[15px] font-semibold">Settimana per settimana</h3>
          <table className="mt-1 w-full table-fixed border-collapse" {...senzaTabelle}><colgroup><col style={{ width: "28%" }} /><col style={{ width: "19%" }} /><col style={{ width: "22%" }} /><col /></colgroup>
            <thead><tr><Th primo>Settimana</Th><Th>Ne servono</Th><Th>Ne avremo</Th><Th>Dove mancano</Th></tr></thead>
            <tbody className="divide-y divide-line">{avanti.map((w) => { const per = f.map((x) => ({ ds: x.ds, s: dati.amazon!.perDs[x.ds].settimane.find((y) => y.chiave === w.chiave)?.massime.ora ?? null, d: x.dopo })).filter((x) => !ds || x.ds === ds), s = per.every((x) => x.s !== null) ? per.reduce((a, x) => a + x.s!, 0) : null, giu = per.filter((x) => x.s !== null && x.d !== null && x.d < x.s);
              return <tr key={w.chiave}><Primo>{tra(w.dal, w.al).replace(/ (gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)/g, (m) => m.slice(0, 4))}</Primo><Cella v={num(s)} /><Cella v={num(vista.dopo)} d={differenza(vista.dopo, s)} /><td className="px-1 py-1.5 text-right text-[13.5px] font-semibold leading-snug">{giu.length ? giu.map((x) => <span key={x.ds} className="block text-danger">{num(x.s! - x.d!)} a {x.ds}</span>) : <span className="font-medium text-ink-muted">nessuna</span>}</td></tr>; })}</tbody></table>
          <Nota>Ogni riga è una settimana, non si sommano. Vale il giorno più pieno di ognuna.</Nota></div>}
      </Sezione>

      <Sezione id="persone" guida={<Guida cosa="Settimana per settimana: quante persone servono, quante ne resta se non si rinnova nessun contratto, e il minimo da rinnovare." da="Autisti e contratti in scadenza: organico HR, contratti dei somministrati, forecast." come="Servono = rotte previste × persone per rotta di oggi. I rinnovi si contano station per station." perche="Per decidere quanti contratti rinnovare, e dove." />} titolo={`Abbiamo abbastanza persone${ds ? ` a ${ds}` : ""}?`}>
        <Voce><Detto xs={frasePersone(xs, pers?.perDs ?? [], ds, (d) => addGiorni(d, -1))} /></Voce>
        {xs.length > 0 && <div className="mt-2"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
          <colgroup><col style={{ width: "30%" }} /><col /><col /><col /></colgroup>
          <thead><tr><Th primo>Settimana</Th><Th>Ne servono</Th><Th>Ne ho, senza rinnovi</Th><Th>Da rinnovare almeno</Th></tr></thead>
          <tbody className="divide-y divide-line">{xs.map((w) => <tr key={w.domenica}><Primo>{tra(w.domenica, addGiorni(w.domenica, 6)).replace(/ (gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)/g, (m) => m.slice(0, 4))}</Primo><Cella v={w.si ? num(w.servono) : "—"} /><Cella v={num(w.senzaRinnovi)} d={w.si ? differenza(w.senzaRinnovi, w.servono) : null} /><Cella v={!w.si ? "—" : w.rinnovi ? num(w.rinnovi) : "nessuno"} nota={w.si && w.mancano ? `e ne mancano ${num(w.mancano)}` : w.inScadenza ? `su ${num(w.inScadenza)} che finiscono` : undefined} /></tr>)}</tbody></table></div>}
        {pers && <Nota>{ds ? "" : "Chi avanza in una station non copre un'altra da solo: per questo i rinnovi servono anche quando il totale basta. "}{pers.fileAl && <><b className="text-ink">Il file dell&apos;agenzia è del {giorno(pers.fileAl)}</b>: i contratti già rinnovati dopo quel giorno qui non si vedono.</>} Il conto parte dalle rotte che Amazon ha dato oggi.</Nota>}
      </Sezione>

      <Decidiamo appalto="AMAZON" dati={dati} idee={idee} bozza={bozza} setBozza={setBozza} />
    </div>
  );
}

// ───────────────────────── GLS ─────────────────────────
function Gls({ dati, mezzo, setMezzo, bozza, setBozza }: { dati: DatiRiunione; mezzo: string | null; setMezzo: (x: string | null) => void } & ConBozza) {
  const g = dati.gls, [passo, setPasso] = useState<"settimana" | "mese">("settimana");
  const [scelto, setScelto] = useState<string | null>(null);
  if (!g) return <Sezione id="gls" titolo="GLS"><Voce>Adesso non riesco a leggere i mandati di GLS: ricarica la pagina tra un minuto.</Voce></Sezione>;
  const lista = passo === "settimana" ? g.settimane : g.mesi, finiti = lista.filter((p) => !p.inCorso), p = lista.find((x) => x.chiave === scelto) ?? (passo === "mese" ? lista.at(-1) : finiti.at(-1) ?? lista.at(-1));
  if (!p) return <Sezione id="gls" titolo="GLS"><Voce>Negli ultimi mesi non trovo nessun giorno lavorato nei mandati.</Voce></Sezione>;
  const i = lista.indexOf(p), prima = lista[i - 1] ?? null, meseOra = dati.oggi.slice(0, 7), rif = passo === "settimana" ? g.mesi.filter((m) => !m.inCorso && m.chiave < meseOra).at(-1) ?? null : null;
  const mezzi = ["VAN", "CASSONATO", "SPONDA", "MOTRICE", "NON ABBINATO"].filter((m) => lista.some((x) => x.mezzi.some((y) => y.gruppo === m)));
  const n = diMezzo(p, mezzo), a = primaDi(p, prima, mezzo), gPrima = giorniPrima(p, prima), b = diMezzo(rif, mezzo);
  const colonne: Colonna[] = lista.map((x) => { const v = diMezzo(x, mezzo)?.affidateRotta ?? null, ult = x.scorsa; return { id: x.chiave, sopra: passo === "mese" ? maiuscola(nomeMese(x.chiave)).slice(0, 3) : x.inCorso ? "questa" : ult ? "scorsa" : `${Number(x.dal.slice(8))}–${Number(x.al.slice(8))}`, sotto: passo === "mese" ? (x.inCorso ? `fino al ${Number(x.finoAl.slice(8))}` : x.chiave.slice(0, 4)) : x.inCorso ? `${x.giorni} ${x.giorni === 1 ? "giorno" : "giorni"}` : ult ? `${Number(x.dal.slice(8))}–${Number(x.al.slice(8))}` : nomeMese(x.al).slice(0, 3), ora: v, fatto: v, prima: null, stato: "finita", tenue: x.inCorso, etichetta: num1(v), parla: `${nomeGls(x)} ${tra(x.dal, x.al)}: ${num(v, 1)} spedizioni affidate a rotta` }; });
  const VOCI: { nome: string; sotto?: string; v: (x: NonNullable<typeof n>, giorni: number) => number | null }[] = [
    { nome: "Spedizioni affidate", sotto: "a rotta", v: (x) => x.affidateRotta }, { nome: "Stop di consegna", sotto: "a rotta", v: (x) => x.stopConsegne }, { nome: "Stop di ritiro", sotto: "a rotta", v: (x) => x.stopRitiri }, { nome: "Stop in tutto", sotto: "a rotta", v: (x) => (x.stopConsegne === null || x.stopRitiri === null ? null : x.stopConsegne + x.stopRitiri) },
    { nome: "Ritiri", sotto: "a rotta", v: (x) => x.ritiriRotta }, { nome: "Rotte", sotto: "al giorno", v: (x, g) => (g ? x.rotte / g : null) }, { nome: "Ritiri", sotto: "al giorno", v: (x, g) => (g ? x.ritiri / g : null) }, { nome: "Consegnate", sotto: "su 100", v: (x) => (x.performance === null ? null : x.performance * 100) },
  ];
  const vedi = (x: typeof n, giorni: number, v: (typeof VOCI)[number]) => (x ? v.v(x, giorni) : null);
  const finestra = g.giornata, dopo = g.finoAl.mandato;
  return (
    <>
      <div className="mt-3"><Scelta nome="Tipo di mezzo" voci={[{ id: "", nome: "Tutti" }, ...mezzi.map((m) => ({ id: m, nome: m === "NON ABBINATO" ? "Non abb." : NOME_MEZZO[m] }))]} scelta={mezzo ?? ""} cambia={(x) => setMezzo(x || null)} colonne={`0.8fr 0.7fr 1.25fr repeat(${Math.max(1, mezzi.length - 2)}, 1fr)`} /></div>
      <div className="mt-2.5 lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-4">
        <div>
          <div className="rounded-t-card border border-b-0 border-line bg-surface-raised px-2 pt-2.5">
            <div className="flex items-center justify-between gap-2 px-1"><p className="text-[13px] leading-tight text-ink-muted">Spedizioni affidate a ogni rotta. Tocca {passo === "settimana" ? "una settimana" : "un mese"}.</p><div className="w-[190px] shrink-0"><Scelta nome="Settimana o mese" voci={[{ id: "settimana", nome: "Settimana" }, { id: "mese", nome: "Mese" }]} scelta={passo} cambia={(x) => { setPasso(x); setScelto(null); }} /></div></div>
            <GraficoTocca nome="Spedizioni affidate a rotta" colonne={colonne} scelta={p.chiave} tocca={setScelto} />
          </div>
          <div className="rounded-b-card border-2 border-brand bg-surface-raised p-3 lg:p-4" aria-live="polite">
            <div className="flex items-center justify-between gap-2"><h2 className="text-[14px] font-medium leading-tight text-ink-muted"><b className="text-[16px] font-semibold text-ink">{nomeGls(p)}{mezzo ? `, ${NOME_MEZZO[mezzo].toLowerCase()}` : ""}</b> {tra(p.dal, p.inCorso ? p.finoAl : p.al)}</h2><Stato s={p.inCorso ? "in corso" : "finita"} mese={passo === "mese"} /></div>
            <Voce><Detto xs={fraseGls(p, prima, rif, mezzo, p.inCorso)} /></Voce>
            {n && <div className="mt-2.5"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
              <colgroup><col style={{ width: rif ? "31%" : "36%" }} /><col /><col />{rif && <col />}</colgroup>
              <thead><tr><Th primo>In media</Th><Th>{passo === "mese" ? maiuscola(nomeMese(p.chiave)) : p.inCorso ? "Questa" : "Settimana"}</Th><Th>{p.primaStessi ? "Stessi giorni prima" : prima ? (passo === "mese" ? maiuscola(nomeMese(prima.chiave)) : "Settimana prima") : "Prima"}</Th>{rif && <Th>{maiuscola(nomeMese(rif.chiave))}</Th>}</tr></thead>
              <tbody className="divide-y divide-line">{VOCI.map((v, k) => <tr key={k} className={k === 0 || k === 3 ? "bg-brand-light" : ""}><Primo sotto={v.sotto}>{v.nome}</Primo><Cella v={num1(vedi(n, p.giorni, v))} /><Cella v={num1(vedi(a, gPrima, v))} d={differenza(vedi(n, p.giorni, v), vedi(a, gPrima, v), { d: 1 })} />{rif && <Cella v={num1(vedi(b, rif.giorni, v))} d={differenza(vedi(n, p.giorni, v), vedi(b, rif.giorni, v), { d: 1 })} />}</tr>)}</tbody></table></div>}
            <Nota>I ritiri sono più degli stop perché a volte se ne fanno due nello stesso posto.{dopo ? ` I mandati arrivano fino al ${giorno(dopo)}.` : ""} Il confronto con un anno fa qui non c&apos;è.</Nota>
          </div>
        </div>
        <div className="mt-3 lg:mt-0"><Sezione id="mezzi" guida={<Guida cosa="Per ogni tipo di mezzo: rotte al giorno, e a ogni rotta spedizioni affidate, stop e ritiri." da="Mandati GLS e log giornaliero (che mezzo usava ogni palmare)." come="Sempre totale ÷ rotte. Stop in tutto = stop di consegna + stop di ritiro." perche="Un van e una motrice non si confrontano: ognuno ha il suo carico." />} titolo="Mezzo per mezzo">
          <Voce><Detto xs={fraseStop(p)} /></Voce>
          <div className="mt-2"><table className="w-full table-fixed border-collapse" {...senzaTabelle}>
            <colgroup><col style={{ width: "25%" }} /><col /><col /><col style={{ width: "24%" }} /><col style={{ width: "16%" }} /></colgroup>
            <thead><tr><Th primo>Mezzo</Th><Th>Rotte al giorno</Th><Th>Affidate a rotta</Th><Th>Stop a rotta</Th><Th>Ritiri a rotta</Th></tr></thead>
            <tbody className="divide-y divide-line">{p.mezzi.map((m) => <tr key={m.gruppo} className={mezzo === m.gruppo ? "bg-brand-light" : ""}><Primo>{NOME_MEZZO[m.gruppo] ?? m.gruppo}</Primo><Cella v={num1(m.n.rotte / p.giorni)} /><Cella v={num1(m.n.affidateRotta)} /><Cella v={m.n.stopConsegne === null || m.n.stopRitiri === null ? "—" : num1(m.n.stopConsegne + m.n.stopRitiri)} nota={`${num1(m.n.stopConsegne)} + ${num1(m.n.stopRitiri)}`} /><Cella v={num1(m.n.ritiriRotta)} /></tr>)}</tbody>
            <tfoot><tr className="border-t-2 border-brand"><Primo><b>Tutti</b></Primo><Cella v={num1(p.tutti.rotte / p.giorni)} /><Cella v={num1(p.tutti.affidateRotta)} /><Cella v={num1((p.tutti.stopConsegne ?? 0) + (p.tutti.stopRitiri ?? 0))} nota={`${num1(p.tutti.stopConsegne)} + ${num1(p.tutti.stopRitiri)}`} /><Cella v={num1(p.tutti.ritiriRotta)} /></tr></tfoot>
          </table></div>
          <Nota>Sotto gli stop: consegne + ritiri. «Non abbinato» sono le rotte di cui il log non dice il mezzo.</Nota>
        </Sezione></div>
      </div>
      <div className="mt-3 grid gap-3 lg:mt-4 lg:grid-cols-2 lg:items-start lg:gap-4">
        <Combinato g={finestra} />
        <Sezione id="penali" guida={<Guida cosa="Le penali di GLS mese per mese, con il motivo." da="Mandati GLS, tabella delle sanzioni." come="Una riga del mandato = una penale: qualche volta riguarda più spedizioni." perche="Per sapere quanto ci costano e perché." />} titolo="Oggi abbiamo avuto penali? Perché?">
          <Voce><Detto xs={frasePenali(g.penali, meseOra, g.stimaPenali)} /></Voce>
          {g.penali.length > 0 && <><table className="mt-2 w-full table-fixed border-collapse" {...senzaTabelle}><colgroup><col style={{ width: "46%" }} /><col /><col /></colgroup><thead><tr><Th primo>Mese</Th><Th>Penali</Th><Th>Euro</Th></tr></thead><tbody className="divide-y divide-line">{[...g.penali].reverse().map((m) => <tr key={m.mese}><Primo sotto={m.motivi[0] ? `${m.motivi[0].causale}: ${num(m.motivi[0].euro)} €` : undefined}>{maiuscola(nomeMese(m.mese))}</Primo><Cella v={num(m.quante)} /><Cella v={num(m.euro)} /></tr>)}</tbody><tfoot><tr className="border-t-2 border-brand"><Primo><b>In tutto</b></Primo><Cella v={num(g.penali.reduce((s, m) => s + m.quante, 0))} /><Cella v={num(g.penali.reduce((s, m) => s + m.euro, 0))} /></tr></tfoot></table>
            <div className="mt-3"><Esplodi id="penali-motivi" titolo={`Perché, a ${nomeMese(g.penali.at(-1)!.mese)}`} riassunto={<>{num(g.penali.at(-1)!.motivi.length)} motivi</>}><table className="w-full border-collapse" {...senzaTabelle}><thead><tr><Th primo>Motivo</Th><Th>Quante</Th><Th>Euro</Th></tr></thead><tbody className="divide-y divide-line">{g.penali.at(-1)!.motivi.map((m) => <tr key={m.causale}><Primo sotto={spiegaCausale(m.causale)}>{m.causale}</Primo><Cella v={num(m.quante)} /><Cella v={num(m.euro)} /></tr>)}</tbody><tfoot><tr className="border-t-2 border-brand"><Primo><b>Totale</b></Primo><Cella v={num(g.penali.at(-1)!.quante)} /><Cella v={num(g.penali.at(-1)!.euro)} /></tr></tfoot></table></Esplodi></div></>}
          <Nota>La stima è una media delle penali piccole: non comprende la resa mancata e l&apos;arretrato del lunedì. <a href="/costi/gls/mandati#stima" className="font-semibold text-brand underline">Come la calcolo</a></Nota>
        </Sezione>
        <Decidiamo appalto="GLS" dati={dati} idee={[]} bozza={bozza} setBozza={setBozza} />
      </div>
    </>
  );
}

/** I cinque motivi più frequenti e quelli da guardare; il resto sommato in «altri motivi», così il totale torna sempre. */
function inPochi<T extends { id: string; nome: string; quanti: number; daGuardare: boolean }>(xs: T[], intero: boolean): T[] {
  const tieni = xs.filter((m, i) => m.id !== "altro" && (i < 5 || m.daGuardare)), resto = xs.filter((m) => !tieni.includes(m));
  return intero || resto.length <= 1 ? xs : [...tieni, { ...resto[0], id: "altro", nome: "Altri motivi", quanti: resto.reduce((a, m) => a + m.quanti, 0), daGuardare: false }];
}

type Finestra = NonNullable<NonNullable<DatiRiunione["gls"]>["giornata"]>;
/** «Con i file consegne e ritiri vedi cosa abbiamo combinato»: cosa non è andato e perché. */
function Combinato({ g }: { g: Finestra | null }) {
  const [q, setQ] = useState<"ultimo" | "settimana" | "prima" | "mese">("ultimo"), [intero, setIntero] = useState(false);
  if (!g) return <Sezione id="giornata" titolo="Com'è andata la giornata?"><Voce>Non ho ancora le stampe delle consegne e dei ritiri: si caricano in «Carica i file GLS».</Voce></Sezione>;
  const x = g[q], nome = q === "ultimo" ? `${maiuscola(new Date(`${x.dal}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "long", timeZone: "UTC" }))} ${giorno(x.dal)}` : q === "mese" ? `A ${nomeMese(x.al)}` : (q === "settimana" && g.settimanaDiOggi) ? "Questa settimana" : (q === "settimana" ? g.unaIndietro : g.settimanaDiOggi) ? "La settimana scorsa" : `Nella settimana ${tra(x.dal, x.al)}`;
  const corta = (y: { dal: string; al: string }) => (y.dal.slice(0, 7) === y.al.slice(0, 7) ? `${Number(y.dal.slice(8))}–${Number(y.al.slice(8))} ${nomeMese(y.al).slice(0, 3)}` : `${Number(y.dal.slice(8))} ${nomeMese(y.dal).slice(0, 3)} – ${Number(y.al.slice(8))}`);
  const lista = (tutti: { id: string; nome: string; quanti: number; daGuardare: boolean }[], tot: number) => { const xs = inPochi(tutti, intero); return (
    <ul className="divide-y divide-line">{xs.map((m) => <li key={m.id} className={`flex justify-between gap-3 py-1.5 text-[14.5px] ${m.daGuardare ? "font-semibold text-warn" : ""}`}><span>{m.nome}</span><span className="tabular-nums">{num(m.quanti)}</span></li>)}<li className="flex justify-between gap-3 border-t-2 !border-brand py-1.5 text-[14.5px] font-semibold"><span>In tutto</span><span className="tabular-nums">{num(tot)}</span></li></ul>
  ); };
  const nascosti = !intero && [x.consegne?.perche ?? [], x.ritiri?.perche ?? []].some((l) => inPochi(l, false).length < l.length);
  const guarda = [...(x.consegne?.perche ?? []), ...(x.ritiri?.perche ?? [])].some((m) => m.daGuardare);
  return (
    <Sezione id="giornata" titolo="Cosa abbiamo combinato?" guida={<Guida cosa="Quante consegne e quanti ritiri avevamo, quanti ne abbiamo fatti, e perché gli altri no." da="I file di GLS: le stampe delle consegne e dei ritiri di ogni giorno." come="Il motivo è quello scritto da chi consegna sul palmare, contato per tipo. Nessun nome si salva." perche="Per capire cosa dipende da noi." />}>
      <div className="mt-2"><Scelta nome="Periodo" voci={[{ id: "ultimo", nome: `Il ${Number(g.ultimo.dal.slice(8))}` }, { id: "settimana", nome: corta(g.settimana) }, { id: "prima", nome: corta(g.prima) }, { id: "mese", nome: maiuscola(nomeMese(g.mese.al)) }]} scelta={q} cambia={setQ} /></div>
      <Voce><Detto xs={fraseGiornata(x, nome)} /></Voce>
      <div className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2">
        {x.consegne && <div><h3 className="text-[15px] font-semibold">Consegne non fatte: perché</h3>{lista(x.consegne.perche, x.consegne.da - x.consegne.fatte)}</div>}
        {x.ritiri && <div><h3 className="text-[15px] font-semibold">Ritiri non fatti: perché</h3>{lista(x.ritiri.perche, x.ritiri.da - x.ritiri.fatte)}</div>}
      </div>
      {(nascosti || intero) && <button type="button" onClick={() => setIntero(!intero)} className="mt-1 text-[14px] font-semibold text-brand underline">{intero ? "Mostra solo i principali" : "Mostra tutti i motivi"}</button>}
      <Nota>{guarda ? "In arancione quello che dipende da noi o che nessuno ha spiegato. " : ""}Il sabato le stampe non ci sono. Hanno qualche ritiro in più del mandato.</Nota>
    </Sezione>
  );
}

// ───────────────────────── il testo da copiare ─────────────────────────
const righe = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join("\n");
const inFila = (xs: Pezzo[][]) => xs.map(inTesto).join(" ").replace(/\s+/g, " ").trim();
const deciso = (dati: DatiRiunione, appalto: string) => { const xs = (dati.decisioni ?? []).filter((d) => d.appalto === appalto && d.stato === "APERTA"); return xs.length ? `\nDeciso:\n${xs.map((d) => `• ${d.testo}${d.chi ? ` (${d.chi})` : ""}${d.entro ? `, entro ${giorno(d.entro)}` : ""}`).join("\n")}` : null; };
export function testoAmazon(dati: DatiRiunione, ds: string | null): string {
  const s = dati.amazon ? (ds ? dati.amazon.perDs[ds] : dati.amazon.tutte) : null, z = s?.settimane.findIndex((p) => p.stato === "in corso") ?? -1, f = dati.furgoni, uno = ds ? f.find((x) => x.ds === ds)! : null;
  const vista = uno ?? furgoniInsieme(f);
  const xs = dati.persone ? (ds ? dati.persone.perDs.find((p) => p.ds === ds)?.settimane ?? [] : dati.persone.tutte) : [];
  return righe([`Amazon${ds ? ` ${ds}` : ""}, riunione del ${giorno(dati.oggi)}`, ...(s ? [z - 1, z, z + 1].filter((i) => s.settimane[i]).map((i) => `• ${inFila(frasiAmazon(s.settimane[i], i - z))}`) : []), ...(s ? s.mesi.filter((m) => m.stato === "prevista").map((m) => `• ${inFila(frasiAmazon(m, 1))}`) : []), `• Furgoni. ${inTesto(fraseFurgoni(vista, f, ds, dati.conRiconsegne))}`, `• Persone. ${inTesto(frasePersone(xs, dati.persone?.perDs ?? [], ds, (d) => addGiorni(d, -1)))}`, deciso(dati, "AMAZON")]);
}
export function testoGls(dati: DatiRiunione): string {
  const g = dati.gls; if (!g) return "GLS: adesso non riesco a leggere i mandati.";
  const w = g.settimane.filter((p) => !p.inCorso).at(-1), i = w ? g.settimane.indexOf(w) : -1, m = g.mesi.filter((x) => !x.inCorso).at(-1) ?? null;
  return righe([`GLS, riunione del ${giorno(dati.oggi)}`, w && `• ${inTesto(fraseGls(w, g.settimane[i - 1] ?? null, m, null, false))}`, w && `• ${inTesto(fraseStop(w))}`, g.giornata && `• ${inTesto(fraseGiornata(g.giornata.ultimo, `Il ${giorno(g.giornata.ultimo.dal)}`))}`, `• Penali. ${inTesto(frasePenali(g.penali, dati.oggi.slice(0, 7)))}`, deciso(dati, "GLS")]);
}
