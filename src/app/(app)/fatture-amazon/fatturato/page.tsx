import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO, bloccoCorto, codiciDs, dsAmazon, indicatoriDs, meseClasse, meseDs, settimanaDs, type Griglia, type RigaFatturato } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../dati";
import { Export } from "./Export";
import { BadgeDato } from "@/components/BadgeDato";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fatturato Amazon — FleetDSP" };

const MESI = ["", "Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const eur = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const VISTE = { ds: "Mese × DS", classe: "Mese × classe", settimana: "Settimana × DS", indicatori: "Rotte e € per rotta" } as const;

async function righe(anno: number, ds: string | null): Promise<RigaFatturato[]> {
  const r = await db.amazonInvoiceLine.findMany({
    where: { anno, ...(ds ? { ds: { in: codiciDs(ds) } } : {}) },
    select: { ds: true, anno: true, mese: true, week: true, classe: true, avere: true, quantita: true, data: true, descrizione: true },
  });
  // DVN5 e DVN6 (rotte extra di DVN1) dentro DVN1; la descrizione serve solo a riconoscere i blocchi corti
  return r.map(({ descrizione, ...x }) => ({ ...x, ds: dsAmazon(x.ds), avere: Number(x.avere), data: x.data.toISOString().slice(0, 10), corto: bloccoCorto(x.classe, descrizione) }));
}

export default async function FatturatoPage({ searchParams }: { searchParams: Promise<{ anno?: string; vista?: string; mese?: string; ds?: string; sett?: string; classe?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const p = await searchParams;
  const solo = await stationUtente(user); // RESP_MEZZI: solo la propria station
  const anniDb = await db.amazonInvoiceLine.findMany({ distinct: ["anno"], select: { anno: true }, orderBy: { anno: "desc" }, ...(solo ? { where: { ds: { in: codiciDs(solo) } } } : {}) });
  const anni = anniDb.map((a) => a.anno);
  const anno = Number(p.anno) || anni[0] || new Date().getFullYear();
  const vista = (p.vista && p.vista in VISTE ? p.vista : "ds") as keyof typeof VISTE;
  // l'anno prima serve solo al confronto della vista Mese × DS
  const [att, prec] = await Promise.all([righe(anno, solo), vista === "ds" ? righe(anno - 1, solo) : Promise.resolve([])]);
  const colDs = solo ? [solo] : DS_FATTURATO;
  const g: Griglia = vista === "classe" ? meseClasse(att, anno) : vista === "settimana" ? settimanaDs(att, anno, colDs) : meseDs(att, anno, colDs);
  const gPrec = prec.length ? meseDs(prec, anno - 1, colDs) : null;
  const mese = Number(p.mese) || null;
  const indicatori = vista === "indicatori" ? indicatoriDs(att, (r) => !mese || r.mese === mese, colDs) : [];
  const totaleIndicatori = (() => {
    const s = (f: (x: (typeof indicatori)[number]) => number) => indicatori.reduce((a, x) => a + f(x), 0);
    const div = (a: number, b: number) => (b ? Math.round((a / b) * 100) / 100 : null);
    const t = { rotteND: s((x) => x.rotteND), avereND: s((x) => x.avereND), rotteSC: s((x) => x.rotteSC), avereSC: s((x) => x.avereSC), rotteSD: s((x) => x.rotteSD), avereSD: s((x) => x.avereSD), avereExtra: s((x) => x.avereExtra), avere: s((x) => x.avere) };
    const rotte = t.rotteND + t.rotteSC + t.rotteSD;
    return { ds: "Totale", ...t, rotte, avereRotte: t.avereND + t.avereSC + t.avereSD, euroND: div(t.avereND, t.rotteND), euroSC: div(t.avereSC, t.rotteSC), euroSD: div(t.avereSD, t.rotteSD), euroPerRotta: div(t.avereND + t.avereSC + t.avereSD, rotte), extraPerRotta: div(t.avereExtra, rotte), euroTotalePerRotta: div(t.avere, rotte) };
  })();
  const link = (q: Record<string, string | number | null>) => `/fatture-amazon/fatturato?${new URLSearchParams(Object.entries({ anno, vista, ...q }).filter(([, v]) => v !== null && String(v) !== "").map(([k, v]) => [k, String(v)])).toString()}`;
  // dettaglio delle fatture dietro una cella o un totale: mese o settimana, station, classe (almeno uno)
  const sett = Number(p.sett) || null;
  const dsDett = solo ?? (p.ds || null);
  const classeDett = p.classe || null;
  const filtroDett = { anno, ...(mese ? { mese } : {}), ...(sett ? { week: sett } : {}), ...(dsDett ? { ds: { in: codiciDs(dsDett) } } : {}), ...(classeDett ? { classe: classeDett } : {}) };
  // nella vista Rotte e € per rotta il mese è solo il filtro della tabella, non un clic su un importo
  const dett = vista !== "indicatori" && (mese || sett || p.ds || classeDett) && (!solo || !p.ds || p.ds === solo)
    ? await db.amazonInvoice.findMany({ where: { righe: { some: filtroDett } }, orderBy: { numero: "asc" }, include: { righe: { where: filtroDett, select: { avere: true } } } })
    : null;
  const titoloDett = [dsDett, classeDett, sett ? `Sett. ${sett}` : mese ? MESI[mese] : null].filter(Boolean).join(" · ");
  // un mese è parziale se non è ancora finito da 2 settimane o se le fatture non arrivano alla sua fine: lì il confronto con l'anno prima non dice nulla
  const ultimoGiorno = att.reduce<string>((m, r) => (r.data && r.data > m ? r.data : m), "");
  const limite = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 14); const o = d.toISOString().slice(0, 10); return ultimoGiorno && ultimoGiorno < o ? ultimoGiorno : o; })();
  const parziale = (m: number) => new Date(Date.UTC(anno, m, 0)).toISOString().slice(0, 10) > limite;
  const cella = (k: string, c: string): Record<string, string> => (vista === "classe" ? { mese: k, classe: c } : vista === "settimana" ? { sett: k, ds: c } : { mese: k, ds: c });
  const puoRegistro = can(user, "fatture.registro");
  const etichetta = vista === "settimana" ? "Settimana" : "Mese";
  // stato dei numeri (review 15/12/2026): l'anno fino all'ultimo giorno fatturato, i mesi non chiusi «parziali»
  const gmA = (d: string) => d.split("-").reverse().join("/");
  const annoChiuso = !!ultimoGiorno && !parziale(12);
  const badgeAnno = ultimoGiorno ? { stato: annoChiuso ? "definitivo" as const : "parziale" as const, periodo: `01/01–${gmA(ultimoGiorno)}`, fonte: "fatture Amazon (PDF importati e storico del file AGGREGATO)", nota: annoChiuso ? undefined : "Anno in corso: rettifiche e incentivi arrivano con circa 2 settimane di ritardo." } : null;
  const badgeMese = (m: number) => (parziale(m) ? <BadgeDato className="ml-1" info={{ stato: "parziale", fonte: "fatture Amazon", nota: `${ultimoGiorno && ultimoGiorno.startsWith(`${anno}-${String(m).padStart(2, "0")}`) ? `Fatture fino al ${gmA(ultimoGiorno)}.` : "Mese nelle ultime 2 settimane: rettifiche e incentivi possono ancora arrivare."} Non confrontarlo con un mese intero.` }} /> : null);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow={solo ? `Soldi · Amazon · fatturato ${solo}` : "Soldi · Amazon · fatturato"} title={`Fatturato Amazon ${anno}${solo ? ` · ${solo}` : ""}`}
        subtitle="AVERE (netto IVA) per giorno di servizio della riga, non per data fattura. Fonti: storico del file AGGREGATO e fatture caricate dai PDF." />
      {badgeAnno && <div className="flex flex-wrap items-center gap-2 text-sm"><span className="text-ink-muted">Dati del {anno}:</span><BadgeDato info={badgeAnno} /><span className="text-xs text-ink-muted">accanto ai mesi non chiusi c&apos;è <span className="badge-warn">parziale</span></span></div>}
      <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Le ultime 2 settimane possono essere incomplete: fatture di rettifica e incentivi arrivano con circa 2 settimane di ritardo.</p>

      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(VISTE).map(([k, l]) => <Link key={k} href={link({ vista: k })} className={vista === k ? "btn-primary h-10" : "btn-secondary h-10"}>{l}</Link>)}
        <span className="mx-2 h-6 w-px bg-line" />
        {anni.map((a) => <Link key={a} href={`/fatture-amazon/fatturato?anno=${a}&vista=${vista}`} className={`${a === anno ? "badge-ok" : "badge-neutral"} min-h-[44px] px-4`}>{a}</Link>)}
      </div>

      {att.length === 0 ? (
        <p className="card p-5 text-sm text-ink-muted">Nessuna riga per il {anno}. L&apos;admin carica lo storico da <Link className="underline" href="/fatture-amazon/allinea">Controllo con il tuo file</Link> → Carica storico righe; le fatture importate dai PDF si aggiungono da sole.</p>
      ) : vista === "indicatori" ? (
        <section className="card overflow-x-auto p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-[19px] font-semibold">Rotte e € per rotta {mese ? `· ${MESI[mese]} ${anno}` : `· anno ${anno}`}<Guida cosa={"Per ogni station le rotte fatte, il fatturato e quanto rende una rotta: next day, same day, extra e totale."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"€ per rotta = importo delle rotte ÷ numero di rotte. Le rotte più corte della standard da 7h48 (SWA di DER1, cargo bike e Micro Oversize di DLO4, blocchi da 3h54, 4h, 5h48, 6h48…) hanno una tariffa più bassa: stanno in una colonna a parte, così il next day mostra la rotta standard; nel totale contano. Il cargo bike si fattura a blocchi da 3h54: 2 blocchi = 1 rotta, in tutto il sito. Gli extra (carburante, bonus, training, incentivi) si dividono per tutte le rotte. € per rotta con extra = fatturato totale ÷ rotte totali. Percentuale in piccolo: sotto l'AVERE next day, same day ed extra = quella parte sul fatturato totale della stessa station nello stesso periodo; sotto l'AVERE totale di una station = la station sul fatturato di tutte le station dello stesso periodo."} perche={"Per confrontare le station a parità di rotte."} /></h2>
            {mese ? badgeMese(mese) : badgeAnno && <BadgeDato info={badgeAnno} />}
            <Link href={link({ vista: "indicatori" })} className={!mese ? "badge-ok" : "badge-neutral"}>anno</Link>
            {[...new Set(att.map((r) => r.mese))].sort((a, b) => a - b).map((m) => <Link key={m} href={link({ vista: "indicatori", mese: m })} className={mese === m ? "badge-ok" : "badge-neutral"}>{MESI[m]}</Link>)}
          </div>
          <table className="table-base text-sm">
            <thead>
              <tr><th rowSpan={2}>DS</th><th colSpan={3} className="border-l border-line text-center">Next day</th><th colSpan={3} className="border-l border-line text-center">Blocchi corti (sotto 7h48)</th><th colSpan={3} className="border-l border-line text-center">Same day</th><th colSpan={2} className="border-l border-line text-center">Extra</th><th colSpan={3} className="border-l border-line text-center">Totale</th></tr>
              <tr>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">AVERE</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">AVERE</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">AVERE</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">AVERE</th><th className="text-right">per rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">AVERE</th><th className="text-right">€/rotta con extra</th>
              </tr>
            </thead>
            <tbody>{[...indicatori, totaleIndicatori].map((x) => (
              <tr key={x.ds} className={x.ds === "Totale" ? "font-semibold" : ""}>
                <td className="font-mono font-semibold">{x.ds}</td>
                <td className="border-l border-line text-right">{x.rotteND.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(x.avereND)}<Quota valore={x.avereND} base={x.avere} su="" className="block" /></td><td className="text-right font-mono font-semibold">{eur(x.euroND)}</td>
                <td className="border-l border-line text-right">{x.rotteSC ? x.rotteSC.toLocaleString("it-IT") : "—"}</td><td className="text-right font-mono">{x.rotteSC ? <>{eur(x.avereSC)}<Quota valore={x.avereSC} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSC)}</td>
                <td className="border-l border-line text-right">{x.rotteSD ? x.rotteSD.toLocaleString("it-IT") : "—"}</td><td className="text-right font-mono">{x.rotteSD ? <>{eur(x.avereSD)}<Quota valore={x.avereSD} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSD)}</td>
                <td className="border-l border-line text-right font-mono">{eur(x.avereExtra)}<Quota valore={x.avereExtra} base={x.avere} su="" className="block" /></td><td className="text-right font-mono">{eur(x.extraPerRotta)}</td>
                <td className="border-l border-line text-right">{x.rotte.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(x.avere)}{x.ds !== "Totale" && <Quota valore={x.avere} base={totaleIndicatori.avere} su="" className="block" />}</td><td className="text-right font-mono font-semibold">{eur(x.euroTotalePerRotta)}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="mt-2 text-xs text-ink-faint">Next = classi ND_* senza SWA e cargo bike. Blocchi corti = rotte più corte della standard da 7h48, pagate meno, tenute a parte perché abbasserebbero il €/rotta del next day: SWA (MFN Pickup, DER1, 178,17 €), cargo bike (DLO4, 132,71 € a blocco: 2 blocchi = 1 rotta, come la tariffa da 265,42 €), Micro Oversize (DLO4) e i blocchi da 3h54, 4h, 5h48, 6h48 ecc. (178–253 €). Le rotte più lunghe (8h18, 8h33, 9h) restano nel next day. Same day contato come il forecast: ogni giorno A + il maggiore tra B e C (B e C le fa lo stesso furgone). Extra = classi EXTRA_* (carburante, bonus, abort, training, incentivi, altro), divisi per tutte le rotte. €/rotta con extra = AVERE totale / rotte totali. In piccolo sotto l&apos;AVERE di next day, blocchi corti, same day ed extra: % dell&apos;AVERE totale della stessa riga; sotto l&apos;AVERE totale di una DS: % del totale di tutte le DS.</p>
        </section>
      ) : (
        <section className="card p-4 md:p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-[19px] font-semibold">{VISTE[vista]} · {anno}<Guida cosa={"Il fatturato Amazon dell'anno senza IVA, diviso per mese o settimana e per station o classe di servizio."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"Somma dell'imponibile delle righe, messe nel giorno in cui è stato fatto il servizio e non alla data della fattura. Nella vista Mese × DS, Δ % = (totale del mese − stesso mese dell'anno prima) ÷ anno prima; è grigio e 'parziale' se il mese non è finito da almeno 2 settimane o se le fatture non arrivano ancora alla sua fine. Percentuale in piccolo: sotto ogni importo = la station (o la classe) sul totale dello stesso mese o settimana; sotto il totale del mese o della settimana = quel periodo sul fatturato dell'anno; sotto il totale di una colonna = la station (o la classe) sul fatturato dell'anno."} perche={"È il ricavo vero di ogni mese; le ultime 2 settimane possono essere incomplete."} /></h2>
            <Export titolo={`${VISTE[vista]} ${anno}`} etichetta={etichetta} g={g} nome={`fatturato_${vista}_${anno}${solo ? "_" + solo : ""}.xlsx`} />
          </div>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>{etichetta}</th>{g.colonne.map((c) => <th key={c} className="text-right">{c}</th>)}<th className="text-right">TOTALE</th>{vista === "ds" && gPrec && <><th className="text-right">{anno - 1}</th><th className="text-right">Δ %</th></>}</tr></thead>
              <tbody>
                {g.righe.map((r) => {
                  const k = String(r);
                  const pr = gPrec?.totRiga[k];
                  return (
                    <tr key={k}>
                      <td className="font-semibold">{vista === "settimana" ? `Sett. ${r}` : <>{MESI[Number(r)]}{badgeMese(Number(r))}</>}</td>
                      {g.colonne.map((c) => (
                        <td key={c} className="text-right font-mono">
                          {g.valori[k][c] ? <><Link className="hover:text-brand hover:underline" href={link(cella(k, c))}>{eur(g.valori[k][c])}</Link><Quota valore={g.valori[k][c]} base={g.totRiga[k]} su={vista === "settimana" ? "della settimana" : "del mese"} className="block" /></> : ""}
                        </td>
                      ))}
                      <td className="text-right font-mono font-semibold"><Link className="hover:text-brand hover:underline" href={link(vista === "settimana" ? { sett: k } : { mese: k })}>{eur(g.totRiga[k])}</Link><Quota valore={g.totRiga[k]} base={g.totale} su="dell'anno" className="block" /></td>
                      {vista === "ds" && gPrec && <><td className="text-right font-mono text-ink-muted">{pr ? eur(pr) : "—"}</td><td className={`text-right font-mono ${pr && !parziale(Number(k)) ? (g.totRiga[k] >= pr ? "text-ok" : "text-danger") : "text-ink-muted"}`}>{pr ? `${(((g.totRiga[k] - pr) / pr) * 100).toFixed(1)}%${parziale(Number(k)) ? " parziale" : ""}` : "—"}</td></>}
                    </tr>
                  );
                })}
                <tr className="border-t-2 font-bold"><td>TOTALE</td>{g.colonne.map((c) => <td key={c} className="text-right font-mono">{g.totCol[c] ? <><Link className="hover:text-brand hover:underline" href={link(vista === "classe" ? { classe: c } : { ds: c })}>{eur(g.totCol[c])}</Link><Quota valore={g.totCol[c]} base={g.totale} su="dell'anno" className="block font-normal" /></> : eur(g.totCol[c])}</td>)}<td className="text-right font-mono">{eur(g.totale)}</td>{vista === "ds" && gPrec && <><td className="text-right font-mono">{eur(gPrec.totale)}</td><td /></>}</tr>
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-ink-faint">Clicca un importo o un totale per vedere le fatture che lo compongono.</p>
        </section>
      )}

      {dett && (
        <section className="card overflow-x-auto p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Fatture {titoloDett} {anno} ({dett.length})<Guida cosa={"Le fatture che hanno almeno una riga nella cella o nel totale cliccato (mese o settimana, station, classe). Il numero apre la fattura."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"AVERE della scelta = solo le righe che rispettano la scelta (mese o settimana, station, classe). AVERE fattura = tutta la fattura. La percentuale in piccolo è l'AVERE della scelta sull'AVERE di tutta la fattura."} perche={"Per risalire dall'importo del mese alle fatture che lo compongono."} /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Numero</th><th>Tipo</th><th>Periodo</th><th>Fonte</th><th className="text-right">AVERE della scelta</th><th className="text-right">AVERE fattura</th></tr></thead>
            <tbody>
              {dett.map((f) => (
                <tr key={f.id}>
                  <td className="font-mono text-xs">{puoRegistro ? <Link className="text-brand hover:underline" href={`/fatture-amazon/registro/${encodeURIComponent(f.numero)}`}>{f.numero}</Link> : f.numero}</td>
                  <td>{f.tipo}</td><td>{f.periodoDa.toLocaleDateString("it-IT", { timeZone: "UTC" })} – {f.periodoA.toLocaleDateString("it-IT", { timeZone: "UTC" })}</td><td>{f.fonte}</td>
                  <td className="text-right font-mono">{eur(f.righe.reduce((s, x) => s + Number(x.avere), 0))}<Quota valore={f.righe.reduce((s, x) => s + Number(x.avere), 0)} base={Number(f.sommaAvere)} su="della fattura" className="block" /></td><td className="text-right font-mono">{eur(Number(f.sommaAvere))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
