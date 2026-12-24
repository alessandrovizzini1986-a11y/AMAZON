"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Guida } from "@/components/Guida";
import { Quota, fmtQuota, quota } from "@/components/Quota";
import { Esplodi } from "@/components/Esplodi";
import { fraseMalattia } from "./sintesi";
import { TabellaCorta } from "@/components/TabellaCorta";
import { sommaDi, totaliPerAppalto } from "@/domain/righeTotale";
import { quotaTop, type MeseMalattia, type PersonaMalattia } from "@/domain/personale/malattiaCosto";

const eur = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap", thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100", tdn = td + " text-right tabular-nums";
/** Somma di giorni, senza code di decimali. */
const gg = (n: number) => Math.round(n * 10) / 10;
type Ordine = "costo" | "giorni" | "euroGiorno" | "carenza" | "carenzaEuro" | "integrazione";
const NOME_ORDINE: Record<Ordine, string> = { costo: "più costosi", carenza: "più giorni di carenza", carenzaEuro: "più carenza in euro", integrazione: "più integrazione", giorni: "più giorni di malattia", euroGiorno: "più cari al giorno" };
const scorri = () => document.getElementById("persone")?.scrollIntoView({ behavior: "smooth", block: "start" });
type TestoGuida = { cosa: string; da: string; come?: string; perche?: string; fonte?: { href: string; nome: string } };

export function MalattiaClient({ persone, perMese, pagaMediana, molt, costoPersonale = {} }: { persone: PersonaMalattia[]; perMese: MeseMalattia[]; pagaMediana: number | null; molt: number; /** costo del personale Amazon dal payroll (RECLASS e GLS esclusi), per mese di paga e station */ costoPersonale?: Record<string, Record<string, number>> }) {
  const [station, setStation] = useState("");
  const [cerca, setCerca] = useState("");
  const [ordine, setOrdine] = useState<Ordine>("costo");
  const [soloRipetitori, setSoloRipetitori] = useState(false);
  // «Il 20% delle persone pesa»: la tabella mostra solo quel 20% (i numeri in alto restano su tutte le persone in elenco)
  const [soloTop, setSoloTop] = useState(false);
  const stations = useMemo(() => [...new Set(persone.map((p) => p.station).filter(Boolean))].sort(), [persone]);
  const filtrate = useMemo(() => persone.filter((p) => (!station || p.station === station) && (!soloRipetitori || p.ripetitore) && (!cerca || p.nome.toLowerCase().includes(cerca.toLowerCase()))), [persone, station, cerca, soloRipetitori]);
  const ordinate = useMemo(() => [...filtrate].sort((a, b) =>
    ordine === "giorni" ? b.giorni - a.giorni : ordine === "carenzaEuro" ? b.carenza + b.ridotta - (a.carenza + a.ridotta) : ordine === "integrazione" ? b.integrazione - a.integrazione : ordine === "euroGiorno" ? (b.euroGiorno ?? -1) - (a.euroGiorno ?? -1) : ordine === "carenza" ? (b.ggCarenza ?? -1) - (a.ggCarenza ?? -1) : b.totaleConOneri - a.totaleConOneri), [filtrate, ordine]);
  const tot = useMemo(() => {
    const s = (f: (p: PersonaMalattia) => number) => filtrate.reduce((x, p) => x + f(p), 0);
    return { costo: s((p) => p.totaleConOneri), carenza: s((p) => p.carenza + p.ridotta), integrazione: s((p) => p.integrazione), infortunio: s((p) => p.infortunio), giorni: s((p) => p.giorni), ripetitori: filtrate.filter((p) => p.ripetitore).length };
  }, [filtrate]);
  // chi non ha una station nel payroll ha una riga sua, in fondo: così il totale della tabella è lo stesso numero in testa
  const perStation = useMemo(() => [...stations, ...(persone.some((p) => !p.station) ? [""] : [])].map((st) => {
    const l = persone.filter((p) => p.station === st), costo = l.reduce((x, p) => x + p.totaleConOneri, 0), giorni = l.reduce((x, p) => x + p.giorni, 0), mal = l.reduce((x, p) => x + p.malattia, 0);
    return { st, persone: l.length, costo, giorni, malattia: mal, euroGiorno: giorni ? mal / giorni : null, ripetitori: l.filter((p) => p.ripetitore).length };
  }).sort((a, b) => Number(!a.st) - Number(!b.st) || b.costo - a.costo), [persone, stations]);
  const lordo = tot.carenza + tot.integrazione + tot.infortunio;
  // Costo del personale degli stessi payroll (della station o di tutte): base delle percentuali. Senza payroll per quella station niente percentuale.
  const personaleDi = (st: string, mesePaga?: string) => {
    let t = 0;
    for (const m of mesePaga ? [mesePaga] : perMese.map((x) => x.mesePaga)) {
      const p = costoPersonale[m];
      if (!p) return null;
      t += st ? p[st] ?? 0 : Object.values(p).reduce((a, v) => a + v, 0);
    }
    return t || null;
  };
  // GLS non è nel costo del personale Amazon: con tutte le station il numeratore lo lascia fuori
  const costoAmazon = station ? tot.costo : filtrate.filter((p) => p.station !== "GLS").reduce((x, p) => x + p.totaleConOneri, 0);
  // righe Totale: la somma delle righe di ogni tabella; la quota sul personale lascia fuori GLS, come il numero in testa
  const senzaGls = persone.filter((p) => p.station !== "GLS").reduce((x, p) => x + p.totaleConOneri, 0);
  const conGls = persone.some((p) => p.station === "GLS");
  const totMesi = perMese.reduce((t, m) => ({ carenza: t.carenza + m.carenza + m.ridotta, integrazione: t.integrazione + m.integrazione, infortunio: t.infortunio + m.infortunio, lordo: t.lordo + m.carenza + m.ridotta + m.integrazione + m.infortunio, giorni: t.giorni + m.giorni }), { carenza: 0, integrazione: 0, infortunio: 0, lordo: 0, giorni: 0 });
  const SU_PERS = "del costo del personale";
  // il primo 20% per costo: stesse persone di quotaTop (ordine per costo, primi ceil(20%))
  const top20 = useMemo(() => new Set([...filtrate].sort((a, b) => b.totaleConOneri - a.totaleConOneri).slice(0, Math.ceil(filtrate.length * 0.2)).map((p) => p.matr)), [filtrate]);
  const inTabella = soloTop ? ordinate.filter((p) => top20.has(p.matr)) : ordinate;
  const primi = (f: (p: PersonaMalattia) => number, n = 5): [string, string][] => [...filtrate].sort((a, b) => f(b) - f(a)).slice(0, n).filter((p) => f(p) > 0).map((p) => [p.nome, eur(f(p))]);
  const apri = (o: Ordine, top = false, rip = false) => { setOrdine(o); setSoloTop(top); if (rip) setSoloRipetitori(true); requestAnimationFrame(scorri); };
  const top10Giorni = new Set([...filtrate].sort((a, b) => b.giorni - a.giorni).slice(0, 10).map((p) => p.matr));
  const inComune = ordinate.slice(0, 10).filter((p) => ordine === "costo" && top10Giorni.has(p.matr)).length;

  const excel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { tabella, scarica } = await import("@/lib/presenze/excelUtil");
    const wb = new ExcelJS.Workbook();
    tabella(wb.addWorksheet("Persone"), "Persone", [
      { name: "Nome", width: 30 }, { name: "Matricola" }, { name: "Station" }, { name: "Giorni malattia" }, { name: "Giorni carenza (stima)" }, { name: "Eventi" }, { name: "Eventi minimi" },
      { name: "Carenza €", numFmt: "#,##0.00" }, { name: "Carenza ridotta €", numFmt: "#,##0.00" }, { name: "Integrazione €", numFmt: "#,##0.00" }, { name: "Infortunio €", numFmt: "#,##0.00" },
      { name: "Totale con oneri €", numFmt: "#,##0.00" }, { name: "€ per giorno", numFmt: "#,##0.00" }, { name: "Con carenza ridotta in busta" },
    ], ordinate.map((p) => [p.nome, p.matr, p.station, p.giorni, p.ggCarenza, p.eventi, p.eventiMin, p.carenza, p.ridotta, p.integrazione, p.infortunio, p.totaleConOneri, p.euroGiorno, p.ripetitore ? "SI" : ""]));
    tabella(wb.addWorksheet("Per mese"), "PerMese", [
      { name: "Payroll (busta)" }, { name: "Mese di lavoro" }, { name: "Carenza €", numFmt: "#,##0.00" }, { name: "Carenza ridotta €", numFmt: "#,##0.00" }, { name: "Integrazione €", numFmt: "#,##0.00" }, { name: "Infortunio €", numFmt: "#,##0.00" },
      { name: "Totale con oneri €", numFmt: "#,##0.00" }, { name: "Persone" }, { name: "Giorni malattia" },
    ], perMese.map((m) => [nomeMese(m.mesePaga), nomeMese(m.meseLavoro), m.carenza, m.ridotta, m.integrazione, m.infortunio, (m.carenza + m.ridotta + m.integrazione + m.infortunio) * molt, m.persone, m.giorni]));
    await scarica(wb, `Costo_malattia_SIC${station ? `_${station}` : ""}.xlsx`);
  };

  if (!persone.length) return <p className="card p-4 text-sm text-slate-600">Non c&apos;è ancora un report payroll con le voci di carenza e integrazione: caricalo in Costo del personale Amazon → Consuntivo.</p>;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-[17px] font-semibold leading-snug">{fraseMalattia({ costo: tot.costo, carenza: tot.carenza, lordo, mesi: perMese.map((m) => m.mesePaga), station, filtrate: soloRipetitori || cerca ? filtrate.length : null })}</p>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([
          ["Costo a carico azienda", eur(tot.costo), "con oneri e TFR", { cosa: "Quanto è costata all'azienda la malattia (e l'infortunio) delle persone in elenco, nei mesi di payroll caricati.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Carenza + integrazione + infortunio, il tutto aumentato di oneri e TFR stimati (il moltiplicatore è scritto in «Come si calcola», in fondo alla pagina). Tocca il numero per l'elenco delle persone dalla più costosa. Sotto, in piccolo, la quota sul costo del personale Amazon degli stessi payroll e della stessa station (report payroll, tutte le componenti, riclassifiche escluse): qui non c'è un fatturato dello stesso perimetro.", perche: "È il conto finale: quanto pesa la malattia sul costo del personale." }],
          ["Carenza (primi 3 giorni)", lordo ? `${Math.round((tot.carenza / lordo) * 100)}%` : "—", `${eur(tot.carenza)} lordi`, { cosa: "Quanta parte del costo viene dai primi 3 giorni di ogni malattia, che l'azienda paga per intero.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Carenza (anche quella ridotta) diviso il totale lordo di carenza, integrazione e infortunio. Tocca il numero per l'elenco delle persone con più carenza in euro.", perche: "Se è alta, il costo viene da tante malattie brevi più che da malattie lunghe." }],
          ["Integrazione dal 4° giorno", eur(tot.integrazione), "lordi", { cosa: "Quanto l'azienda ha aggiunto a quello che paga l'INPS dal 4° giorno di malattia.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Somma delle voci di integrazione delle persone in elenco, al lordo. Tocca il numero per l'elenco delle persone con più integrazione. Sotto, in piccolo, la quota sul costo lordo della malattia (carenza + integrazione + infortunio).", perche: "È la parte di costo che viene dalle malattie lunghe." }],
          ["Il 20% delle persone pesa", `${Math.round(quotaTop(filtrate, 0.2) * 100)}%`, `su ${filtrate.length} persone`, { cosa: "Quanta parte del costo viene dal 20% delle persone più costose.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Si mettono le persone in ordine di costo, si prende il primo 20% e si divide il loro costo per il costo di tutti. Tocca il numero per vedere nell'elenco solo quel 20%.", perche: "Dice se il costo è di pochi: in quel caso conviene lavorare su quelle persone." }],
          ["Con carenza ridotta in busta", String(tot.ripetitori), tot.ripetitori === 1 ? "persona" : "persone", { cosa: "Quante persone hanno in busta almeno una voce di carenza ridotta (75%, 50% o 25%).", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Si contano le persone che nel payroll hanno quella voce. La riduzione la applica l'ufficio paghe e solo in alcune sedi: dove non è applicata, pagare la carenza intera è giusto. La voce al 50% di solito è un'altra cosa: la metà paga che spetta dopo i mesi a paga intera. Quali casi verificare lo dice Buste paga → Controlli → Carenza, che conta gli eventi dalle date dei certificati; qui gli eventi sono contati mese per mese. Tocca il numero per vedere nell'elenco solo queste persone.", perche: "Fa vedere a chi l'ufficio paghe ha pagato i primi tre giorni meno del pieno.", fonte: { href: "/personale-buste/controlli?vista=carenza&station=tutte", nome: "Controllo della carenza" } }],
        ] as [string, string, string, TestoGuida][]).map(([t, v, s, gu], i) => {
          const peso = [fmtQuota(quota(costoAmazon, personaleDi(station)), SU_PERS), "", fmtQuota(quota(tot.integrazione, lordo), "del costo della malattia (lordo)"), "", ""][i];
          // dove porta ogni numero: ordine o filtro dell'elenco «Persone», più l'anteprima delle prime righe
          const dove = [
            { attivo: ordine === "costo" && !soloTop, vai: () => apri("costo"), righe: primi((p) => p.totaleConOneri), tot: filtrate.length },
            { attivo: ordine === "carenzaEuro" && !soloTop, vai: () => apri("carenzaEuro"), righe: primi((p) => p.carenza + p.ridotta), tot: filtrate.filter((p) => p.carenza + p.ridotta > 0).length },
            { attivo: ordine === "integrazione" && !soloTop, vai: () => apri("integrazione"), righe: primi((p) => p.integrazione), tot: filtrate.filter((p) => p.integrazione > 0).length },
            { attivo: soloTop, vai: () => apri("costo", true), righe: primi((p) => p.totaleConOneri, Math.min(10, top20.size)), tot: top20.size },
            { attivo: soloRipetitori, vai: () => apri(ordine, false, true), righe: filtrate.filter((p) => p.ripetitore).sort((a, b) => b.totaleConOneri - a.totaleConOneri).slice(0, 12).map((p): [string, string] => [p.nome, eur(p.totaleConOneri)]), tot: tot.ripetitori },
          ][i];
          const altri = dove.tot - dove.righe.length;
          return (
            <div key={t} className={`group card relative p-4 transition-colors ${dove.attivo ? "border-brand ring-2 ring-brand/30" : "hover:border-brand"}`}>
              <div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t}<Guida {...gu} /></div>
              <button type="button" onClick={dove.vai} className="mt-1 block text-left text-2xl font-bold tabular-nums hover:underline" aria-label={`${t}: ${v}. Apri l'elenco delle persone`}>{v}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></button>
              {peso && <div className="text-xs text-ink-muted">{peso}</div>}
              <div className="text-xs text-ink-faint">{s}</div>
              {dove.righe.length > 0 && (
                <div role="tooltip" className="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-[min(340px,86vw)] rounded-control border border-line bg-surface-raised p-3 text-sm shadow-lg group-focus-within:block group-hover:block">
                  {dove.righe.map(([a, b], j) => <span key={`${a}|${j}`} className="flex justify-between gap-4"><span className="truncate">{a}</span><span className="whitespace-nowrap font-mono">{b}</span></span>)}
                  {altri > 0 && <span className="mt-1 block text-xs text-ink-muted">e altri {altri}: tocca il numero per vederli tutti</span>}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station"><option value="">Tutte le station</option>{stations.map((s) => <option key={s}>{s}</option>)}</select>
        <span className="min-w-0 flex-1 text-sm text-ink-muted">Cambia i numeri qui sopra e l&apos;elenco delle persone.</span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-2 p-4">
          <h2 className="text-base font-semibold">Mese per mese<Guida {...{ cosa: "Il costo della malattia di tutte le station, un mese di lavoro per riga, con il payroll in cui è stato pagato.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL).", come: "Per ogni payroll si sommano carenza, integrazione e infortunio. Con oneri = quella somma aumentata di oneri e TFR stimati. Persone = chi ha almeno una di queste voci; nel totale ogni persona conta una volta sola. Se nel payroll c'è qualcuno assegnato a GLS i mesi lo comprendono, il totale lo dice e non ha la percentuale sul personale, che è solo di Amazon. I giorni comprendono anche chi è stato in malattia senza costare niente all'azienda (in busta ha solo l'assenza): per questo possono essere di più di quelli della tabella «Per station», che conta solo le persone con un costo. In piccolo: sotto carenza, integrazione e infortunio la quota sul costo lordo della malattia del mese; sotto «Con oneri» la quota sul costo del personale Amazon dello stesso payroll (report payroll, riclassifiche escluse). Qui non c'è un fatturato dello stesso perimetro.", perche: "Fa vedere i mesi in cui la malattia è costata di più." }} /></h2>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className={th}>Malattia di</th><th className={thn}>Carenza</th><th className={thn}>Integrazione</th><th className={thn}>Infortunio</th><th className={thn}>Con oneri</th><th className={thn}>Persone</th><th className={thn}>Giorni</th></tr></thead>
            <tbody>{perMese.map((m) => (
              <tr key={m.mesePaga}><td className={td}>{nomeMese(m.meseLavoro)}<div className="text-xs text-ink-muted">payroll {nomeMese(m.mesePaga)}</div></td>{[m.carenza + m.ridotta, m.integrazione, m.infortunio].map((v, j) => <td key={j} className={tdn}>{eur(v)}<Quota valore={v || null} base={m.carenza + m.ridotta + m.integrazione + m.infortunio} su="della malattia" className="block" /></td>)}
                <td className={tdn + " font-semibold"}>{eur((m.carenza + m.ridotta + m.integrazione + m.infortunio) * molt)}<Quota valore={(m.carenza + m.ridotta + m.integrazione + m.infortunio) * molt} base={personaleDi("", m.mesePaga)} su="del personale" className="block" /></td><td className={tdn}>{m.persone}</td><td className={tdn}>{m.giorni}</td></tr>
            ))}</tbody>
            <tfoot><tr className="font-semibold"><td className={td}>{conGls ? "Totale, Amazon e GLS insieme" : "Totale"}</td>{[totMesi.carenza, totMesi.integrazione, totMesi.infortunio].map((v, j) => <td key={j} className={tdn}>{eur(v)}<Quota valore={v || null} base={totMesi.lordo} su="della malattia" className="block" /></td>)}
              <td className={tdn}>{eur(totMesi.lordo * molt)}{!conGls && <Quota valore={senzaGls} base={personaleDi("")} su="del personale" className="block" />}</td><td className={tdn}>{persone.length}</td><td className={tdn}>{gg(totMesi.giorni)}</td></tr></tfoot>
          </table></div>
        </section>
        <section className="card flex flex-col gap-2 p-4">
          <h2 className="text-base font-semibold">Per station<Guida {...{ cosa: "Il costo della malattia station per station, dalla più cara. Cliccando una riga filtri la pagina su quella station.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL).", come: "Costo = somma del costo con oneri delle persone della station. € a testa = costo diviso le persone. € per giorno = carenza più integrazione lorde diviso i giorni di malattia. Sotto il costo, in piccolo, la quota sul costo del personale della station negli stessi payroll (report payroll, riclassifiche escluse); GLS non è nel payroll Amazon e resta senza percentuale. La percentuale del totale lascia fuori GLS. Chi nel payroll non ha una station è nella riga «Senza station», senza percentuale. I giorni sono solo quelli delle persone con un costo. € a testa ed € per giorno sono medie: non hanno percentuale.", perche: "Dice in quali station la malattia costa di più e dove l'ufficio paghe riduce la carenza." }} /></h2>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className={th}>Station</th><th className={thn}>Persone</th><th className={thn}>Costo</th><th className={thn}>€ a testa</th><th className={thn}>Giorni</th><th className={thn}>€ per giorno</th><th className={thn}>Con carenza ridotta</th></tr></thead>
            <tbody>{perStation.map((s) => (
              <tr key={s.st} className={s.st ? "cursor-pointer hover:bg-slate-50" : ""} onClick={s.st ? () => setStation(s.st === station ? "" : s.st) : undefined}><td className={td + " font-medium"}>{s.st || "Senza station"}</td><td className={tdn}>{s.persone}</td><td className={tdn + " font-semibold"}>{eur(s.costo)}<Quota valore={s.costo} base={s.st ? personaleDi(s.st) : null} su="del personale" className="block" /></td><td className={tdn}>{eur(s.costo / s.persone)}</td><td className={tdn}>{s.giorni}</td><td className={tdn}>{s.euroGiorno != null ? eur(s.euroGiorno) : "—"}</td><td className={tdn}>{s.ripetitori}</td></tr>
            ))}</tbody>
            {/* di Amazon soltanto: GLS è una station sola, la sua riga è già il suo totale */}
            {totaliPerAppalto(persone, (p) => p.station === "GLS").slice(0, 1).map(({ nome, righe }) => { const costo = sommaDi(righe, (p) => p.totaleConOneri), giorni = sommaDi(righe, (p) => p.giorni); return (
              <tfoot key={nome}><tr className="font-semibold"><td className={td}>{nome}</td><td className={tdn}>{righe.length}</td><td className={tdn}>{eur(costo)}<Quota valore={costo} base={personaleDi(righe.every((p) => p.station === "GLS") ? "GLS" : "")} su="del personale" className="block font-normal" /></td><td className={tdn}>{eur(costo / righe.length)}</td><td className={tdn}>{gg(giorni)}</td><td className={tdn}>{giorni ? eur(sommaDi(righe, (p) => p.malattia) / giorni) : "—"}</td><td className={tdn}>{righe.filter((p) => p.ripetitore).length}</td></tr></tfoot>); })}
          </table></div>
        </section>
      </div>

      <section id="persone" className="card flex scroll-mt-4 flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-base font-semibold">Persone<Guida {...{ cosa: "Le persone una per una, con giorni di malattia, eventi, carenza, integrazione, infortunio e costo totale. In giallo chi ha in busta una carenza ridotta.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL). Gli eventi vengono dallo stesso calendario.", come: "Totale con oneri = carenza + integrazione + infortunio, aumentati di oneri e TFR stimati. I giorni di carenza sono stimati: euro di carenza diviso la paga di un giorno. Se gli eventi non ci sono, si mostra il minimo (3 giorni di carenza per evento). In piccolo: sotto carenza, integrazione e infortunio la quota sul costo lordo della malattia della persona; sotto il totale con oneri la quota sul costo della malattia di tutte le persone in elenco (il costo del personale della singola persona qui non c'è).", perche: "Per sapere chi costa di più e perché: chi ha tanti eventi brevi costa più di chi ha una malattia lunga." }} /></h2>
          <select className="input w-auto" value={ordine} onChange={(e) => setOrdine(e.target.value as Ordine)} aria-label="Ordina per">
            <option value="costo">Più costosi</option><option value="carenzaEuro">Più carenza in euro</option><option value="integrazione">Più integrazione</option><option value="carenza">Più giorni di carenza (più eventi)</option><option value="giorni">Più giorni di malattia</option><option value="euroGiorno">Più cari al giorno</option>
          </select>
          <input className="input w-48" placeholder="Cerca nome" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca nome" />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={soloRipetitori} onChange={(e) => setSoloRipetitori(e.target.checked)} /> solo chi ha la carenza ridotta</label>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={soloTop} onChange={(e) => setSoloTop(e.target.checked)} /> solo il 20% più costoso</label>
          <button type="button" className="btn-secondary ml-auto" onClick={excel}>Scarica Excel</button>
        </div>
        <p className="text-sm font-semibold">{inTabella.length} {inTabella.length === 1 ? "persona" : "persone"} · {NOME_ORDINE[ordine]}{soloRipetitori ? " · solo chi ha la carenza ridotta" : ""}{soloTop ? " · solo il 20% più costoso" : ""}{station ? ` · ${station}` : ""}
          {(soloRipetitori || soloTop || station || cerca) && <button type="button" className="ml-3 text-sm font-normal text-brand underline" onClick={() => { setSoloRipetitori(false); setSoloTop(false); setStation(""); setCerca(""); }}>togli i filtri</button>}</p>
        {ordine === "costo" && !soloTop && filtrate.length > 20 && <p className="text-sm text-ink-muted">Dei primi 10 per costo, {inComune} su 10 sono anche tra i primi 10 per giorni di malattia: gli altri costano per il numero di eventi, non per la durata.</p>}
        <TabellaCorta righe={inTabella.length}><div className="max-h-[640px] overflow-auto"><table className="w-full text-sm" data-tabella-intera>
          <thead className="sticky top-0 bg-white"><tr>
            <th className={th}>#</th><th className={th}>Persona</th><th className={th}>Station</th><th className={thn}>Giorni</th><th className={thn} title="giorni pagati come carenza, stimati dagli euro">Gg carenza</th><th className={thn} title="eventi dal calendario delle buste; se mancano, il minimo (3 giorni di carenza per evento)">Eventi</th>
            <th className={thn}>Carenza</th><th className={thn}>Integrazione</th><th className={thn}>Infortunio</th><th className={thn}>Totale con oneri</th><th className={thn}>€ per giorno</th>
          </tr></thead>
          <tbody>{inTabella.map((p, i) => (
            <tr key={p.matr} className={p.ripetitore ? "bg-warn-soft" : ""}>
              <td className={td + " text-ink-muted"}>{i + 1}</td>
              <td className={td + " font-medium"}>{p.station !== "GLS" && p.matr ? <a className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice: p.matr, gruppo: "SIC" })}`} title="Apri i cedolini della persona">{p.nome}</a> : p.nome}{p.ripetitore && <span className="ml-1 rounded bg-warn px-1 text-[10px] font-bold text-white" title="ha in busta una voce di carenza ridotta (75%, 50% o 25%)">ridotta</span>}</td>
              <td className={td}>{p.station}</td><td className={tdn}>{p.giorni}</td><td className={tdn}>{p.ggCarenza ?? "—"}</td>
              <td className={tdn}>{p.eventi != null ? p.eventi : p.eventiMin != null ? `≥ ${p.eventiMin}` : "—"}</td>
              <td className={tdn}>{eur(p.carenza + p.ridotta)}<Quota valore={p.carenza + p.ridotta || null} base={p.carenza + p.ridotta + p.integrazione + p.infortunio} su="della malattia" className="block" /></td><td className={tdn}>{eur(p.integrazione)}<Quota valore={p.integrazione || null} base={p.carenza + p.ridotta + p.integrazione + p.infortunio} su="della malattia" className="block" /></td><td className={tdn}>{p.infortunio ? eur(p.infortunio) : "—"}<Quota valore={p.infortunio || null} base={p.carenza + p.ridotta + p.integrazione + p.infortunio} su="della malattia" className="block" /></td>
              <td className={tdn + " font-semibold"}>{eur(p.totaleConOneri)}<Quota valore={p.totaleConOneri} base={tot.costo} su="del totale" className="block" /></td><td className={tdn}>{p.euroGiorno != null ? eur(p.euroGiorno) : "—"}</td>
            </tr>
          ))}</tbody>
          {inTabella.length > 0 && <tfoot>{totaliPerAppalto(inTabella, (p) => p.station === "GLS").map(({ nome, righe }) => { const c = sommaDi(righe, (p) => p.carenza + p.ridotta), i = sommaDi(righe, (p) => p.integrazione), f = sommaDi(righe, (p) => p.infortunio), costo = sommaDi(righe, (p) => p.totaleConOneri), giorni = sommaDi(righe, (p) => p.giorni); return (
            <tr key={nome} className="font-semibold"><td className={td}>{nome}</td><td className={td}>{righe.length} {righe.length === 1 ? "persona" : "persone"}</td><td className={td}></td><td className={tdn}>{gg(giorni)}</td><td className={tdn}></td><td className={tdn}></td>
              {[c, i, f].map((v, j) => <td key={j} className={tdn}>{eur(v)}<Quota valore={v || null} base={c + i + f} su="della malattia" className="block font-normal" /></td>)}
              <td className={tdn}>{eur(costo)}</td><td className={tdn}>{giorni ? eur(sommaDi(righe, (p) => p.malattia) / giorni) : "—"}</td></tr>); })}</tfoot>}
        </table></div></TabellaCorta>
      </section>

      <Esplodi id="come-si-calcola" titolo="Come si calcola" riassunto={`Primi tre giorni pagati dall'azienda più integrazione e infortuni, aumentati di oneri e TFR stimati (× ${molt.toLocaleString("it-IT", { maximumFractionDigits: 3 })}).`}>
        <div className="text-sm text-slate-700">
          <p>I primi 3 giorni di ogni evento di malattia (carenza) l&apos;INPS non li paga: li paga l&apos;azienda. Dal 4° giorno l&apos;INPS paga il 50% (66,66% dal 21°) e l&apos;azienda integra la differenza; la quota INPS l&apos;azienda la anticipa e la recupera, quindi non è costo. Il costo qui è carenza + integrazione (+ infortunio), con oneri e TFR stimati (× {molt.toLocaleString("it-IT", { maximumFractionDigits: 3 })}).</p>
          <p className="mt-1"><b>Carenza ridotta in busta.</b> In alcune sedi l&apos;ufficio paghe riduce la paga dei primi tre giorni a chi si ammala spesso a ridosso dei riposi. Quali casi verificare lo dice <Link className="font-semibold text-brand underline" href="/personale-buste/controlli?vista=carenza&station=tutte">Buste paga → Controlli → Carenza</Link>.</p>
          <p className="mt-1 text-slate-500">Payroll caricati: {perMese.map((m) => nomeMese(m.mesePaga)).join(", ")} (malattia dei mesi di lavoro {perMese.map((m) => nomeMese(m.meseLavoro)).join(", ")}). Per l&apos;anno intero carica gli altri mesi in Costo del personale Amazon → Consuntivo. Giorni di carenza stimati dagli euro e dalla paga di un giorno{pagaMediana ? ` (mediana ${eur(pagaMediana)})` : ""}. Gli eventi vengono dal calendario delle buste; nei mesi senza calendario si mostra il minimo stimato (≥ n).</p>
        </div>
      </Esplodi>
    </div>
  );
}
