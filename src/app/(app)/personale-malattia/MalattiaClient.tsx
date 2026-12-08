"use client";

import { useMemo, useState } from "react";
import { Guida } from "@/components/Guida";
import { quotaTop, type MeseMalattia, type PersonaMalattia } from "@/domain/personale/malattiaCosto";

const eur = (n: number) => n.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const th = "px-2 py-1.5 text-left text-xs font-semibold text-slate-600 border-b border-slate-300 whitespace-nowrap", thn = th + " text-right";
const td = "px-2 py-1.5 border-b border-slate-100", tdn = td + " text-right tabular-nums";
type Ordine = "costo" | "giorni" | "euroGiorno" | "carenza";
type TestoGuida = { cosa: string; da: string; come?: string; perche?: string; fonte?: { href: string; nome: string } };

export function MalattiaClient({ persone, perMese, pagaMediana, molt }: { persone: PersonaMalattia[]; perMese: MeseMalattia[]; pagaMediana: number | null; molt: number }) {
  const [station, setStation] = useState("");
  const [cerca, setCerca] = useState("");
  const [ordine, setOrdine] = useState<Ordine>("costo");
  const [soloRipetitori, setSoloRipetitori] = useState(false);
  const stations = useMemo(() => [...new Set(persone.map((p) => p.station).filter(Boolean))].sort(), [persone]);
  const filtrate = useMemo(() => persone.filter((p) => (!station || p.station === station) && (!soloRipetitori || p.ripetitore) && (!cerca || p.nome.toLowerCase().includes(cerca.toLowerCase()))), [persone, station, cerca, soloRipetitori]);
  const ordinate = useMemo(() => [...filtrate].sort((a, b) =>
    ordine === "giorni" ? b.giorni - a.giorni : ordine === "euroGiorno" ? (b.euroGiorno ?? -1) - (a.euroGiorno ?? -1) : ordine === "carenza" ? (b.ggCarenza ?? -1) - (a.ggCarenza ?? -1) : b.totaleConOneri - a.totaleConOneri), [filtrate, ordine]);
  const tot = useMemo(() => {
    const s = (f: (p: PersonaMalattia) => number) => filtrate.reduce((x, p) => x + f(p), 0);
    return { costo: s((p) => p.totaleConOneri), carenza: s((p) => p.carenza + p.ridotta), integrazione: s((p) => p.integrazione), infortunio: s((p) => p.infortunio), giorni: s((p) => p.giorni), ripetitori: filtrate.filter((p) => p.ripetitore).length };
  }, [filtrate]);
  const perStation = useMemo(() => stations.map((st) => {
    const l = persone.filter((p) => p.station === st), costo = l.reduce((x, p) => x + p.totaleConOneri, 0), giorni = l.reduce((x, p) => x + p.giorni, 0), mal = l.reduce((x, p) => x + p.malattia, 0);
    return { st, persone: l.length, costo, giorni, euroGiorno: giorni ? mal / giorni : null, ripetitori: l.filter((p) => p.ripetitore).length };
  }).sort((a, b) => b.costo - a.costo), [persone, stations]);
  const lordo = tot.carenza + tot.integrazione + tot.infortunio;
  const top10Giorni = new Set([...filtrate].sort((a, b) => b.giorni - a.giorni).slice(0, 10).map((p) => p.matr));
  const inComune = ordinate.slice(0, 10).filter((p) => ordine === "costo" && top10Giorni.has(p.matr)).length;

  const excel = async () => {
    const ExcelJS = (await import("exceljs")).default;
    const { tabella, scarica } = await import("@/lib/presenze/excelUtil");
    const wb = new ExcelJS.Workbook();
    tabella(wb.addWorksheet("Persone"), "Persone", [
      { name: "Nome", width: 30 }, { name: "Matricola" }, { name: "Station" }, { name: "Giorni malattia" }, { name: "Giorni carenza (stima)" }, { name: "Eventi" }, { name: "Eventi minimi" },
      { name: "Carenza €", numFmt: "#,##0.00" }, { name: "Carenza ridotta €", numFmt: "#,##0.00" }, { name: "Integrazione €", numFmt: "#,##0.00" }, { name: "Infortunio €", numFmt: "#,##0.00" },
      { name: "Totale con oneri €", numFmt: "#,##0.00" }, { name: "€ per giorno", numFmt: "#,##0.00" }, { name: "Ripetitore (art. 54 bis)" },
    ], ordinate.map((p) => [p.nome, p.matr, p.station, p.giorni, p.ggCarenza, p.eventi, p.eventiMin, p.carenza, p.ridotta, p.integrazione, p.infortunio, p.totaleConOneri, p.euroGiorno, p.ripetitore ? "SI" : ""]));
    tabella(wb.addWorksheet("Per mese"), "PerMese", [
      { name: "Payroll (busta)" }, { name: "Mese di lavoro" }, { name: "Carenza €", numFmt: "#,##0.00" }, { name: "Carenza ridotta €", numFmt: "#,##0.00" }, { name: "Integrazione €", numFmt: "#,##0.00" }, { name: "Infortunio €", numFmt: "#,##0.00" },
      { name: "Totale con oneri €", numFmt: "#,##0.00" }, { name: "Persone" }, { name: "Giorni malattia" },
    ], perMese.map((m) => [nomeMese(m.mesePaga), nomeMese(m.meseLavoro), m.carenza, m.ridotta, m.integrazione, m.infortunio, (m.carenza + m.ridotta + m.integrazione + m.infortunio) * molt, m.persone, m.giorni]));
    await scarica(wb, `Costo_malattia_SIC${station ? `_${station}` : ""}.xlsx`);
  };

  if (!persone.length) return <p className="card p-4 text-sm text-slate-600">Non c&apos;è ancora un report payroll con le voci di carenza e integrazione: caricalo in Costi → Consuntivo.</p>;
  return (
    <div className="flex flex-col gap-5">
      <div className="card p-4 text-sm text-slate-700">
        <p><b>Come si calcola.</b> I primi 3 giorni di ogni evento di malattia (carenza) l&apos;INPS non li paga: li paga l&apos;azienda al 100%. Dal 4° giorno l&apos;INPS paga il 50% (66,66% dal 21°) e l&apos;azienda integra la differenza; la quota INPS l&apos;azienda la anticipa e la recupera, quindi non è costo. Il costo qui è carenza + integrazione (+ infortunio), con oneri e TFR stimati (× {molt.toLocaleString("it-IT", { maximumFractionDigits: 3 })}).</p>
        <p className="mt-1"><b>Ripetitori (art. 54 bis CCNL)</b>: dal 4° evento nell&apos;anno a ridosso del riposo la carenza scende al 75%, 50%, 25%; chi ha queste voci in busta è già oltre il 3° evento.</p>
        <p className="mt-1 text-slate-500">Payroll caricati: {perMese.map((m) => nomeMese(m.mesePaga)).join(", ")} (malattia dei mesi di lavoro {perMese.map((m) => nomeMese(m.meseLavoro)).join(", ")}). Per l&apos;anno intero carica gli altri mesi in Costi → Consuntivo. Giorni di carenza stimati dagli euro e dalla paga di un giorno{pagaMediana ? ` (mediana ${eur(pagaMediana)})` : ""}. Gli eventi vengono dal calendario delle buste; nei mesi senza calendario si mostra il minimo stimato (≥ n).</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {([
          ["Costo a carico azienda", eur(tot.costo), "con oneri e TFR", { cosa: "Quanto è costata all'azienda la malattia (e l'infortunio) delle persone in elenco, nei mesi di payroll caricati.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Carenza + integrazione + infortunio, il tutto aumentato di oneri e TFR stimati (il moltiplicatore è scritto nel riquadro in alto).", perche: "È il conto finale: quanto pesa la malattia sul costo del personale." }],
          ["Carenza (primi 3 giorni)", lordo ? `${Math.round((tot.carenza / lordo) * 100)}%` : "—", `${eur(tot.carenza)} lordi`, { cosa: "Quanta parte del costo viene dai primi 3 giorni di ogni malattia, che l'azienda paga per intero.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Carenza (anche quella ridotta) diviso il totale lordo di carenza, integrazione e infortunio.", perche: "Se è alta, il costo viene da tante malattie brevi più che da malattie lunghe." }],
          ["Integrazione dal 4° giorno", eur(tot.integrazione), "lordi", { cosa: "Quanto l'azienda ha aggiunto a quello che paga l'INPS dal 4° giorno di malattia.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Somma delle voci di integrazione delle persone in elenco, al lordo.", perche: "È la parte di costo che viene dalle malattie lunghe." }],
          ["Il 20% delle persone pesa", `${Math.round(quotaTop(filtrate, 0.2) * 100)}%`, `su ${filtrate.length} persone`, { cosa: "Quanta parte del costo viene dal 20% delle persone più costose.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Si mettono le persone in ordine di costo, si prende il primo 20% e si divide il loro costo per il costo di tutti.", perche: "Dice se il costo è di pochi: in quel caso conviene lavorare su quelle persone." }],
          ["Ripetitori (54 bis)", String(tot.ripetitori), "carenza ridotta in busta", { cosa: "Quante persone hanno in busta la carenza ridotta (75%, 50% o 25%).", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione.", come: "Si contano le persone con almeno una voce di carenza ridotta: vuol dire che sono oltre il 3° evento dell'anno a ridosso del riposo. Qui comanda quello che ha fatto l'ufficio paghe. Buste paga → Controlli → Carenza fa il conto opposto: conta gli eventi dai calendari in archivio (una malattia a cavallo di due mesi vale un evento solo) e segnala chi andava ridotto ed è stato pagato pieno. Gli eventi di questa pagina sono contati mese per mese.", perche: "Sono le persone con più malattie brevi e ripetute.", fonte: { href: "/personale-buste/controlli?vista=carenza&station=tutte", nome: "Controllo della carenza" } }],
        ] as [string, string, string, TestoGuida][]).map(([t, v, s, gu]) => (
          <div key={t} className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t}<Guida {...gu} /></div><div className="mt-1 text-2xl font-bold tabular-nums">{v}</div><div className="text-xs text-ink-faint">{s}</div></div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-2 p-4">
          <h2 className="text-base font-semibold">Mese per mese<Guida {...{ cosa: "Il costo della malattia di tutte le station, un mese di lavoro per riga, con il payroll in cui è stato pagato.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL).", come: "Per ogni payroll si sommano carenza, integrazione e infortunio. Con oneri = quella somma aumentata di oneri e TFR stimati. Persone = chi ha almeno una di queste voci.", perche: "Fa vedere i mesi in cui la malattia è costata di più." }} /></h2>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className={th}>Malattia di</th><th className={thn}>Carenza</th><th className={thn}>Integrazione</th><th className={thn}>Infortunio</th><th className={thn}>Con oneri</th><th className={thn}>Persone</th><th className={thn}>Giorni</th></tr></thead>
            <tbody>{perMese.map((m) => (
              <tr key={m.mesePaga}><td className={td}>{nomeMese(m.meseLavoro)}<div className="text-xs text-ink-muted">payroll {nomeMese(m.mesePaga)}</div></td><td className={tdn}>{eur(m.carenza + m.ridotta)}</td><td className={tdn}>{eur(m.integrazione)}</td><td className={tdn}>{eur(m.infortunio)}</td>
                <td className={tdn + " font-semibold"}>{eur((m.carenza + m.ridotta + m.integrazione + m.infortunio) * molt)}</td><td className={tdn}>{m.persone}</td><td className={tdn}>{m.giorni}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
        <section className="card flex flex-col gap-2 p-4">
          <h2 className="text-base font-semibold">Per station<Guida {...{ cosa: "Il costo della malattia station per station, dalla più cara. Cliccando una riga filtri la pagina su quella station.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL).", come: "Costo = somma del costo con oneri delle persone della station. € a testa = costo diviso le persone. € per giorno = carenza più integrazione lorde diviso i giorni di malattia.", perche: "Dice in quali station la malattia costa di più e dove ci sono più ripetitori." }} /></h2>
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr><th className={th}>Station</th><th className={thn}>Persone</th><th className={thn}>Costo</th><th className={thn}>€ a testa</th><th className={thn}>Giorni</th><th className={thn}>€ per giorno</th><th className={thn}>Ripetitori</th></tr></thead>
            <tbody>{perStation.map((s) => (
              <tr key={s.st} className="cursor-pointer hover:bg-slate-50" onClick={() => setStation(s.st === station ? "" : s.st)}><td className={td + " font-medium"}>{s.st}</td><td className={tdn}>{s.persone}</td><td className={tdn + " font-semibold"}>{eur(s.costo)}</td><td className={tdn}>{eur(s.costo / s.persone)}</td><td className={tdn}>{s.giorni}</td><td className={tdn}>{s.euroGiorno != null ? eur(s.euroGiorno) : "—"}</td><td className={tdn}>{s.ripetitori}</td></tr>
            ))}</tbody>
          </table></div>
        </section>
      </div>

      <section className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-base font-semibold">Persone<Guida {...{ cosa: "Le persone una per una, con giorni di malattia, eventi, carenza, integrazione, infortunio e costo totale. In giallo i ripetitori.", da: "Il report payroll \"Costi del personale PS\", voci di carenza e integrazione. I giorni di malattia vengono dal calendario presenze delle buste paga (LUL). Gli eventi vengono dallo stesso calendario.", come: "Totale con oneri = carenza + integrazione + infortunio, aumentati di oneri e TFR stimati. I giorni di carenza sono stimati: euro di carenza diviso la paga di un giorno. Se gli eventi non ci sono, si mostra il minimo (3 giorni di carenza per evento).", perche: "Per sapere chi costa di più e perché: chi ha tanti eventi brevi costa più di chi ha una malattia lunga." }} /></h2>
          <select className="input w-auto" value={station} onChange={(e) => setStation(e.target.value)} aria-label="Station"><option value="">Tutte le station</option>{stations.map((s) => <option key={s}>{s}</option>)}</select>
          <select className="input w-auto" value={ordine} onChange={(e) => setOrdine(e.target.value as Ordine)} aria-label="Ordina per">
            <option value="costo">Più costosi</option><option value="carenza">Più giorni di carenza (più eventi)</option><option value="giorni">Più giorni di malattia</option><option value="euroGiorno">Più cari al giorno</option>
          </select>
          <input className="input w-48" placeholder="Cerca nome" value={cerca} onChange={(e) => setCerca(e.target.value)} aria-label="Cerca nome" />
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={soloRipetitori} onChange={(e) => setSoloRipetitori(e.target.checked)} /> solo ripetitori</label>
          <button type="button" className="btn-secondary ml-auto" onClick={excel}>Scarica Excel</button>
        </div>
        {ordine === "costo" && filtrate.length > 20 && <p className="text-sm text-ink-muted">Dei primi 10 per costo, {inComune} su 10 sono anche tra i primi 10 per giorni di malattia: gli altri costano per il numero di eventi, non per la durata.</p>}
        <div className="max-h-[640px] overflow-auto"><table className="w-full text-sm">
          <thead className="sticky top-0 bg-white"><tr>
            <th className={th}>#</th><th className={th}>Persona</th><th className={th}>Station</th><th className={thn}>Giorni</th><th className={thn} title="giorni pagati come carenza, stimati dagli euro">Gg carenza</th><th className={thn} title="eventi dal calendario delle buste; se mancano, il minimo (3 giorni di carenza per evento)">Eventi</th>
            <th className={thn}>Carenza</th><th className={thn}>Integrazione</th><th className={thn}>Infortunio</th><th className={thn}>Totale con oneri</th><th className={thn}>€ per giorno</th>
          </tr></thead>
          <tbody>{ordinate.map((p, i) => (
            <tr key={p.matr} className={p.ripetitore ? "bg-warn-soft" : ""}>
              <td className={td + " text-ink-muted"}>{i + 1}</td>
              <td className={td + " font-medium"}>{p.station !== "GLS" && p.matr ? <a className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice: p.matr, gruppo: "SIC" })}`} title="Apri i cedolini della persona">{p.nome}</a> : p.nome}{p.ripetitore && <span className="ml-1 rounded bg-warn px-1 text-[10px] font-bold text-white" title="ha carenza ridotta in busta: oltre il 3° evento a ridosso del riposo (art. 54 bis)">54 bis</span>}</td>
              <td className={td}>{p.station}</td><td className={tdn}>{p.giorni}</td><td className={tdn}>{p.ggCarenza ?? "—"}</td>
              <td className={tdn}>{p.eventi != null ? p.eventi : p.eventiMin != null ? `≥ ${p.eventiMin}` : "—"}</td>
              <td className={tdn}>{eur(p.carenza + p.ridotta)}</td><td className={tdn}>{eur(p.integrazione)}</td><td className={tdn}>{p.infortunio ? eur(p.infortunio) : "—"}</td>
              <td className={tdn + " font-semibold"}>{eur(p.totaleConOneri)}</td><td className={tdn}>{p.euroGiorno != null ? eur(p.euroGiorno) : "—"}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>
    </div>
  );
}
