import { Guida } from "@/components/Guida";
import Link from "next/link";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { ricavoMese, ricaviPerDsMese } from "@/lib/fatture/ricaviMese";
import { codiciDs, dsAmazon } from "@/domain/fatture/fatturato";
import { Quota } from "@/components/Quota";
import { BadgeDato } from "@/components/BadgeDato";
import { statoPeggiore, type Stato } from "@/domain/statoDato";
import { meseSucc, mesiPayroll, stimaSicPagataNel, utenteCosti, versioniCDL } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costi del personale — FleetDSP" };

const eur = (v: number) => v.toLocaleString("it-IT", { maximumFractionDigits: 0 });

/** Indice: griglia mesi × (stima STD, stima SIC, ADIT ricevuto, payroll ricevuto, delta %). */
export default async function CostiPage({ searchParams }: { searchParams: Promise<{ ds?: string }> }) {
  await utenteCosti();
  // ?ds=: solo quella DS (stime, ADIT e payroll per station), per arrivare dal Cruscotto già filtrati
  const ds = dsScelta((await searchParams).ds);
  const cod = ds ? codiciDs(ds) : undefined;
  const [stime, adit, payroll, versioni] = await Promise.all([
    db.stimaCosti.groupBy({ by: ["mese", "popolazione", "creataIl"], where: { voce: "TOTALE", ...(cod ? { station: { in: cod } } : {}) }, _sum: { importo: true }, orderBy: { creataIl: "asc" } }).catch(() => []),
    db.aditRiga.groupBy({ by: ["meseFattura"], where: cod ? { station: { in: cod } } : undefined, _sum: { costo: true } }).catch(() => []),
    mesiPayroll(cod),
    versioniCDL(),
  ]);
  const mesi = new Set<string>();
  const st = new Map<string, number>();
  for (const s of stime) { mesi.add(s.mese); st.set(`${s.mese}|${s.popolazione}`, Number(s._sum.importo ?? 0)); }
  const ad = new Map(adit.map((a) => { mesi.add(a.meseFattura); return [a.meseFattura, Number(a._sum.costo ?? 0)]; }));
  // Stesso abbinamento del Consuntivo: per il mese M, paga del 27 di M+1 (senza riclassifiche e GLS, mesiPayroll)
  // contro la stima della busta pagata quel giorno (stimaSicPagataNel(M+1)).
  const prec = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };
  const pa = new Map(payroll.map((p) => { mesi.add(prec(p.mese)); return [prec(p.mese), p.importo]; }));
  const elenco = [...mesi].sort().reverse();
  const stSic = new Map(await Promise.all(elenco.map(async (m) => {
    const s = await stimaSicPagataNel(meseSucc(m));
    return [m, s ? s.righe.filter((r) => r.voce === "TOTALE" && (!cod || cod.includes(r.station))).reduce((t, r) => t + r.importo, 0) : 0] as const;
  })));
  // fatturato Amazon del mese (delle DS filtrate): imponibile delle righe di fattura, come i ricavi del Conto economico (src/lib/conto/dati.ts)
  const anniF = [...new Set(elenco.map((m) => Number(m.slice(0, 4))))];
  const rm = anniF.length ? await ricaviPerDsMese(anniF).catch(() => null) : null;
  // solo i mesi fatturati fino alla fine (ricavoMese): in un mese aperto la percentuale sarebbe gonfiata
  const fatt = new Map<string, number>(rm ? elenco.flatMap((m) => { const v = ricavoMese(rm, m, ds || null); return v ? [[m, v] as [string, number]] : []; }) : []);
  const delta = (s?: number, c?: number) => (s && c ? `${(((s - c) / c) * 100).toLocaleString("it-IT", { maximumFractionDigits: 1, signDisplay: "always" })} %` : "—");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Soldi · Costo del personale" title="Costi del personale"
        subtitle="STD (Adecco): costo di competenza del mese, confrontato con l'ADIT che arriva ~5 settimane dopo. SIC (interni): busta che si paga il 27 del mese dopo, confrontata con i Costi del personale PS." />
      <FiltroDs base="/costi" attiva={ds} />
      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Mesi{ds ? ` · solo ${ds}` : ""}<Guida cosa={"Per ogni mese la stima del costo del personale e il costo vero, per i somministrati (STD) e per i dipendenti (SIC)."} da={"Le stime salvate in Fine mese; l'ADIT (fattura dell'agenzia) per gli STD; il report payroll \"Costi del personale PS\" per i SIC."} come={"Scarto = (stima − costo vero) ÷ costo vero. Per i SIC si confronta la paga del 27 del mese dopo (senza tredicesime, liquidazioni e GLS) con la stima di quella stessa busta: lo stesso abbinamento e lo stesso totale del Consuntivo. Sotto ogni importo, in piccolo, il peso sul fatturato Amazon dello stesso mese di competenza (imponibile delle fatture, delle stesse DS del filtro, come i ricavi del Conto economico); se il mese non è fatturato non compare."} perche={"Per vedere subito quanto la stima si è avvicinata al costo vero, mese per mese. Il mese apre Fine mese; ADIT, paga e scarti aprono il Consuntivo del mese con il dettaglio per station."} /></h2>
        {elenco.length === 0 ? (
          <p className="text-sm text-ink-muted">Nessuna stima salvata e nessun consuntivo caricato. Si parte da <Link className="underline" href="/costi/parametri">Parametri e anagrafica</Link>: controlla tariffe e festivi e carica l&apos;anagrafica CDL. Poi <Link className="underline" href="/costi/fine-mese">Fine mese</Link> → Calcola costi → Salva stima.</p>
        ) : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Mese (competenza)</th><th className="text-right">Stima STD €</th><th className="text-right">ADIT (fattura agenzia) €</th><th className="text-right">Scarto STD</th><th className="text-right">Stima SIC €</th><th className="text-right">Paga del 27 del mese dopo €</th><th className="text-right">Scarto SIC</th></tr></thead>
            <tbody>{elenco.map((m) => {
              const s1 = st.get(`${m}|STD`), c1 = ad.get(m), s2 = stSic.get(m) || undefined, c2 = pa.get(m), cons = `/costi/consuntivo?mese=${m}`;
              const f = fatt.get(m), q = (v?: number) => (v ? <Quota valore={v} base={f} su="del fatturato" className="block" /> : null);
              // stato del mese (review 15/12/2026): costo vero (ADIT, paga) = definitivo, solo la stima = stima, niente = manca
              const sStd: Stato = c1 ? "definitivo" : s1 ? "stima" : "mancante", sSic: Stato = c2 ? "definitivo" : s2 ? "stima" : "mancante";
              const nota = `STD: ${sStd === "definitivo" ? "ADIT arrivato" : sStd === "stima" ? "solo la stima, ADIT non ancora arrivato" : "niente"}. SIC: ${sSic === "definitivo" ? "paga del 27 arrivata" : sSic === "stima" ? "solo la stima, paga non ancora arrivata" : "niente"}.`;
              return <tr key={m}><td className="font-semibold"><Link className="underline" href={`/costi/fine-mese?mese=${m}`}>{m.split("-").reverse().join("/")}</Link> <BadgeDato info={{ stato: statoPeggiore([sStd, sSic]), fonte: "stime di Fine mese, ADIT dell'agenzia, report payroll", nota }} /></td><td className="text-right font-mono">{s1 ? eur(s1) : "—"}{q(s1)}</td><td className="text-right font-mono">{c1 ? <Link className="underline decoration-dotted" href={cons}>{eur(c1)}</Link> : "—"}{q(c1)}</td><td className="text-right font-mono">{s1 && c1 ? <Link className="underline decoration-dotted" href={cons}>{delta(s1, c1)}</Link> : "—"}</td><td className="text-right font-mono">{s2 ? eur(s2) : "—"}{q(s2)}</td><td className="text-right font-mono">{c2 ? <Link className="underline decoration-dotted" href={cons}>{eur(c2)}</Link> : "—"}{q(c2)}</td><td className="text-right font-mono">{s2 && c2 ? <Link className="underline decoration-dotted" href={cons}>{delta(s2, c2)}</Link> : "—"}</td></tr>;
            })}</tbody>
          </table></div>
        )}
      </section>
      <p className="text-sm text-ink-muted">Anagrafica CDL in uso: {versioni[0] ? <b>{versioni[0].mese.split("-").reverse().join("/")} ({versioni[0].teste} teste, CDL {eur(versioni[0].cdl)} €)</b> : "nessuna"}.</p>
    </div>
  );
}
