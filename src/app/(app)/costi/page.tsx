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
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { fraseStima, nomeMese, scartoScritto, totaleConfrontabile, ultimoVero, type GruppoCosto, type RigaStima } from "./sintesi";
import { meseSucc, mesiPayroll, stimaSicPagataNel, utenteCosti, versioniCDL } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo del personale — FleetDSP" };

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
  const righe: RigaStima[] = elenco.map((m) => ({ mese: m, STD: { stima: st.get(`${m}|STD`) || null, vero: ad.get(m) || null }, SIC: { stima: stSic.get(m) || null, vero: pa.get(m) || null }, fatturato: fatt.get(m) ?? null }));
  const quote = (v: number | null, base: number | null | undefined) => (v ? <Quota valore={v} base={base} su="del fatturato" className="block" /> : null);
  // in testa: l'ultimo mese con il costo vero, gruppo per gruppo (possono essere due mesi diversi)
  const tessera = (g: GruppoCosto) => {
    const u = ultimoVero(righe, g), nome = g === "STD" ? "Somministrati" : "Dipendenti";
    return (
      <NumeroDettaglio etichetta={`${nome}${ds ? ` di ${ds}` : ""}: scarto della stima`} valore={u ? scartoScritto(u[g].stima, u[g].vero) : "—"} href={u ? `/costi/consuntivo?mese=${u.mese}` : "/costi/consuntivo"}
        guida={{ cosa: `Di quanto la stima dei ${nome.toLowerCase()} si è allontanata dal costo vero, nell'ultimo mese di cui il costo vero si conosce. Con il meno la stima era troppo bassa.`, da: g === "STD" ? "la stima salvata in Fine mese e l'ADIT (fattura dell'agenzia) dello stesso mese" : "la stima salvata in Fine mese e il report payroll \"Costi del personale PS\" con la paga del 27 del mese dopo", come: "(stima − costo vero) ÷ costo vero: è lo stesso scarto della tabella qui sotto. In piccolo, quanto pesano stima e costo vero sul fatturato Amazon dello stesso mese; se il mese non è fatturato fino alla fine la percentuale non c'è.", perche: "Dice quanto ci si può fidare della stima di fine mese." }}
        sotto={!u ? "Non trovo ancora un costo vero." : <>{nomeMese(u.mese)}{u[g].stima ? <Quota valore={u[g].stima} base={u.fatturato} su="del fatturato, stima" className="block" /> : <span className="block">La stima di quel mese non la trovo.</span>}<Quota valore={u[g].vero} base={u.fatturato} su="del fatturato, costo vero" className="block" /></>} />
    );
  };
  const tot = { STD: totaleConfrontabile(righe, "STD"), SIC: totaleConfrontabile(righe, "SIC") };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi" title="Costo del personale"
        subtitle="La stima che facciamo a fine mese contro quello che paghiamo davvero." />
      {elenco.length > 0 && (
        <section className="flex flex-col gap-3" aria-label="Di quanto abbiamo sbagliato l'ultima stima">
          <p className="text-[17px] font-semibold leading-snug">{fraseStima(righe, "STD", ds)}<span className="mt-1 block">{fraseStima(righe, "SIC", ds)}</span></p>
          <div className="grid grid-cols-2 gap-3">{tessera("STD")}{tessera("SIC")}</div>
        </section>
      )}
      <FiltroDs base="/costi" attiva={ds} />
      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Mese per mese: stima e costo vero{ds ? ` · solo ${ds}` : ""}<Guida cosa={"Per ogni mese la stima del costo del personale e il costo vero, per i somministrati (STD) e per i dipendenti (SIC)."} da={"Le stime salvate in Fine mese; l'ADIT (fattura dell'agenzia) per gli STD; il report payroll \"Costi del personale PS\" per i SIC."} come={"Scarto = (stima − costo vero) ÷ costo vero. Per i SIC si confronta la paga del 27 del mese dopo (senza tredicesime, liquidazioni e GLS) con la stima di quella stessa busta: lo stesso abbinamento e lo stesso totale del Consuntivo. Sotto ogni importo, in piccolo, il peso sul fatturato Amazon dello stesso mese di competenza (imponibile delle fatture, delle stesse DS del filtro, come i ricavi del Conto economico); se il mese non è fatturato non compare. La riga Totale somma solo i mesi che hanno tutti e due i numeri: quanti sono è scritto nella riga, e possono essere diversi tra somministrati e dipendenti."} perche={"Per vedere subito quanto la stima si è avvicinata al costo vero, mese per mese. Il mese apre Fine mese; ADIT, paga e scarti aprono il Consuntivo del mese con il dettaglio per station."} /></h2>
        {elenco.length === 0 ? (
          <p className="text-sm text-ink-muted">Nessuna stima salvata e nessun consuntivo caricato. Si parte da <Link className="underline" href="/costi/parametri">Parametri e anagrafica</Link>: controlla tariffe e festivi e carica l&apos;anagrafica CDL. Poi <Link className="underline" href="/costi/fine-mese">Fine mese</Link> → Calcola costi → Salva stima.</p>
        ) : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Mese (competenza)</th><th className="text-right">Stima STD €</th><th className="text-right">ADIT (fattura agenzia) €</th><th className="text-right">Scarto STD</th><th className="text-right">Stima SIC €</th><th className="text-right">Paga del 27 del mese dopo €</th><th className="text-right">Scarto SIC</th></tr></thead>
            <tbody>{righe.map(({ mese: m, STD: { stima: s1, vero: c1 }, SIC: { stima: s2, vero: c2 }, fatturato: f }) => {
              const cons = `/costi/consuntivo?mese=${m}`;
              // stato del mese (review 15/12/2026): costo vero (ADIT, paga) = definitivo, solo la stima = stima, niente = manca
              const sStd: Stato = c1 ? "definitivo" : s1 ? "stima" : "mancante", sSic: Stato = c2 ? "definitivo" : s2 ? "stima" : "mancante";
              const nota = `STD: ${sStd === "definitivo" ? "ADIT arrivato" : sStd === "stima" ? "solo la stima, ADIT non ancora arrivato" : "niente"}. SIC: ${sSic === "definitivo" ? "paga del 27 arrivata" : sSic === "stima" ? "solo la stima, paga non ancora arrivata" : "niente"}.`;
              return <tr key={m}><td className="font-semibold"><Link className="underline" href={`/costi/fine-mese?mese=${m}`}>{m.split("-").reverse().join("/")}</Link> <BadgeDato info={{ stato: statoPeggiore([sStd, sSic]), fonte: "stime di Fine mese, ADIT dell'agenzia, report payroll", nota }} /></td><td className="text-right font-mono">{s1 ? eur(s1) : "—"}{quote(s1, f)}</td><td className="text-right font-mono">{c1 ? <Link className="underline decoration-dotted" href={cons}>{eur(c1)}</Link> : "—"}{quote(c1, f)}</td><td className="text-right font-mono">{s1 && c1 ? <Link className="underline decoration-dotted" href={cons}>{scartoScritto(s1, c1)}</Link> : "—"}</td><td className="text-right font-mono">{s2 ? eur(s2) : "—"}{quote(s2, f)}</td><td className="text-right font-mono">{c2 ? <Link className="underline decoration-dotted" href={cons}>{eur(c2)}</Link> : "—"}{quote(c2, f)}</td><td className="text-right font-mono">{s2 && c2 ? <Link className="underline decoration-dotted" href={cons}>{scartoScritto(s2, c2)}</Link> : "—"}</td></tr>;
            })}</tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale<span className="block text-xs font-normal text-ink-muted">solo i mesi con stima e costo vero: {tot.STD?.mesi ?? 0} per i somministrati, {tot.SIC?.mesi ?? 0} per i dipendenti</span></td>
              {(["STD", "SIC"] as const).flatMap((g) => { const t = tot[g]; return [
                <td key={`${g}s`} className="text-right font-mono">{t ? eur(t.stima) : "—"}{t && quote(t.stima, t.fatturato)}</td>,
                <td key={`${g}v`} className="text-right font-mono">{t ? eur(t.vero) : "—"}{t && quote(t.vero, t.fatturato)}</td>,
                <td key={`${g}d`} className="text-right font-mono">{t ? scartoScritto(t.stima, t.vero) : "—"}</td>,
              ]; })}
            </tr></tfoot>
          </table></div>
        )}
      </section>
      <p className="text-sm text-ink-muted">Anagrafica CDL in uso: {versioni[0] ? <b>{versioni[0].mese.split("-").reverse().join("/")} ({versioni[0].teste} teste, CDL {eur(versioni[0].cdl)} €)</b> : "nessuna"}.</p>
    </div>
  );
}
