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
import { colonnaSalvata, fraseNonLetti, fraseStima, nomeMese, scartoScritto, totaleConfrontabile, senzaStation, troppoLontani, ultimoVero, type GruppoCosto, type NonLetto, type RigaStima } from "./sintesi";
import { leggiMesiPayroll, leggiStimaSalvata, meseSucc, stimaSicPagataNel, utenteCosti, versioniCDL } from "./dati";

export const dynamic = "force-dynamic";
export const metadata = { title: "Costo del personale Amazon — FleetDSP" };

const eur = (v: number) => v.toLocaleString("it-IT", { maximumFractionDigits: 0, useGrouping: "always" });

/** Indice: griglia mesi × (stima STD, stima SIC, ADIT ricevuto, payroll ricevuto, delta %). */
export default async function CostiPage({ searchParams }: { searchParams: Promise<{ ds?: string }> }) {
  await utenteCosti();
  // ?ds=: solo quella DS (stime, ADIT e payroll per station), per arrivare dal Cruscotto già filtrati
  const ds = dsScelta((await searchParams).ds);
  const cod = ds ? codiciDs(ds) : undefined;
  // null = lettura non riuscita: la pagina lo dice, non scrive che il dato non c'è
  const [stimeL, aditL, payrollL, versioni] = await Promise.all([
    db.stimaCosti.groupBy({ by: ["mese", "popolazione", "creataIl", "station"], where: { voce: "TOTALE", ...(cod ? { station: { in: cod } } : {}) }, _sum: { importo: true }, orderBy: { creataIl: "asc" } }).catch(() => null),
    db.aditRiga.groupBy({ by: ["meseFattura"], where: cod ? { station: { in: cod } } : undefined, _sum: { costo: true } }).catch(() => null),
    leggiMesiPayroll(cod).catch(() => null),
    versioniCDL(),
  ]);
  const stime = stimeL ?? [], adit = aditL ?? [], payroll = payrollL ?? [];
  const mesi = new Set<string>();
  // l'ultima stima salvata di ogni mese, station per station (le righe arrivano dalla più vecchia: vince l'ultima versione)
  const st = new Map<string, { il: number; per: Map<string, number> }>();
  for (const s of stime) {
    mesi.add(s.mese);
    const k = `${s.mese}|${s.popolazione}`, il = s.creataIl.getTime();
    const x = st.get(k)?.il === il ? st.get(k)! : st.set(k, { il, per: new Map() }).get(k)!;
    x.per.set(s.station, (x.per.get(s.station) ?? 0) + Number(s._sum.importo ?? 0));
  }
  const ad = new Map(adit.map((a) => { mesi.add(a.meseFattura); return [a.meseFattura, Number(a._sum.costo ?? 0)]; }));
  // Stesso abbinamento del Consuntivo: per il mese M, paga del 27 di M+1 (senza riclassifiche e GLS, mesiPayroll)
  // contro la stima della busta pagata quel giorno (sicPagataNel(M+1), la regola di stimaSicPagataNel).
  const prec = (m: string) => { const [a, b] = m.split("-").map(Number); return b === 1 ? `${a - 1}-12` : `${a}-${String(b - 1).padStart(2, "0")}`; };
  const pa = new Map(payroll.map((p) => { mesi.add(prec(p.mese)); return [prec(p.mese), p.importo]; }));
  const elenco = [...mesi].sort().reverse();
  const stSic = new Map(await Promise.all(elenco.map(async (m) => {
    const s = await stimaSicPagataNel(meseSucc(m), leggiStimaSalvata).catch(() => undefined);
    const per = new Map<string, number>();
    for (const r of s?.righe ?? []) if (r.voce === "TOTALE" && (!cod || cod.includes(r.station))) per.set(r.station, (per.get(r.station) ?? 0) + r.importo);
    return [m, s === undefined ? undefined : per] as const;
  })));
  // fatturato Amazon del mese (delle DS filtrate): imponibile delle righe di fattura, come i ricavi del Conto economico (src/lib/conto/dati.ts)
  const anniF = [...new Set(elenco.map((m) => Number(m.slice(0, 4))))];
  const rm = anniF.length ? await ricaviPerDsMese(anniF).catch(() => null) : null;
  // solo i mesi fatturati fino alla fine (ricavoMese): in un mese aperto la percentuale sarebbe gonfiata
  const fatt = new Map<string, number>(rm ? elenco.flatMap((m) => { const v = ricavoMese(rm, m, ds || null); return v ? [[m, v] as [string, number]] : []; }) : []);
  // con una station scelta le altre non mancano: non sono state chieste
  const stima = (per: Map<string, number> | null | undefined) => { const c = per ? colonnaSalvata(per) : null; return { stima: c?.totale || null, mancano: ds ? [] : c?.mancano ?? [] }; };
  const righe: RigaStima[] = elenco.map((m) => ({ mese: m, STD: { ...stima(st.get(`${m}|STD`)?.per), vero: ad.get(m) || null }, SIC: { ...stima(stSic.get(m)), vero: pa.get(m) || null }, fatturato: fatt.get(m) ?? null }));
  const nonLetti: Record<GruppoCosto, NonLetto> = { STD: { stima: !stimeL, vero: !aditL }, SIC: { stima: [...stSic.values()].includes(undefined), vero: !payrollL } };
  const avviso = fraseNonLetti(nonLetti);
  const quote = (v: number | null, base: number | null | undefined) => (v ? <Quota valore={v} base={base} su="del fatturato" className="block" /> : null);
  // in testa: l'ultimo mese con il costo vero, gruppo per gruppo (possono essere due mesi diversi)
  const tessera = (g: GruppoCosto) => {
    const u = ultimoVero(righe, g), lontani = !!u && troppoLontani(u[g].stima, u[g].vero), nome = g === "STD" ? "Somministrati" : "Dipendenti";
    return (
      <NumeroDettaglio etichetta={`${nome}${ds ? ` di ${ds}` : ""}: di quanto abbiamo sbagliato`} valore={u && !lontani ? scartoScritto(u[g].stima, u[g].vero) : "—"} href={u ? `/costi/consuntivo?mese=${u.mese}` : "/costi/consuntivo"}
        guida={{ cosa: `Di quanto la stima dei ${nome.toLowerCase()} si è allontanata dal costo vero, nell'ultimo mese di cui il costo vero si conosce. Con il meno la stima era troppo bassa.`, da: g === "STD" ? "la stima salvata in Fine mese e la fattura dell'agenzia (ADIT) dello stesso mese" : "la stima salvata in Fine mese e le paghe (Costi del personale PS) del 27 del mese dopo", come: "(stima − costo vero) ÷ costo vero, come nella tabella qui sotto. Se i due numeri sono lontanissimi (oltre il 100%) la percentuale non si mostra: uno dei due è da controllare. In piccolo, quanto pesano stima e costo vero sul fatturato Amazon dello stesso mese; se il mese non è fatturato fino alla fine la percentuale non c'è.", perche: "Dice quanto ci si può fidare della stima di fine mese." }}
        sotto={nonLetti[g].vero ? "Non riesco a leggere il costo vero." : !u ? "Non trovo ancora un costo vero." : <>{nomeMese(u.mese)}{lontani && <span className="block text-warn">stima e costo vero molto lontani: uno dei due è da controllare</span>}{u[g].stima ? <Quota valore={u[g].stima} base={u.fatturato} su="del fatturato, stima" className="block" /> : <span className="block">{nonLetti[g].stima ? "Non riesco a leggere la stima di quel mese." : "Non trovo la stima di quel mese."}</span>}{!!u[g].mancano?.length && <span className="block text-warn">stima {senzaStation(u[g].mancano!)}</span>}<Quota valore={u[g].vero} base={u.fatturato} su="del fatturato, costo vero" className="block" /></>} />
    );
  };
  const tot = { STD: totaleConfrontabile(righe, "STD"), SIC: totaleConfrontabile(righe, "SIC") };
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/costi" title="Costo del personale Amazon"
        subtitle="La stima che facciamo a fine mese contro quello che paghiamo davvero." />
      {(elenco.length > 0 || avviso) && (
        <section className="flex flex-col gap-3" aria-label="Di quanto abbiamo sbagliato l'ultima stima">
          <p className="text-[17px] font-semibold leading-snug">{fraseStima(righe, "STD", ds, nonLetti.STD)}<span className="mt-1 block">{fraseStima(righe, "SIC", ds, nonLetti.SIC)}</span></p>
          <div className="grid grid-cols-2 gap-3">{tessera("STD")}{tessera("SIC")}</div>
        </section>
      )}
      <FiltroDs base="/costi" attiva={ds} />
      <section className="card p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">Mese per mese: stima e costo vero{ds ? ` · solo ${ds}` : ""}<Guida cosa={"Per ogni mese la stima del costo del personale e il costo vero, per i somministrati e per i dipendenti."} da={"Le stime salvate in Fine mese; la fattura dell'agenzia (ADIT) per i somministrati; le paghe (Costi del personale PS) per i dipendenti."} come={"Di quanto si è sbagliato = (stima − costo vero) ÷ costo vero. Per i dipendenti si confronta la paga del 27 del mese dopo (senza tredicesime, liquidazioni e GLS) con la stima di quella stessa busta: lo stesso abbinamento e lo stesso totale del Consuntivo. Sotto ogni importo, in piccolo, il peso sul fatturato Amazon dello stesso mese (IVA esclusa, delle station scelte); se il mese non è tutto in fattura non compare. La riga Totale somma solo i mesi che hanno tutti e due i numeri: quanti sono è scritto nella riga, e possono essere diversi tra somministrati e dipendenti."} perche={"Per vedere subito quanto la stima si è avvicinata al costo vero, mese per mese. Il mese apre Fine mese; fattura, paga e percentuali aprono il Consuntivo del mese, station per station."} /></h2>
        {avviso && <p className="mb-3 text-sm text-warn">{avviso}</p>}
        {elenco.length === 0 ? !avviso && (
          <p className="text-sm text-ink-muted">Non c&apos;è ancora nessuna stima e nessun costo vero. Si parte da <Link className="underline" href="/costi/parametri">Parametri e anagrafica</Link>, con il file dei costi delle persone (CDL). Poi in <Link className="underline" href="/costi/fine-mese">Fine mese</Link> si calcola la stima e si salva.</p>
        ) : (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Mese di lavoro</th><th className="text-right">Somministrati, stima €</th><th className="text-right">Fattura dell&apos;agenzia €</th><th className="text-right">Di quanto si è sbagliato</th><th className="text-right">Dipendenti, stima €</th><th className="text-right">Paga del 27 del mese dopo €</th><th className="text-right">Di quanto si è sbagliato</th></tr></thead>
            <tbody>{righe.map(({ mese: m, STD: { stima: s1, vero: c1 }, SIC: { stima: s2, vero: c2 }, fatturato: f }) => {
              const cons = `/costi/consuntivo?mese=${m}`;
              // stato del mese (review 15/12/2026): costo vero (ADIT, paga) = definitivo, solo la stima = stima, niente = manca
              const sStd: Stato = c1 ? "definitivo" : s1 ? "stima" : "mancante", sSic: Stato = c2 ? "definitivo" : s2 ? "stima" : "mancante";
              const nota = `Somministrati: ${sStd === "definitivo" ? "fattura arrivata" : nonLetti.STD.vero ? "fattura non letta, ricarica la pagina" : sStd === "stima" ? "solo la stima, la fattura non è ancora arrivata" : nonLetti.STD.stima ? "stima non letta, ricarica la pagina" : "non c'è niente"}. Dipendenti: ${sSic === "definitivo" ? "paga del 27 arrivata" : nonLetti.SIC.vero ? "paga non letta, ricarica la pagina" : sSic === "stima" ? "solo la stima, la paga non è ancora arrivata" : nonLetti.SIC.stima ? "stima non letta, ricarica la pagina" : "non c'è niente"}.`;
              return <tr key={m}><td className="font-semibold"><Link className="underline" href={`/costi/fine-mese?mese=${m}`}>{nomeMese(m)}</Link> <BadgeDato info={{ stato: statoPeggiore([sStd, sSic]), fonte: "stime di Fine mese, fattura dell'agenzia, paghe", nota }} /></td><td className="text-right font-mono">{s1 ? eur(s1) : "—"}{quote(s1, f)}</td><td className="text-right font-mono">{c1 ? <Link className="underline decoration-dotted" href={cons}>{eur(c1)}</Link> : "—"}{quote(c1, f)}</td><td className="text-right font-mono">{s1 && c1 ? <Link className="underline decoration-dotted" href={cons}>{troppoLontani(s1, c1) ? "da guardare" : scartoScritto(s1, c1)}</Link> : "—"}</td><td className="text-right font-mono">{s2 ? eur(s2) : "—"}{quote(s2, f)}</td><td className="text-right font-mono">{c2 ? <Link className="underline decoration-dotted" href={cons}>{eur(c2)}</Link> : "—"}{quote(c2, f)}</td><td className="text-right font-mono">{s2 && c2 ? <Link className="underline decoration-dotted" href={cons}>{troppoLontani(s2, c2) ? "da guardare" : scartoScritto(s2, c2)}</Link> : "—"}</td></tr>;
            })}</tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale<span data-quota className="block text-xs font-normal text-ink-muted">solo i mesi con stima e costo vero: {tot.STD?.mesi ?? 0} per i somministrati, {tot.SIC?.mesi ?? 0} per i dipendenti</span></td>
              {(["STD", "SIC"] as const).flatMap((g) => { const t = tot[g]; return [
                <td key={`${g}s`} className="text-right font-mono">{t ? eur(t.stima) : "—"}{t && quote(t.stima, t.fatturato)}</td>,
                <td key={`${g}v`} className="text-right font-mono">{t ? eur(t.vero) : "—"}{t && quote(t.vero, t.fatturato)}</td>,
                <td key={`${g}d`} className="text-right font-mono">{t ? (troppoLontani(t.stima, t.vero) ? "da guardare" : scartoScritto(t.stima, t.vero)) : "—"}</td>,
              ]; })}
            </tr></tfoot>
          </table></div>
        )}
      </section>
      <p className="text-sm text-ink-muted">File dei costi delle persone (CDL): {versioni[0] ? <b>{nomeMese(versioni[0].mese)}, {versioni[0].teste} persone, {eur(versioni[0].cdl)} €</b> : "non ancora caricato"}.</p>
    </div>
  );
}
