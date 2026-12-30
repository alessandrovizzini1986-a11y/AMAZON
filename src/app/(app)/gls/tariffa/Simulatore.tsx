"use client";

import { useMemo, useState } from "react";
import { Esplodi } from "@/components/Esplodi";
import { LineeSerie, ScaricaExcel } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { NESSUNA_MOSSA, mogCheBastano, settimane, simula, stesseMosse, type Gruppo, type Mosse, type PersoneSim, type ProvaSalvata } from "@/domain/gls/simulatorePersone";
import { MESI_NOMI } from "@/lib/mesi";
import { Prove } from "./Prove";
import { euro, fraseSimulatore, n } from "./sintesi";

const GRUPPI: { id: Gruppo; nome: string; spiega: string }[] = [
  { id: "fissi", nome: "Autisti fissi", spiega: "con i motricisti" },
  { id: "partTime", nome: "Part-time", spiega: "martedì, mercoledì e giovedì" },
  { id: "mog", nome: "MOG", spiega: "si chiamano nei giorni in cui manca qualcuno" },
];
const media = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
const segno = (x: number) => (x > 0 ? `+${n(x)}` : x < 0 ? `−${n(-x)}` : "0");

/** Una casella in cui si può scrivere davvero: mentre si scrive («-», o vuota) resta com'è; il conto parte quando c'è un numero. */
function Casella({ valore, metti, svuota, ...x }: { valore: number; metti: (v: number) => void; svuota?: () => void; className: string; "aria-label": string }) {
  const [bozza, setBozza] = useState<string | null>(null);
  return <input {...x} type="text" inputMode="text" autoComplete="off" value={bozza ?? String(valore)} onFocus={(e) => e.target.select()} onBlur={() => { if (bozza?.trim() === "") svuota?.(); setBozza(null); }}
    onChange={(e) => { const t = e.target.value.replace("−", "-"); setBozza(t); if (/^\s*[+-]?\d+\s*$/.test(t)) metti(Number(t)); }} />;
}

/** Il foglio SIMULATORE nella pagina: tre gruppi di persone da muovere, per tutto l'anno o un mese solo. Una prova si salva con un nome. */
export function Simulatore({ p, prove, tolte }: { p: PersoneSim; prove: ProvaSalvata[]; tolte: { id: string; nome: string }[] }) {
  const [anno, setAnno] = useState<0 | 1>(0), [m, setM] = useState<Mosse>(NESSUNA_MOSSA);
  const e = useMemo(() => simula(p, anno, m), [p, anno, m]), sett = useMemo(() => settimane(e.giorni).filter((s) => s.g.rotte > 0), [e]);
  const mosso = !stesseMosse(m, NESSUNA_MOSSA), mesi = MESI_NOMI.map((x) => x.slice(0, 3).toLowerCase());
  const piu = (g: Gruppo, v: number) => setM((x) => ({ ...x, [g]: { ...x[g], piu: Math.max(-150, Math.min(150, Math.round(v) || 0)) } }));
  const mese = (g: Gruppo, k: number, v: number | null) => setM((x) => { const q = { ...x[g].mesi }; if (v === null) delete q[k]; else q[k] = Math.max(0, Math.min(300, v)); return { ...x, [g]: { ...x[g], mesi: q } }; });
  const righe: { nome: string; v: number[]; tot: string; f?: (x: number) => string; rosso?: boolean; forte?: boolean }[] = [
    { nome: "Rotte da fare", v: e.mesi.map((x) => x.rotte), tot: n(e.rotte) },
    { nome: "Rotte senza autista", v: e.mesi.map((x) => x.senza), tot: n(e.senza), rosso: true, forte: true },
    { nome: "Giorni in cui manca qualcuno", v: e.mesi.map((x) => x.giorniScoperti), tot: n(e.giorniScoperti), rosso: true },
    { nome: "Autisti che mancano nel giorno peggiore", v: e.mesi.map((x) => x.peggiore), tot: `${n(e.peggiore)} al massimo`, rosso: true },
    { nome: "Presenti senza rotta, in media al giorno", v: e.mesi.map((x) => x.fermi), tot: n(media(e.mesi.map((x) => x.fermi)), 1), f: (x) => n(x, 1) },
    { nome: "Costo di fissi e ufficio", v: e.mesi.map((x) => x.costoFissi), tot: euro(e.mesi.reduce((s, x) => s + x.costoFissi, 0)), f: euro },
    { nome: "Costo dei part-time", v: e.mesi.map((x) => x.costoPartTime), tot: euro(e.mesi.reduce((s, x) => s + x.costoPartTime, 0)), f: euro },
    { nome: "Costo dei MOG", v: e.mesi.map((x) => x.costoMog), tot: euro(e.mesi.reduce((s, x) => s + x.costoMog, 0)), f: euro },
    { nome: "Costo delle persone", v: e.mesi.map((x) => x.costo), tot: euro(e.costo), f: euro, forte: true },
    { nome: "In più (+) o in meno (−) del piano", v: e.mesi.map((x) => x.costo - x.piano), tot: segno(Math.round(e.costo - e.piano)), f: (x) => segno(Math.round(x)) },
  ];
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Anno">
        {([0, 1] as const).map((a) => <button key={a} type="button" aria-pressed={anno === a} onClick={() => { setAnno(a); setM((x) => ({ fissi: { ...x.fissi, mesi: {} }, partTime: { ...x.partTime, mesi: {} }, mog: { ...x.mog, mesi: {} } })); }} className={`h-11 rounded-full border px-4 text-sm font-medium ${anno === a ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised hover:border-brand"}`}>{2027 + a}</button>)}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {GRUPPI.map((g) => (
          <div key={g.id} className="rounded-control border border-line p-3">
            <p className="font-semibold">{g.nome}</p><p className="text-[13px] text-ink-muted">{g.spiega}</p>
            <div className="mt-2 flex items-center gap-2">
              <button type="button" className="btn-secondary h-11 w-11 px-0 text-lg" aria-label={`${g.nome}: uno in meno`} onClick={() => piu(g.id, m[g.id].piu - 1)}>−</button>
              <Casella className="input h-11 w-20 text-center font-semibold tabular-nums" aria-label={`${g.nome}: in più o in meno del piano`} valore={m[g.id].piu} metti={(v) => piu(g.id, v)} svuota={() => piu(g.id, 0)} />
              <button type="button" className="btn-secondary h-11 w-11 px-0 text-lg" aria-label={`${g.nome}: uno in più`} onClick={() => piu(g.id, m[g.id].piu + 1)}>+</button>
            </div>
            <p className="mt-2 text-[13px] text-ink-muted">{p.oggi ? `Oggi ${n(p.oggi[g.id])} · ` : ""}in media nel {2027 + anno}: <b className="text-ink">{n(media(e.teste[g.id]), 1)}</b></p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {/* i MOG sono gli unici che si chiamano nel giorno che serve: per questo il buco si copre con loro */}
        <button type="button" className="btn-secondary h-11" onClick={() => setM((x) => ({ ...x, mog: { piu: 0, mesi: Object.fromEntries(mogCheBastano(p, anno, x).map((v, k) => [k, v])) } }))}>Metti i MOG che bastano</button>
        <button type="button" className="btn-secondary h-11" disabled={!mosso} onClick={() => setM(NESSUNA_MOSSA)}>Torna al piano</button>
      </div>
      <p aria-live="polite" className={`rounded-control px-4 py-3 ${e.senza ? "bg-danger-soft" : "bg-ok-soft"}`}>{fraseSimulatore(e, 2027 + anno)}</p>
      <Prove p={p} anno={anno} mosse={m} prove={prove} tolte={tolte} apri={(x) => { setAnno(x.anno); setM(x.mosse); }} />
      <div>
        <p className="mb-2 text-sm font-semibold">Il giorno peggiore di ogni settimana</p>
        <LineeSerie descrizione={`Autisti che ci sono e rotte da fare nel giorno peggiore di ogni settimana del ${2027 + anno}`} differenza={false} periodi={sett.map((s, i) => { const t = `${Number(s.g.data.slice(8))} ${mesi[s.g.mese - 1]}`; return { chiave: s.lunedi, etichetta: i % 4 === 0 ? t : "", stretta: i % 12 === 0 ? t : "", nome: anno ? `Settimana ${i + 1}, ${mesi[s.g.mese - 1]}` : `Giorno ${t}`, nota: s.g.senza ? `mancano ${n(s.g.senza)} autisti` : undefined }; })} serie={[{ nome: "Autisti che ci sono", colore: COLORI.blu, valori: sett.map((s) => s.g.fissi + s.g.partTime + s.g.mog) }, { nome: "Rotte da fare", colore: COLORI.arancio, valori: sett.map((s) => s.g.rotte) }]} />
        <p className="mt-1 text-sm text-ink-muted">Dove la linea delle rotte sta sopra, manca qualcuno.</p>
      </div>
      <Esplodi dentro id="simulatore-mesi" titolo="Mese per mese, e un mese solo da cambiare" riassunto="Scrivi quante persone vuoi in un mese. Casella vuota = torna il numero del piano.">
        <div className="overflow-x-auto"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella="larga" data-tabella-intera data-senza-striscia>
          <thead><tr><th scope="col">Voce</th>{mesi.map((x) => <th key={x} scope="col" className="!text-right">{x}</th>)}<th scope="col" className="!text-right">Anno</th></tr></thead>
          <tbody>
            {GRUPPI.map((g) => <tr key={g.id}><td className="min-w-[11rem] font-semibold">{g.nome}</td>{e.teste[g.id].map((v, k) => <td key={k} className="text-right"><Casella aria-label={`${g.nome}, ${MESI_NOMI[k]}`} className={`input h-10 w-16 px-1 text-right tabular-nums ${m[g.id].mesi[k] !== undefined ? "border-brand font-semibold" : ""}`} valore={v} metti={(q) => mese(g.id, k, q)} svuota={() => mese(g.id, k, null)} /></td>)}<td className="whitespace-nowrap text-right font-semibold">{n(media(e.teste[g.id]), 1)} in media</td></tr>)}
            {righe.map((r) => <tr key={r.nome} className={r.forte ? "font-semibold" : ""}><td className="min-w-[11rem]">{r.nome}</td>{r.v.map((v, k) => <td key={k} className={`whitespace-nowrap text-right tabular-nums ${r.rosso && v > 0 ? "text-danger" : ""}`}>{(r.f ?? n)(v)}</td>)}<td className="whitespace-nowrap text-right font-semibold tabular-nums">{r.tot}</td></tr>)}
          </tbody>
        </table></div>
        <div className="mt-2"><ScaricaExcel file={`Simulatore persone GLS ${2027 + anno}`} colonne={["Voce", ...mesi, "Anno"]} righe={[...GRUPPI.map((g) => [g.nome, ...e.teste[g.id], `${n(media(e.teste[g.id]), 1)} in media`]), ...righe.map((r) => [r.nome, ...r.v, r.tot])]} /></div>
      </Esplodi>
      <Esplodi dentro id="simulatore-come" titolo="Come si calcola" riassunto="Giorno per giorno, con le regole del foglio SIMULATORE.">
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Le rotte di ogni giorno vengono dal piano, fino al tetto di rotte e ai mezzi del mese. Quelle in più passano al giorno dopo.</li>
          <li>Prima guidano i fissi presenti: a quelli a libro paga si tolgono gli assenti di quel mese.</li>
          <li>Poi i part-time, solo martedì, mercoledì e giovedì. Poi i MOG, fino a quanti ne hai.</li>
          <li>Quello che resta è una rotta senza autista. Non passa al giorno dopo: si conta e basta.</li>
          <li>Un fisso in più costa {euro(p.costoAutista)} al mese. Una giornata di part-time o di MOG costa {euro(p.costoGiornata, 2)}.</li>
          <li>Un MOG si paga comunque per {n(p.minimoMog, 1)} giornate al mese, anche se lavora meno.</li>
          <li>Il costo non comprende struttura, mezzi e uscita degli autisti. Le rotte e i mezzi non cambiano muovendo le persone.</li>
        </ol>
      </Esplodi>
    </div>
  );
}
