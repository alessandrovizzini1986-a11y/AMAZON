"use client";

import { Fragment, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { addebitiPerPersona, type FineAnno, type ValoreAssenza, NOME_ADDEBITO, type Addebito, type TipoAddebito, CATEGORIE, COEFF_COSTO_AZIENDA, COEFF_SENZA_RATEI_FERIE, COEFF_FONTE, type RateoFerie, costo, piuStraordinari, type Gruppo, type OrePersona, type RateiPersona, type TotaleMese, type VoceMese } from "@/domain/personale/buste";
import { FerieFineAnno } from "./FerieFineAnno";
import { Guida } from "@/components/Guida";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { dsAmazon } from "@/domain/fatture/fatturato";
import Link from "next/link";
import { BadgeDato } from "@/components/BadgeDato";
import type { InfoDato } from "@/domain/statoDato";
import { Esplodi } from "@/components/Esplodi";
import { LineeMese, VediNumeri } from "@/components/panoramica/Grafici";
import { SERIE } from "@/components/panoramica/colori";
import { fraseDistanza, mesiCostoConto, mesiPerGrafico, pagatoETolto, riferimento, totaleAndamentoFerie, totaliVoci, vociInTesta, type RigaCostoConto } from "./sintesi";
import { CostoConto } from "./CostoConto";
import { quante, sommaDi } from "@/domain/righeTotale";

/** Il nome apre nell'archivio dei cedolini tutti i cedolini della persona (stesso codice). Per GLS l'archivio non ha buste. */
const nomeBusta = (codice: string, nome: string, gls: boolean) => gls || !codice ? nome : <Link className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice })}`} onClick={(e) => e.stopPropagation()}>{nome}</Link>;
import { fineAnnoDaRighe, perChiave, spacchetta, type FineAnnoRiga, type Pacco } from "./pacco";

type OreStation = { mese: string; station: string; gruppo: Gruppo; persone: number; oreLav: number; oreStr: number; oreMagg: number; conStr: number };
type FerieStation = { mese: string; station: string; gruppo: Gruppo; unita: "GG" | "ORE"; persone: number; ferie: number; rol: number; exfest: number; oltre: number; negativi: number };
export type DatiBuste = {
  totali: TotaleMese[]; oreStation: OreStation[];
  // righe lunghe: arrivano impacchettate (vedi pacco.ts) e si riaprono qui sotto, una volta sola
  voci: Pacco<VoceMese>;
  oreStr: Pacco<Pick<OrePersona, "mese" | "station" | "gruppo" | "codice" | "nome" | "oreLav" | "oreStr">>;
  ferieStation: FerieStation[]; addebiti: Addebito[]; ferieUltime: Pacco<RateiPersona>; fineAnno: Pacco<FineAnnoRiga>; valoriAssenze: Pacco<ValoreAssenza & { k: string }>; rateiFerie: RateoFerie[]; stime: Pacco<Stima & { k: string }>; rotte: { mese: string; station: string; gruppo: Gruppo; rotte: number }[];
  /** Fatturato Amazon per «AAAA-MM|DS» (imponibile delle fatture, come i ricavi del Conto economico): solo nella scheda Costo di Amazon. */
  ricavi?: Record<string, number>;
  /** Costo dei dipendenti Amazon com'è nel Conto economico, per mese e DS: solo nella scheda Costo di Amazon. null = non si è letto. */
  costoConto?: RigaCostoConto[] | null;
};
type Stima = { mese: string; ferie: number | null; rol: number | null; exfest: number | null };
/** Righe mostrate subito nelle tabelle per persona: le altre si aprono con il pulsante sotto la tabella. */
export const RIGHE_SUBITO = 20;
export type SchedaBuste = "COSTO" | "VOCI" | "ORE" | "FERIE" | "MULTE";
type Misura = "STIMATO" | "LORDO" | "TESTA" | "ROTTA" | "TESTE";

const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const mb = (m: string) => `${MESI[Number(m.slice(5)) - 1]}`;
const eur = (x: number) => x.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const n0 = (x: number) => Math.round(x).toLocaleString("it-IT");
const n1 = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1 });
const unita = (u: "GG" | "ORE") => (u === "GG" ? "gg" : "h");

type TestoGuida = { cosa: string; da: string; come?: string; perche?: string; fonte?: { href: string; nome: string } };
function Riquadro({ titolo, sotto, guida, children, id }: { titolo: string; sotto?: React.ReactNode; guida?: TestoGuida; children: React.ReactNode; id?: string }) {
  return <section id={id} className="card flex scroll-mt-4 flex-col gap-2 p-4"><div><h2 className="text-base font-semibold">{titolo}{guida && <Guida {...guida} />}</h2>{sotto && <p className="text-xs text-slate-500">{sotto}</p>}</div>{children}</section>;
}
/** Come Riquadro, ma chiuso: nel riassunto i numeri che contano, dentro la spiegazione e la tabella. */
function Sezione({ titolo, riassunto, sotto, guida, children, id }: { titolo: string; riassunto?: React.ReactNode; sotto?: React.ReactNode; guida: TestoGuida; children: React.ReactNode; id: string }) {
  return <Esplodi id={id} titolo={titolo} riassunto={riassunto}><div className="flex flex-col gap-2"><div className="text-xs text-slate-500">{sotto}<Guida {...guida} /></div>{children}</div></Esplodi>;
}
/**
 * Tessera di sintesi. Con `href` (ancora della tabella o pagina filtrata) o `onClick` (sceglie la misura o il periodo della
 * tabella sotto e ci porta) il numero apre il suo dettaglio; con `anteprima` mostra le prime righe passandoci sopra o col tocco.
 */
function Tessera({ titolo, valore, nota, guida, href, onClick, anteprima, totaleRighe, notaHref, peso, badge }: { titolo: string; valore: string; nota?: string; guida?: TestoGuida; href?: string; onClick?: () => void; anteprima?: [string, string][]; totaleRighe?: number; notaHref?: string; /** il peso dell'importo, in piccolo: «12,4 % del fatturato» */ peso?: string; /** periodo, fonte e stato del numero (review 15/12/2026) */ badge?: InfoDato }) {
  const v = <>{valore}<span aria-hidden className="ml-1 text-sm font-normal text-slate-400">›</span></>;
  const cls = "block text-left text-2xl font-semibold text-slate-900 hover:underline";
  const aria = `${titolo}: ${valore}. Apri il dettaglio`;
  const altri = totaleRighe !== undefined && anteprima ? totaleRighe - anteprima.length : 0;
  return (
    <div className="group card relative p-3">
      <div className="text-xs text-slate-500">{titolo}{guida && <Guida {...guida} />}</div>
      {badge && <div className="mt-0.5"><BadgeDato info={badge} /></div>}
      {onClick ? <button type="button" className={cls} onClick={onClick} aria-label={aria}>{v}</button>
        : href ? (href.startsWith("#") ? <a href={href} className={cls} aria-label={aria}>{v}</a> : <Link href={href} className={cls} aria-label={aria}>{v}</Link>)
        : <div className="text-2xl font-semibold text-slate-900">{valore}</div>}
      {peso && <div className="text-xs text-ink-muted">{peso}</div>}
      {nota && (notaHref ? <Link href={notaHref} className="text-xs text-brand underline">{nota}</Link> : <div className="text-xs text-slate-500">{nota}</div>)}
      {anteprima && anteprima.length > 0 && (
        <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
          {anteprima.map(([a, b], i) => <span key={`${a}|${i}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
          {altri > 0 && <span className="mt-1 block text-xs text-ink-muted">e altri {altri}: tocca il numero per vederli tutti</span>}
        </div>
      )}
    </div>
  );
}
/** Porta alla sezione con quell'id dopo che la pagina ha applicato il filtro scelto; se è chiusa la apre (qui non c'è un'ancora nell'indirizzo che lo faccia). */
const vaiA = (id: string) => setTimeout(() => {
  const el = document.getElementById(id);
  for (let x: HTMLElement | null = el; x; x = x.parentElement) if (x instanceof HTMLDetailsElement) x.open = true;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}, 30);
const Tab = ({ children }: { children: React.ReactNode }) => <div className="overflow-x-auto"><table className="w-full text-sm">{children}</table></div>;
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap";
const thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100 whitespace-nowrap";
const tdn = td + " text-right tabular-nums";

/** `scheda` la sceglie la pagina (un indirizzo per scheda): qui arrivano solo i dati che servono a quella. */
export function BusteClient({ dati: arrivati, gls, scheda }: { dati: DatiBuste; gls: boolean; scheda: SchedaBuste }) {
  const dati = useMemo(() => ({
    ...arrivati, voci: spacchetta(arrivati.voci), oreStr: spacchetta(arrivati.oreStr), ferieUltime: spacchetta(arrivati.ferieUltime),
    fineAnno: fineAnnoDaRighe(spacchetta(arrivati.fineAnno)), valoriAssenze: perChiave(spacchetta(arrivati.valoriAssenze)) as Record<string, ValoreAssenza>, stime: perChiave(spacchetta(arrivati.stime)) as Record<string, Stima>,
  }), [arrivati]);
  const [gruppo, setGruppo] = useState<Gruppo>("SIC");
  const [station, setStation] = useState<string>("TUTTE");
  const [misura, setMisura] = useState<Misura>("STIMATO");
  const [aperta, setAperta] = useState<string | null>(null);
  const [periodoStr, setPeriodoStr] = useState<string>("ANNO");
  const [persAperta, setPersAperta] = useState<string | null>(null);
  const [meseMulte, setMeseMulte] = useState<string>("ANNO");
  const annoScelto = useSearchParams().get("anno");

  const g = gls ? "SIC" : gruppo;
  const stations = useMemo(() => [...new Set(dati.totali.map((t) => t.station))].sort(), [dati.totali]);
  const mesi = useMemo(() => [...new Set(dati.totali.filter((t) => t.gruppo === g).map((t) => t.mese))].sort(), [dati.totali, g]);
  const nelFiltro = <T extends { station: string; gruppo: Gruppo }>(x: T) => x.gruppo === g && (station === "TUTTE" || x.station === station);
  const tot = dati.totali.filter(nelFiltro), voci = dati.voci.filter(nelFiltro);
  const ultimo = mesi[mesi.length - 1];
  // periodo dei numeri: la busta di un mese o le buste dall'inizio dell'anno all'ultima caricata
  const pBusta = (m?: string) => (m ? `busta di ${mb(m)} ${m.slice(0, 4)}` : undefined);
  const pAnno = mesi.length ? `buste ${mb(mesi[0])}–${mb(ultimo)} ${ultimo.slice(0, 4)}` : undefined;
  const FONTE = gls ? "buste GLS (LUL)" : g === "SIC" ? "buste SIC (LUL)" : "cedolini dell'agenzia";
  const misure: [Misura, string][] = g === "SIC" ? [["STIMATO", "Costo azienda stimato"], ["LORDO", "Lordo in busta"], ["TESTA", gls ? "Costo per persona" : "Costo stimato per persona"], ["ROTTA", "Costo stimato per giornata"], ["TESTE", "Persone in busta"]] : [["LORDO", "Lordo in busta"], ["TESTA", "Lordo per persona"], ["TESTE", "Persone in busta"]];
  const mis = misure.some(([k]) => k === misura) ? misura : misure[0][0];

  const valore = (righe: TotaleMese[], m: Misura) => {
    if (!righe.length) return null;
    const c = costo(righe, dati.voci, dati.rateiFerie);
    const base = g === "SIC" ? c.stimato ?? 0 : c.lordo;
    if (m === "STIMATO") return c.stimato;
    if (m === "LORDO") return c.lordo;
    if (m === "TESTE") return righe.length > 1 && new Set(righe.map((r) => r.mese)).size > 1 ? c.teste / new Set(righe.map((r) => r.mese)).size : c.teste;
    if (m === "TESTA") return c.teste ? base / c.teste : null;
    const rotte = dati.rotte.filter((r) => r.gruppo === "SIC" && righe.some((t) => t.mese === r.mese && t.station === r.station)).reduce((a, r) => a + r.rotte, 0);
    return rotte ? base / rotte : null;
  };
  const fmt = (x: number | null, m: Misura) => (x === null ? "—" : m === "TESTE" ? n0(x) : m === "ROTTA" || m === "TESTA" ? eur(x) : eur(x));
  // Peso sul fatturato (docs/ux-guida/PROMPT_percentuali.md): fatturato Amazon delle stesse DS e degli stessi mesi delle righe.
  // Se manca anche una sola coppia mese–DS (mese non fatturato) la base non è completa: niente percentuale.
  const fatturato = (righe: TotaleMese[]) => {
    if (!dati.ricavi || !righe.length) return null;
    const coppie = new Set(righe.map((r) => `${r.mese}|${dsAmazon(r.station)}`));
    let t = 0;
    for (const k of coppie) { const v = dati.ricavi[k]; if (!v) return null; t += v; }
    return t;
  };
  // il costo su cui si calcola il peso: per persona e per giornata la percentuale è la stessa del costo totale
  // (costo e fatturato divisi per lo stesso numero), le persone in busta non sono euro
  const costoDi = (righe: TotaleMese[], m: Misura) => (m === "TESTE" ? null : valore(righe, m === "TESTA" || m === "ROTTA" ? (g === "SIC" ? "STIMATO" : "LORDO") : m));

  // la station scelta può non avere le buste dell'ultimo mese: il numero manca, non è zero
  const haUltimo = tot.some((t) => t.mese === ultimo);
  const costoUltimo = costo(tot.filter((t) => t.mese === ultimo), dati.voci, dati.rateiFerie), costoAnno = costo(tot, dati.voci, dati.rateiFerie);
  // le tessere del costo portano alla tabella per station con la misura giusta; «persone in busta» all'Archivio buste di quel mese
  const allaTabella = (m: Misura) => () => { setMisura(m); vaiA("buste-costo-station"); };
  const fattUltimo = fatturato(tot.filter((t) => t.mese === ultimo)), fattAnno = fatturato(tot);
  const costoBase = g === "SIC" ? costoUltimo.stimato : costoUltimo.lordo;
  // dipendenti Amazon: in testa il costo del Conto economico, sotto la stima dalle buste (GLS e somministrati come prima)
  const conConto = scheda === "COSTO" && !gls && g === "SIC" && dati.costoConto !== undefined;
  const mesiConto = conConto && dati.costoConto ? mesiCostoConto(dati.costoConto, mesi.map((m) => ({ mese: m, stima: valore(tot.filter((t) => t.mese === m), "STIMATO") })), station) : null;
  const distanza = fraseDistanza(mesiConto?.find((x) => x.mese === ultimo) ?? null);
  const pesi = (...p: string[]) => p.filter(Boolean).join(" · ") || undefined;
  const archivioMese = gls || !ultimo ? undefined : `/personale-buste/archivio?${new URLSearchParams({ mese: ultimo, gruppo: g, station: station === "TUTTE" ? "tutte" : station, vista: "persone" })}`;

  // la station si sceglie dopo i numeri in testa (in Ferie e in Multe resta sopra, com'era)
  const filtroStation = !gls && <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station"><option value="TUTTE">Tutte le station</option>{stations.map((s) => <option key={s}>{s}</option>)}</select>;
  const sceltaStation = filtroStation && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-xs font-semibold text-ink-muted">Station</span>{filtroStation}</div>;
  const inTesta = scheda === "VOCI" ? vociInTesta(voci, mesi) : [];
  const perGrafico = mesiPerGrafico(tot, mesi), totVoci = scheda === "VOCI" ? pagatoETolto(voci) : null, nomeFile = `${gls ? "GLS" : g}${station === "TUTTE" ? "" : ` ${station}`}`;
  // sotto i grafici: un mese non pieno ha l'asterisco, con il motivo in fondo
  const etMese = (m: string) => `${mb(m)} ${m.slice(0, 4)}${perGrafico.find((x) => x.chiave === m)?.pieno === false ? " *" : ""}`;
  const notaMesi = perGrafico.filter((m) => !m.pieno).map((m) => `* ${mb(m.chiave)}: ${m.nota}`).join(" ") || undefined;
  // per il riassunto della tabella: la station che da inizio anno costa di più (stessa misura delle tessere)
  const baseAnno: Misura = g === "SIC" ? "STIMATO" : "LORDO";
  const cara = stations.map((s) => ({ s, v: valore(dati.totali.filter((t) => t.gruppo === g && t.station === s), baseAnno) ?? 0 })).sort((a, b) => b.v - a.v)[0];

  return (
    <div className="flex flex-col gap-5">
      {/* SIC o STD cambia tutti i numeri: resta sopra, in una riga piccola, con scritto a cosa si riferiscono */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {!gls && (["SIC", "STD"] as Gruppo[]).map((x) => <button key={x} type="button" aria-pressed={gruppo === x} className={`inline-flex min-h-9 items-center rounded-full border px-3 text-xs font-semibold ${gruppo === x ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`} onClick={() => setGruppo(x)}>{x}</button>)}
        <span className="min-w-0 text-ink-muted">{riferimento({ gls, gruppo: g, station, mesi: mesi.filter((m) => tot.some((t) => t.mese === m)) })}</span>
        {(scheda === "FERIE" || scheda === "MULTE") && filtroStation}
      </div>

      {scheda === "COSTO" && (
        <>
          {conConto && <>
            <CostoConto mesi={mesiConto} ultimo={ultimo} station={station} anno={ultimo?.slice(0, 4) ?? ""} fatturato={fattUltimo} />
            {sceltaStation}
            <div>
              <h2 className="text-[19px] font-semibold">La stima dalle buste: di cosa è fatto il costo</h2>
              <p className="text-sm text-ink-muted">{distanza ? `${distanza} ` : ""}Composizione, costo per persona e costo per giornata qui sotto sono tutti fatti sulla stima dalle buste.</p>
            </div>
          </>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tessera guida={g === "SIC" ? { cosa: "Quanto è costato all'azienda il personale SIC nell'ultima busta caricata. È una stima.", da: "Le buste paga caricate ogni mese (LUL).", come: "(Lordo di competenza + quota TFR) per un coefficiente che aggiunge contributi, INAIL e ratei di 13ª e 14ª, più il rateo di ferie e permessi del mese. I numeri esatti sono scritti nel riquadro qui sotto. Tocca il numero per la tabella per station e mese; tocca «persone in busta» per l'elenco dei cedolini del mese nell'archivio dei cedolini. Sotto, in piccolo, il peso sul fatturato Amazon delle stesse station e dello stesso mese (imponibile delle fatture, come i ricavi del Conto economico); se il mese non è ancora fatturato non compare.", perche: "Dà il costo del mese subito, senza aspettare il report delle paghe." } : { cosa: "Il totale lordo delle buste degli STD nell'ultimo mese caricato.", da: "I cedolini dell'agenzia caricati ogni mese.", come: "Somma del lordo di tutte le buste del mese. Tocca il numero per la tabella per station e mese; tocca «persone in busta» per l'elenco dei cedolini del mese nell'archivio dei cedolini. Sotto, in piccolo, il peso sul fatturato Amazon delle stesse station e dello stesso mese (imponibile delle fatture, come i ricavi del Conto economico); se il mese non è ancora fatturato non compare.", perche: "Serve a capire le voci pagate ai somministrati. Il costo per noi è la fattura dell'agenzia." }} badge={{ stato: g === "SIC" ? "stima" : "definitivo", periodo: pBusta(ultimo), fonte: FONTE, nota: g !== "SIC" ? undefined : `Costo azienda stimato dalla busta con i coefficienti: ${conConto ? "il costo è quello del Conto economico, qui sopra." : "il costo vero è nel report payroll (Costo del personale Amazon → Consuntivo)."}` }} titolo={`${g === "SIC" ? "Costo azienda stimato" : "Lordo in busta"} · ${mb(ultimo)}`} valore={!haUltimo ? "—" : eur(g === "SIC" ? costoUltimo.stimato ?? 0 : costoUltimo.lordo)} peso={fmtQuota(quota(costoBase, fattUltimo)) || undefined} nota={haUltimo ? `${n0(costoUltimo.teste)} persone in busta` : "nessuna busta in questo mese"} notaHref={archivioMese} onClick={allaTabella(g === "SIC" ? "STIMATO" : "LORDO")} />
            <Tessera guida={g === "SIC" ? { cosa: "Il costo azienda stimato dei SIC, sommando tutte le buste dell'anno caricate.", da: "Le buste paga caricate ogni mese (LUL).", come: "Somma del costo stimato di ogni mese, calcolato come nella tessera accanto. Tocca il numero per la tabella per station e mese (colonna Anno). Sotto, in piccolo, il peso sul fatturato Amazon delle stesse station e degli stessi mesi; se un mese non è ancora fatturato non compare.", perche: "Dà l'ordine di grandezza del costo dell'anno." } : { cosa: "Il lordo delle buste degli STD, sommando tutti i mesi dell'anno caricati.", da: "I cedolini dell'agenzia caricati ogni mese.", come: "Somma del lordo di tutte le buste dell'anno. Tocca il numero per la tabella per station e mese (colonna Anno). Sotto, in piccolo, il peso sul fatturato Amazon delle stesse station e degli stessi mesi; se un mese non è ancora fatturato non compare.", perche: "Dà l'ordine di grandezza dell'anno." }} badge={{ stato: g === "SIC" ? "stima" : "definitivo", periodo: pAnno, fonte: FONTE }} titolo={`Da inizio anno (${mesi.length} buste)`} valore={eur(g === "SIC" ? costoAnno.stimato ?? 0 : costoAnno.lordo)} peso={fmtQuota(quota(g === "SIC" ? costoAnno.stimato : costoAnno.lordo, fattAnno)) || undefined} onClick={allaTabella(g === "SIC" ? "STIMATO" : "LORDO")} />
            <Tessera guida={{ cosa: "Il totale lordo pagato nelle buste dell'ultimo mese e, sotto, la parte che è davvero del mese.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Lordo = somma del lordo di tutte le buste. Di competenza = lordo meno le voci pagate una volta (13ª e 14ª, ferie liquidate, TFR a chi esce) e meno gli anticipi per conto dell'INPS. Tocca il numero per la tabella per station e mese con il lordo in busta. Sotto, in piccolo, il peso sul fatturato Amazon dello stesso mese e, per i SIC, la quota sul costo azienda stimato.", perche: "Il lordo di competenza è la base da cui parte la stima del costo." }} badge={{ stato: "definitivo", periodo: pBusta(ultimo), fonte: FONTE }} titolo="Lordo in busta · ultimo mese" valore={haUltimo ? eur(costoUltimo.lordo) : "—"} peso={pesi(fmtQuota(quota(costoUltimo.lordo, fattUltimo)), g === "SIC" ? fmtQuota(quota(costoUltimo.lordo, costoUltimo.stimato), "del costo stimato") : "")} nota={haUltimo ? `di cui di competenza ${eur(costoUltimo.competenza)}` : undefined} onClick={allaTabella("LORDO")} />
            <Tessera guida={g === "SIC" ? { cosa: "Il TFR maturato dai SIC nell'ultimo mese.", da: "Le buste paga caricate ogni mese (LUL).", come: "Somma della quota TFR scritta in ogni busta del mese. Tocca il numero per i totali per voce delle buste del mese nell'archivio dei cedolini. Sotto, in piccolo, il peso sul fatturato Amazon dello stesso mese e la quota sul costo azienda stimato.", perche: "Il TFR non è nel lordo ma è un costo: per questo entra nella stima." } : { cosa: "Un promemoria: per gli STD il costo vero non è la busta ma la fattura dell'agenzia.", da: "Le fatture dell'agenzia, che trovi in Costo del personale Amazon.", come: "Tocca il numero per il consuntivo in Costo del personale Amazon, con la fattura dell'agenzia.", perche: "Evita di leggere il lordo degli STD come se fosse il nostro costo." }} badge={g === "SIC" ? { stato: "definitivo", periodo: pBusta(ultimo), fonte: FONTE } : undefined} titolo={g === "SIC" ? "Quota TFR · ultimo mese" : "Costo vero degli STD"} valore={g === "SIC" ? (haUltimo ? eur(costoUltimo.tfr) : "—") : "fattura agenzia"} peso={g === "SIC" ? pesi(fmtQuota(quota(costoUltimo.tfr, fattUltimo)), fmtQuota(quota(costoUltimo.tfr, costoUltimo.stimato), "del costo stimato")) : undefined} nota={g === "SIC" ? undefined : "vedi Costo del personale Amazon"} href={g === "SIC" ? archivioMese?.replace("vista=persone", "vista=voci") : "/costi/consuntivo"} />
          </div>
          {!conConto && sceltaStation}
          <Riquadro titolo={conConto ? "La stima, mese per mese" : "Quanto costa, mese per mese"} guida={{ cosa: g === "SIC" ? "Il costo azienda stimato e il lordo in busta, un punto per ogni mese della busta." : "Il lordo delle buste degli STD, un punto per ogni mese della busta.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Gli stessi numeri della tabella per station e mese qui sotto, riga del totale (o della station scelta). Se in un mese mancano le buste di una station che prima c'era, il pallino è vuoto: quel mese non si confronta con gli altri.", perche: "Fa vedere subito se il costo sale o scende." }}>
            <LineeMese mesi={perGrafico} formato="euro" descrizione={`${g === "SIC" ? "Costo azienda stimato e lordo in busta" : "Lordo in busta"}, mese per mese`} serie={[...(g === "SIC" ? [{ nome: "Costo azienda stimato", colore: SERIE[0], valori: mesi.map((m) => valore(tot.filter((t) => t.mese === m), "STIMATO")) }] : []), { nome: "Lordo in busta", colore: SERIE[1], valori: mesi.map((m) => valore(tot.filter((t) => t.mese === m), "LORDO")) }]} />
            <VediNumeri file={`Costo del personale ${nomeFile} ${ultimo?.slice(0, 4) ?? ""}`} colonne={["Mese della busta", ...(g === "SIC" ? ["Costo azienda stimato"] : []), "Lordo in busta", "Persone in busta"]} formati={[null, ...(g === "SIC" ? ["euro" as const] : []), "euro", "numero"]}
              righe={perGrafico.map((m) => { const r = tot.filter((t) => t.mese === m.chiave); return [etMese(m.chiave), ...(g === "SIC" ? [valore(r, "STIMATO")] : []), valore(r, "LORDO"), valore(r, "TESTE")]; })}
              totale={["Totale", ...(g === "SIC" ? [costoAnno.stimato] : []), costoAnno.lordo, null]} nota={notaMesi} />
          </Riquadro>
          <Sezione id="buste-costo-station" riassunto={cara && cara.v > 0 ? `${station !== "TUTTE" || stations.length === 1 ? `${station !== "TUTTE" ? `Qui solo ${station}: d` : "D"}a inizio anno ${tot.length ? eur(valore(tot, baseAnno) ?? 0) : "—"} di ${g === "SIC" ? "costo stimato" : "lordo"}. ` : stations.length > 1 ? `${stations.length} station, ${mesi.length} ${mesi.length === 1 ? "busta" : "buste"}. Da inizio anno la più cara è ${cara.s}: ${eur(cara.v)}. ` : ""}Costo${g === "SIC" ? " stimato" : ""}, lordo, costo per persona e persone in busta.` : "Una riga per station, una colonna per mese."} guida={{ cosa: "Una riga per station e una colonna per mese della busta. Con i pulsanti scegli cosa vedere: costo stimato, lordo, costo per persona, costo stimato per giornata lavorata o persone in busta.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Le giornate del costo per giornata vengono dal calendario presenze delle buste.", come: "Il costo stimato è spiegato sotto il titolo. Costo per persona = costo stimato diviso le persone in busta. Costo per giornata = costo stimato diviso le giornate lavorate dei SIC dello stesso mese. Non è il Costo per rotta di Soldi (solo driver, costo dal payroll) né quello del Cruscotto (diviso le rotte fatturate). In piccolo sotto ogni importo, Amazon: il peso sul fatturato della stessa station e dello stesso mese (nella colonna Anno, dei mesi dell'anno; nella riga Totale, di tutte le DS), cioè l'imponibile delle fatture Amazon come nei ricavi del Conto economico; per persona e per giornata la percentuale è la stessa del costo totale, perché costo e fatturato si dividono per lo stesso numero. Se un mese non è ancora fatturato la percentuale non c'è. GLS, senza fattura: la quota della station sul costo di tutte le station dello stesso mese.", perche: "Fa confrontare le station tra loro e vedere come cambia il costo nei mesi." }} titolo="Per station e mese della busta" sotto={g === "SIC"
            ? <>Costo azienda stimato = (lordo di competenza + quota TFR) × {COEFF_SENZA_RATEI_FERIE.toLocaleString("it-IT")} + rateo di ferie e permessi del mese. Il coefficiente aggiunge contributi, INAIL e ratei di 13ª e 14ª ed è ricavato dai {COEFF_FONTE}. Il rateo ferie è il maturato meno il goduto del mese, persona per persona, al valore dell&apos;anagrafica dei costi: scende quando si smaltiscono ferie. Dove non si può calcolare (gennaio, GLS) vale il coefficiente tutto compreso {COEFF_COSTO_AZIENDA.toLocaleString("it-IT")}. Il lordo di competenza toglie le voci pagate una volta (13ª/14ª, ferie liquidate, TFR a chi esce) e gli anticipi per conto INPS. {conConto ? "Il costo è quello del Conto economico, qui sopra." : "Il costo vero è in Costo del personale Amazon → Consuntivo, nei mesi in cui c'è il report paghe."}</>
            : <>Per gli STD la busta è dell&apos;agenzia: il lordo serve a capire le voci, il costo per noi è la fattura (vedi Costo del personale Amazon).</>}>
            <div className="flex flex-wrap gap-2 text-sm">{misure.map(([k, nome]) => <button key={k} className={mis === k ? "btn-primary" : "btn-secondary"} onClick={() => setMisura(k)}>{nome}</button>)}</div>
            <Tab>
              <thead><tr><th className={th}>Station</th>{mesi.map((m) => <th key={m} className={thn}>{mb(m)}</th>)}<th className={thn}>Anno</th></tr></thead>
              <tbody>
                {[...stations.filter((s) => station === "TUTTE" || s === station), ...(station === "TUTTE" && stations.length > 1 ? ["NETWORK"] : [])].map((s) => {
                  const righe = dati.totali.filter((t) => t.gruppo === g && (s === "NETWORK" || t.station === s));
                  // Amazon: peso sul fatturato della station (o di tutte) negli stessi mesi. GLS, senza fattura: quota sul costo di tutte le station dello stesso periodo.
                  const peso = (r: TotaleMese[], tutte: TotaleMese[]) => gls
                    ? (s === "NETWORK" || (mis !== "STIMATO" && mis !== "LORDO") ? null : <Quota valore={valore(r, mis)} base={valore(tutte, mis)} su="del costo" className="block" />)
                    : <Quota valore={costoDi(r, mis)} base={fatturato(r)} su="del fatturato" className="block" />;
                  const tutteG = dati.totali.filter((t) => t.gruppo === g);
                  return <tr key={s} className={s === "NETWORK" ? "font-semibold" : ""}><td className={td}>{s === "NETWORK" ? "Totale" : s}</td>{mesi.map((m) => <td key={m} className={tdn}>{fmt(valore(righe.filter((t) => t.mese === m), mis), mis)}{peso(righe.filter((t) => t.mese === m), tutteG.filter((t) => t.mese === m))}</td>)}<td className={tdn}>{fmt(valore(righe, mis), mis)}{peso(righe, tutteG)}</td></tr>;
                })}
              </tbody>
            </Tab>
            {mis === "ROTTA" && <p className="text-xs text-slate-500">Giornate lavorate dei SIC dello stesso mese, dalle buste. Le buste di gennaio–ottobre pagano la paga base del mese e le voci variabili del mese prima. È una stima su tutti i SIC: il costo per rotta dei soli driver, dal payroll, è in <Link className="underline" href="/personale-rotta">Costo per rotta</Link>; il Cruscotto divide invece per le rotte fatturate.</p>}
          </Sezione>
        </>
      )}

      {scheda === "VOCI" && (
        <>
        {inTesta.length > 0 && <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {inTesta.map((v) => <Tessera key={v.id} titolo={`${v.nome} · ${mb(ultimo)}`} valore={v.ultimo === null ? "—" : eur(v.ultimo)} nota={`da inizio anno ${eur(v.anno)}`} badge={{ stato: "definitivo", periodo: pBusta(ultimo), fonte: FONTE }} onClick={() => { setAperta(v.id); vaiA("voci-tabella"); }}
              guida={{ cosa: `Quanto è stato pagato in busta per «${v.nome}» nell'ultimo mese e, sotto, da inizio anno.`, da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "La riga di questa voce nella tabella qui sotto: somma degli importi lordi. Tocca il numero per aprirla, con il dettaglio.", perche: "In testa ci sono le voci che pesano di più da inizio anno, dopo la retribuzione: al massimo quattro." }} />)}
          </div>
          {sceltaStation}
          <Riquadro titolo="Come cambiano, mese per mese" guida={{ cosa: "Le stesse voci delle tessere, un punto per ogni mese della busta.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Gli importi lordi della tabella delle voci. Dove una voce in un mese non c'è la linea si interrompe.", perche: "Fa vedere quale voce sta salendo." }}>
            <LineeMese mesi={perGrafico} formato="euro" descrizione="Le voci che pesano di più, mese per mese" serie={inTesta.map((v, i) => ({ nome: v.nome, colore: SERIE[i], valori: v.perMese }))} />
            <VediNumeri file={`Voci della busta ${nomeFile} ${ultimo?.slice(0, 4) ?? ""}`} colonne={["Mese della busta", ...inTesta.map((v) => v.nome)]} formati={[null, ...inTesta.map(() => "euro" as const)]} righe={mesi.map((m, i) => [etMese(m), ...inTesta.map((v) => v.perMese[i])])} totale={["Totale", ...inTesta.map((v) => v.anno)]} nota={notaMesi} />
          </Riquadro>
        </>}
        {inTesta.length === 0 && sceltaStation}
        <Sezione id="voci-tabella" riassunto={totVoci ? `Da inizio anno: ${eur(totVoci.pagato)} pagati in busta e ${eur(totVoci.tolto)} tolti dalla busta (multe, danni, anticipi, cessioni${g === "STD" ? "" : ", assenze non pagate"}). Mese per mese, ogni voce si apre.` : "Nessuna voce per questa scelta."} guida={{ cosa: "Tutte le voci delle buste raggruppate per tipo: quello che si paga, quello che si toglie e le voci solo informative. Una colonna per mese.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Per ogni gruppo di voci si sommano gli importi lordi di tutte le buste del mese. L'ultima colonna conta le persone che hanno quella voce nell'ultimo mese. In fondo i totali sono due, quello che si paga e quello che si toglie; le assenze non pagate dei dipendenti contano come soldi tolti anche quando in busta hanno il segno meno; quelle dei somministrati no, perché la loro paga è a ore e non è una trattenuta.", perche: "Fa capire di cosa è fatto il lordo e quali voci crescono." }} titolo={`Voci della busta · ${g}${station === "TUTTE" ? "" : ` · ${station}`}`} sotto="Importi lordi per mese della busta. Clicca una voce per vedere il dettaglio. Le trattenute sono soldi tolti dalla busta della persona (non sono costi in meno, tranne le assenze non pagate).">
          <Tab>
            <thead><tr><th className={th}>Voce</th>{mesi.map((m) => <th key={m} className={thn}>{mb(m)}</th>)}<th className={thn}>Anno</th><th className={thn}>Persone (ult. mese)</th></tr></thead>
            <tbody>
              {(["COMPETENZA", "TRATTENUTA", "INFO"] as const).map((tipo) => (
                <Fragment key={tipo}>
                  <tr><td colSpan={mesi.length + 3} className="bg-slate-50 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{{ COMPETENZA: "Pagato in busta", TRATTENUTA: "Tolto dalla busta", INFO: "Per informazione" }[tipo]}</td></tr>
                  {CATEGORIE.filter((c) => c.tipo === tipo).map((c) => {
                    const righe = voci.filter((v) => v.categoria === c.id && v.voce === "");
                    if (!righe.length) return null;
                    const imp = (m?: string) => righe.filter((v) => !m || v.mese === m).reduce((a, v) => a + v.importo, 0);
                    const dett = voci.filter((v) => v.categoria === c.id && v.voce !== "");
                    const nomiDett = [...new Set(dett.map((v) => v.voce))].sort((a, b) => dett.filter((v) => v.voce === b).reduce((s, v) => s + Math.abs(v.importo), 0) - dett.filter((v) => v.voce === a).reduce((s, v) => s + Math.abs(v.importo), 0));
                    const ap = aperta === c.id;
                    return (
                      <Fragment key={c.id}>
                        <tr className={nomiDett.length ? "cursor-pointer hover:bg-slate-50" : ""} onClick={() => nomiDett.length && setAperta(ap ? null : c.id)}>
                          <td className={td}><span className="font-medium">{nomiDett.length ? (ap ? "▾ " : "▸ ") : ""}{c.nome}</span>{c.spiegazione && <span className="block text-xs text-slate-500">{c.spiegazione}</span>}</td>
                          {mesi.map((m) => <td key={m} className={tdn}>{imp(m) ? eur(imp(m)) : "—"}</td>)}
                          <td className={tdn + " font-semibold"}>{eur(imp())}</td>
                          <td className={tdn}>{n0(righe.filter((v) => v.mese === ultimo).reduce((a, v) => a + v.persone, 0)) || "—"}</td>
                        </tr>
                        {ap && nomiDett.map((nv) => { const r = dett.filter((v) => v.voce === nv); const im = (m?: string) => r.filter((v) => !m || v.mese === m).reduce((a, v) => a + v.importo, 0); return <tr key={nv} className="text-xs text-slate-600"><td className={td + " pl-6"}>{nv}</td>{mesi.map((m) => <td key={m} className={tdn}>{im(m) ? eur(im(m)) : ""}</td>)}<td className={tdn}>{eur(im())}</td><td className={tdn}>{n0(r.filter((v) => v.mese === ultimo).reduce((a, v) => a + v.persone, 0)) || ""}</td></tr>; })}
                      </Fragment>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
            <tfoot>{totaliVoci(voci, mesi).map((t) => <tr key={t.nome} className="font-semibold"><td className={td}>{t.nome}</td>{t.perMese.map((v, i) => <td key={mesi[i]} className={tdn}>{v ? eur(v) : "—"}</td>)}<td className={tdn}>{eur(t.anno)}</td><td className={tdn}></td></tr>)}</tfoot>
          </Tab>
        </Sezione>
        </>
      )}

      {scheda === "ORE" && (() => {
        const os = dati.oreStation.filter(nelFiltro);
        const str = dati.voci.filter((v) => nelFiltro(v) && v.voce === "" && (v.categoria === "STRAORDINARI" || v.categoria === "MAGGIORAZIONI"));
        const cella = (s: string, m?: string) => { const r = os.filter((x) => (s === "NETWORK" || x.station === s) && (!m || x.mese === m)); const lav = r.reduce((a, x) => a + x.oreLav, 0), st = r.reduce((a, x) => a + x.oreStr, 0); return { lav, st, pct: lav ? (st / lav) * 100 : null }; };
        const persone = piuStraordinari(dati.oreStr.filter((x) => nelFiltro(x) && (periodoStr === "ANNO" || x.mese === periodoStr)).map((x) => ({ ...x, qualifica: "", ggLav: null, oreMagg: 0 })), Infinity);
        const totStr = cella("NETWORK"), euro = str.filter((v) => v.categoria === "STRAORDINARI").reduce((a, v) => a + v.importo, 0);
        // le tessere portano a «Chi fa più straordinari» con il periodo della tessera; l'anteprima sono le prime persone di quel periodo
        const chiPiu = (periodo: string) => () => { setPeriodoStr(periodo); vaiA("ore-persone"); };
        const primi = (periodo: string) => piuStraordinari(dati.oreStr.filter((x) => nelFiltro(x) && (periodo === "ANNO" || x.mese === periodo)).map((x) => ({ ...x, qualifica: "", ggLav: null, oreMagg: 0 })), 10).map((p) => [`${p.nome}${station === "TUTTE" ? ` (${p.station})` : ""}`, `${n1(p.oreStr)} h`] as [string, string]);
        const piuOre = stations.filter((s) => station === "TUTTE" || s === station).map((s) => ({ s, ...cella(s) })).sort((a, b) => b.st - a.st)[0];
        const conStrUltimo = os.filter((x) => x.mese === ultimo).reduce((a, x) => a + x.conStr, 0);
        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tessera guida={{ cosa: "Quante ore in più sono state pagate nell'anno e quanto pesano sulle ore lavorate.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Le ore in più sono le voci di straordinario e supplementare della busta; le ore lavorate vengono dal calendario presenze della stessa busta.", come: "Somma delle ore di straordinario e di supplementare (per i part-time) di tutte le buste. La percentuale è ore in più diviso ore lavorate. Tocca il numero per la tabella per station e mese; passandoci sopra vedi chi ne ha fatte di più.", perche: "Dice quanto lavoro si fa fuori orario." }} badge={{ stato: "definitivo", periodo: pAnno, fonte: FONTE }} titolo="Ore straordinarie e supplementari · anno" valore={n0(totStr.st)} href="#ore-station" anteprima={primi("ANNO")} nota={totStr.pct !== null ? `${n1(totStr.pct)}% delle ore lavorate` : undefined} />
              <Tessera guida={{ cosa: "Quanti euro lordi sono stati pagati per straordinari e supplementari nell'anno.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Somma degli importi delle voci di straordinario di tutte le buste. Le maggiorazioni festive e notturne sono contate a parte. Tocca il numero per chi fa più straordinari da inizio anno.", perche: "È il costo delle ore in più." }} badge={{ stato: "definitivo", periodo: pAnno, fonte: FONTE }} titolo="Pagato per straordinari · anno" valore={eur(euro)} onClick={chiPiu("ANNO")} nota="lordo, maggiorazioni festive/notturne escluse" />
              <Tessera guida={{ cosa: "Quanti euro lordi sono stati pagati in più per il lavoro festivo e notturno nell'anno.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Somma degli importi delle voci di maggiorazione di tutte le buste. Tocca il numero per le voci di maggiorazione mese per mese, in Voci della busta.", perche: "Sono soldi in più pagati per quando si lavora, non per quante ore: per questo stanno a parte." }} badge={{ stato: "definitivo", periodo: pAnno, fonte: FONTE }} titolo="Maggiorazioni festive e notturne · anno" valore={eur(str.filter((v) => v.categoria === "MAGGIORAZIONI").reduce((a, v) => a + v.importo, 0))} href={`/personale-buste?${new URLSearchParams({ ...(gls ? { cliente: "gls" } : {}), scheda: "voci", ...(annoScelto ? { anno: annoScelto } : {}) })}`} />
              <Tessera guida={{ cosa: "Quante persone hanno ore in più pagate nell'ultima busta, sul totale delle persone in busta.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Si contano le persone con almeno un'ora di straordinario o supplementare nel mese. Tocca il numero per l'elenco delle persone di quel mese, dalla prima per ore; passandoci sopra vedi le prime.", perche: "Dice se gli straordinari sono di tutti o di pochi." }} badge={{ stato: "definitivo", periodo: pBusta(ultimo), fonte: FONTE }} titolo={`Persone con straordinari · ${mb(ultimo)}`} valore={haUltimo ? n0(conStrUltimo) : "—"} onClick={chiPiu(ultimo)} anteprima={primi(ultimo)} totaleRighe={conStrUltimo} nota={`su ${n0(os.filter((x) => x.mese === ultimo).reduce((a, x) => a + x.persone, 0))} in busta`} />
            </div>
            {sceltaStation}
            <Riquadro titolo="Ore in più, mese per mese" guida={{ cosa: "Le ore di straordinario e supplementare pagate, un punto per ogni mese della busta.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD.", come: "Gli stessi numeri della tabella per station qui sotto, riga del totale (o della station scelta).", perche: "Fa vedere subito se gli straordinari salgono o scendono." }}>
              <LineeMese mesi={perGrafico} formato="numero" descrizione="Ore straordinarie e supplementari pagate, mese per mese" serie={[{ nome: "Ore in più pagate", colore: SERIE[0], valori: mesi.map((m) => (os.some((x) => x.mese === m) ? cella("NETWORK", m).st : null)) }]} />
              <VediNumeri file={`Ore straordinarie ${nomeFile} ${ultimo?.slice(0, 4) ?? ""}`} colonne={["Mese della busta", "Ore in più", "% sulle ore lavorate"]} formati={[null, "numero", "pct"]} righe={mesi.map((m) => { const c = cella("NETWORK", m), ci = os.some((x) => x.mese === m); return [etMese(m), ci ? c.st : null, ci ? c.pct : null]; })} totale={["Totale", totStr.st, totStr.pct]} nota={notaMesi} />
            </Riquadro>
            <Sezione id="ore-station" riassunto={piuOre && piuOre.st > 0 ? `Da inizio anno ne ha di più ${piuOre.s}: ${n0(piuOre.st)} ore${piuOre.pct !== null ? `, il ${n1(piuOre.pct)}% di quelle lavorate` : ""}.` : "Nessuna ora in più pagata da inizio anno."} guida={{ cosa: "Le ore in più pagate, per station e per mese della busta. Tra parentesi, quanto pesano sulle ore lavorate.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Le ore in più sono le voci di straordinario e supplementare della busta; le ore lavorate vengono dal calendario presenze della stessa busta.", come: "Somma delle ore di straordinario e supplementare delle buste della station. Percentuale = ore in più diviso ore lavorate.", perche: "Fa vedere in quali station e in quali mesi si lavora di più fuori orario." }} titolo="Ore straordinarie per station" sotto="Ore in più pagate in busta (straordinari e supplementari dei part-time) e, tra parentesi, la quota sulle ore lavorate del calendario della stessa busta.">
              <Tab>
                <thead><tr><th className={th}>Station</th>{mesi.map((m) => <th key={m} className={thn}>{mb(m)}</th>)}<th className={thn}>Anno</th></tr></thead>
                <tbody>{[...stations.filter((s) => station === "TUTTE" || s === station), ...(station === "TUTTE" && stations.length > 1 ? ["NETWORK"] : [])].map((s) => <tr key={s} className={s === "NETWORK" ? "font-semibold" : ""}><td className={td}>{s === "NETWORK" ? "Totale" : s}</td>{[...mesi, undefined].map((m) => { const c = cella(s, m); return <td key={m ?? "a"} className={tdn}>{c.st ? <>{n0(c.st)} <span className="text-xs text-slate-500">({c.pct !== null ? n1(c.pct) : "—"}%)</span></> : "—"}</td>; })}</tr>)}</tbody>
              </Tab>
            </Sezione>
            <Sezione id="ore-persone" riassunto={persone[0] ? `In testa ${persone[0].nome} (${persone[0].station}): ${n1(persone[0].oreStr)} ore ${periodoStr === "ANNO" ? "da inizio anno" : `a ${mb(periodoStr)}`}.` : "Nessuno, nel periodo scelto."} guida={{ cosa: "Le persone con più ore in più pagate in busta, da inizio anno o in un mese.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Le ore in più sono le voci di straordinario e supplementare della busta; le ore lavorate vengono dal calendario presenze della stessa busta.", come: "Si sommano le ore in più di ogni persona nel periodo scelto. Mesi = buste con ore in più sul totale delle sue buste. Mese più alto = la busta con più ore. In elenco le prime 30 persone; il totale conta le ore di tutte. Quanto pesano su tutte le ore lavorate è nella tabella per station.", perche: "Per sapere su chi pesa il lavoro in più e se è sempre sulle stesse persone." }} titolo="Chi fa più straordinari" sotto="Ore in più pagate in busta. Mesi = buste in cui ne ha fatte.">
              <div className="flex flex-wrap gap-2 text-sm"><button className={periodoStr === "ANNO" ? "btn-primary" : "btn-secondary"} onClick={() => setPeriodoStr("ANNO")}>Da inizio anno</button><select className="input w-auto" value={periodoStr === "ANNO" ? "" : periodoStr} onChange={(e) => setPeriodoStr(e.target.value || "ANNO")} aria-label="Mese"><option value="">Un mese…</option>{mesi.map((m) => <option key={m} value={m}>{mb(m)} {m.slice(0, 4)}</option>)}</select></div>
              <Tab>
                <thead><tr><th className={th}>#</th><th className={th}>Persona</th><th className={th}>Station</th><th className={thn}>Ore in più</th><th className={thn}>% sulle ore lavorate</th><th className={thn}>Mesi</th><th className={thn}>Mese più alto</th></tr></thead>
                <tbody>{persone.slice(0, 30).map((p, i) => <tr key={p.gruppo + p.codice}><td className={td}>{i + 1}</td><td className={td}>{nomeBusta(p.codice, p.nome, gls)}</td><td className={td}>{p.station}</td><td className={tdn + " font-semibold"}>{n1(p.oreStr)}</td><td className={tdn}>{p.oreLav ? `${n1((p.oreStr / p.oreLav) * 100)}%` : "—"}</td><td className={tdn}>{p.mesiCon}/{p.mesi}</td><td className={tdn}>{n1(p.max)} h · {mb(p.meseMax)}</td></tr>)}</tbody>
                {persone.length > 0 && <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={td}>{quante(persone.length, "persona", "persone")}{persone.length > 30 && <span className="block text-xs font-normal text-slate-500">in elenco le prime 30</span>}</td><td className={td}></td><td className={tdn}>{n1(sommaDi(persone, (p) => p.oreStr))}</td><td className={tdn}></td><td className={tdn}></td><td className={tdn}></td></tr></tfoot>}
              </Tab>
            </Sezione>
          </>
        );
      })()}

      {scheda === "FERIE" && (() => {
        const ult = dati.ferieUltime.filter(nelFiltro);
        const meseF = ult[0]?.mese;
        const u = (ult[0]?.ferieUnita ?? (g === "STD" ? "ORE" : "GG")) as "GG" | "ORE";
        const fs = dati.ferieStation.filter(nelFiltro);
        const mesiF = [...new Set(fs.map((x) => x.mese))].sort(), totFerie = totaleAndamentoFerie(fs, mesiF, meseF);
        return (
          <>
            <FerieFineAnno persone={ult} fineAnno={dati.fineAnno} valori={dati.valoriAssenze} stations={stations.filter((s) => station === "TUTTE" || s === station)} unita={u} gls={gls} />
            <section id="ferie-andamento" className="card flex scroll-mt-4 flex-col gap-2 p-4">
              <details>
                <summary className="cursor-pointer text-base font-semibold">Andamento per station, busta per busta<Guida {...{ cosa: "Le ferie residue di ogni station busta per busta e, per l'ultima busta, chi è oltre soglia e chi è sotto zero.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. I saldi sono quelli scritti in fondo a ogni busta.", come: "Saldo = residuo dell'anno prima + maturato − goduto. Si sommano solo i saldi positivi; chi è sotto zero è contato nell'ultima colonna. Le ferie di oggi e al 31/12, ROL ed ex festività sono nella tabella per station qui sopra.", perche: "Fa vedere se una station sta smaltendo le ferie o le sta accumulando." }} /></summary>
                <p className="mt-1 text-xs text-slate-500">{`Ferie residue in ${u === "GG" ? "giorni" : "ore"} come scritte in busta, senza la stima del tracking.${g === "STD" ? " Per gli STD l'agenzia paga ogni mese 13ª, 14ª, ROL ed ex festività: le ferie non godute le fattura a fine missione." : ""}`}</p>
                <Tab>
                  <thead><tr><th className={th}>Station</th>{mesiF.map((m) => <th key={m} className={thn}>{mb(m)}</th>)}<th className={thn}>Oltre soglia</th><th className={thn}>Saldo negativo</th></tr></thead>
                  <tbody>{stations.filter((s) => station === "TUTTE" || s === station).map((s) => { const r = fs.filter((x) => x.station === s); const l = r.find((x) => x.mese === meseF); return <tr key={s}><td className={td}>{s}</td>{mesiF.map((m) => { const x = r.find((y) => y.mese === m); return <td key={m} className={tdn}>{x ? n0(x.ferie) : "—"}</td>; })}<td className={tdn}>{l?.oltre ?? "—"}</td><td className={tdn}>{l?.negativi ?? "—"}</td></tr>; })}</tbody>
                  {station === "TUTTE" && stations.length > 1 && <tfoot><tr className="font-semibold"><td className={td}>Totale</td>{totFerie.perMese.map((v, i) => <td key={mesiF[i]} className={tdn}>{v === null ? "—" : n0(v)}</td>)}<td className={tdn}>{totFerie.oltre ?? "—"}</td><td className={tdn}>{totFerie.negativi ?? "—"}</td></tr></tfoot>}
                </Tab>
              </details>
            </section>
          </>
        );
      })()}

      {scheda === "MULTE" && (() => {
        const TIPI: TipoAddebito[] = ["MULTA", "DANNO", "DISCIPLINARE"];
        const tutti = dati.addebiti.filter(nelFiltro);
        const mesiA = [...new Set(dati.totali.filter((t) => t.gruppo === g).map((t) => t.mese))].sort();
        const sel = tutti.filter((x) => meseMulte === "ANNO" || x.mese === meseMulte);
        const somma = (r: Addebito[], t?: TipoAddebito) => r.filter((x) => !t || x.tipo === t).reduce((a, x) => a + x.importo, 0);
        const persone = addebitiPerPersona(sel);
        // anteprima delle tessere: le persone con più addebiti di quel tipo nel periodo (le stesse della tabella sotto)
        const conTipo = (t?: TipoAddebito) => persone.filter((p) => (t ? p[t] : p.totale) !== 0).sort((a, b) => (t ? b[t] - a[t] : b.totale - a.totale));
        const anteprimaTipo = (t?: TipoAddebito) => conTipo(t).slice(0, 10).map((p) => [`${p.nome}${station === "TUTTE" ? ` (${p.station})` : ""}`, eur(t ? p[t] : p.totale)] as [string, string]);
        return (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {TIPI.map((t) => <Tessera key={t} guida={{ cosa: `Quanto è stato trattenuto in busta alle persone per ${NOME_ADDEBITO[t].toLowerCase()}, nel periodo scelto, con il numero di addebiti e di persone.`, da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Sono le voci di trattenuta per multe, danni e provvedimenti disciplinari.", come: "Somma degli importi trattenuti di questo tipo. Un importo negativo è una restituzione. Tocca il numero per l'elenco delle persone, dalla più addebitata; passandoci sopra vedi le prime.", perche: "Dice quanto pesa questo tipo di addebito e su quante persone." }} href="#multe-persone" anteprima={anteprimaTipo(t)} totaleRighe={conTipo(t).length} badge={{ stato: "definitivo", periodo: meseMulte === "ANNO" ? pAnno : pBusta(meseMulte), fonte: FONTE }} titolo={`${NOME_ADDEBITO[t]} · ${meseMulte === "ANNO" ? "anno" : mb(meseMulte)}`} valore={eur(somma(sel, t))} nota={`${sel.filter((x) => x.tipo === t).length} addebiti, ${new Set(sel.filter((x) => x.tipo === t).map((x) => x.codice)).size} persone`} />)}
              <Tessera guida={{ cosa: "Quanto è stato trattenuto in tutto alle persone per multe, danni e disciplinari, nel periodo scelto.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Sono le voci di trattenuta per multe, danni e provvedimenti disciplinari.", come: "Somma dei tre tipi di addebito. Tocca il numero per l'elenco delle persone, dalla più addebitata; passandoci sopra vedi le prime.", perche: "È quanto l'azienda ha recuperato dalle buste." }} href="#multe-persone" anteprima={anteprimaTipo()} totaleRighe={conTipo().length} badge={{ stato: "definitivo", periodo: meseMulte === "ANNO" ? pAnno : pBusta(meseMulte), fonte: FONTE }} titolo="Totale trattenuto" valore={eur(somma(sel))} nota={`${persone.length} persone`} />
            </div>
            <Sezione id="multe-station" riassunto={`Da inizio anno, in tutto: ${eur(somma(tutti))}.`} guida={{ cosa: "Gli importi trattenuti in busta, per station, per tipo di addebito e per mese.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Sono le voci di trattenuta per multe, danni e provvedimenti disciplinari.", come: "Somma degli importi trattenuti nelle buste della station in quel mese, per tipo.", perche: "Fa vedere dove e quando ci sono più multe e danni." }} titolo="Per station e mese della busta" sotto="Importi trattenuti in busta alle persone. Danni = danni provocati, risarcimenti e contestazioni di addebito. Negativo = multa restituita.">
              <Tab>
                <thead><tr><th className={th}>Station</th><th className={th}>Tipo</th>{mesiA.map((m) => <th key={m} className={thn}>{mb(m)}</th>)}<th className={thn}>Anno</th></tr></thead>
                <tbody>{[...stations.filter((s) => station === "TUTTE" || s === station), ...(station === "TUTTE" && stations.length > 1 ? ["NETWORK"] : [])].flatMap((s) => TIPI.map((t, i) => { const r = tutti.filter((x) => (s === "NETWORK" || x.station === s) && x.tipo === t); return <tr key={s + t} className={s === "NETWORK" ? "font-semibold" : ""}><td className={td}>{i === 0 ? (s === "NETWORK" ? "Totale" : s) : ""}</td><td className={td + " text-xs text-slate-600"}>{NOME_ADDEBITO[t]}</td>{mesiA.map((m) => { const v = somma(r.filter((x) => x.mese === m)); return <td key={m} className={tdn}>{v ? eur(v) : "—"}</td>; })}<td className={tdn + " font-semibold"}>{somma(r) ? eur(somma(r)) : "—"}</td></tr>; }))}</tbody>
              </Tab>
            </Sezione>
            <Sezione id="multe-persone" riassunto={`${persone.length} ${persone.length === 1 ? "persona" : "persone"} ${meseMulte === "ANNO" ? "da inizio anno" : `a ${mb(meseMulte)}`}: ogni nome si apre con i suoi addebiti.`} guida={{ cosa: "Le persone a cui è stato trattenuto di più, con il totale per tipo, quante volte e in quali mesi.", da: "Le buste paga caricate ogni mese: il LUL per i SIC, i cedolini dell'agenzia per gli STD. Sono le voci di trattenuta per multe, danni e provvedimenti disciplinari.", come: "Si sommano gli addebiti di ogni persona nel periodo scelto. Vengono dalla tabella degli addebiti caricata con le buste; Buste paga → Controlli → Trattenute rifà un conto simile dalle voci dei cedolini in archivio, con un'altra classificazione: i totali possono non coincidere.", perche: "Per sapere chi prende più multe o fa più danni.", fonte: { href: "/personale-buste/controlli?vista=trattenute&station=tutte", nome: "Controllo delle trattenute" } }} titolo="Persone, dalla più addebitata" sotto="Clicca una persona per vedere ogni addebito, mese per mese.">
              <div className="flex flex-wrap gap-2 text-sm"><button className={meseMulte === "ANNO" ? "btn-primary" : "btn-secondary"} onClick={() => setMeseMulte("ANNO")}>Da inizio anno</button><select className="input w-auto" value={meseMulte === "ANNO" ? "" : meseMulte} onChange={(e) => setMeseMulte(e.target.value || "ANNO")} aria-label="Mese"><option value="">Un mese…</option>{mesiA.map((m) => <option key={m} value={m}>{mb(m)} {m.slice(0, 4)}</option>)}</select></div>
              <Tab>
                <thead><tr><th className={th}>Persona</th><th className={th}>Station</th><th className={thn}>Multe stradali</th><th className={thn}>Danni</th><th className={thn}>Disciplinari</th><th className={thn}>Totale</th><th className={thn}>Addebiti</th><th className={th}>Mesi</th></tr></thead>
                <tbody>{persone.map((p) => { const k = p.gruppo + p.station + p.codice, ap = persAperta === k; return (
                  <Fragment key={k}>
                    <tr className="cursor-pointer hover:bg-slate-50" onClick={() => setPersAperta(ap ? null : k)}><td className={td}>{ap ? "▾ " : "▸ "}{nomeBusta(p.codice, p.nome, gls)}</td><td className={td}>{p.station}</td><td className={tdn}>{p.MULTA ? eur(p.MULTA) : "—"}</td><td className={tdn}>{p.DANNO ? eur(p.DANNO) : "—"}</td><td className={tdn}>{p.DISCIPLINARE ? eur(p.DISCIPLINARE) : "—"}</td><td className={tdn + " font-semibold"}>{eur(p.totale)}</td><td className={tdn}>{p.volte}</td><td className={td}>{p.mesi.map(mb).join(", ")}</td></tr>
                    {ap && p.righe.map((x, i) => <tr key={i} className="text-xs text-slate-600"><td className={td + " pl-6"}>{mb(x.mese)} {x.mese.slice(0, 4)}</td><td className={td} colSpan={4}>{NOME_ADDEBITO[x.tipo]} · {x.voce}</td><td className={tdn}>{eur(x.importo)}</td><td className={td} colSpan={2}></td></tr>)}
                  </Fragment>); })}</tbody>
                {persone.length > 0 && <tfoot><tr className="font-semibold"><td className={td}>Totale</td><td className={td}>{quante(persone.length, "persona", "persone")}</td>{TIPI.map((t) => { const v = somma(sel, t); return <td key={t} className={tdn}>{v ? eur(v) : "—"}</td>; })}<td className={tdn}>{eur(somma(sel))}</td><td className={tdn}>{sommaDi(persone, (p) => p.volte)}</td><td className={td}></td></tr></tfoot>}
              </Tab>
              {!persone.length && <p className="text-sm text-slate-500">Nessun addebito nel periodo.</p>}
            </Sezione>
          </>
        );
      })()}
    </div>
  );
}
