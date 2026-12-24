import { Guida } from "@/components/Guida";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { utenteCon } from "../dati";
import { annullaEsportazione } from "./actions";
import { Aiuto } from "@/components/Aiuto";
import { DA_INCOLLARE } from "@/domain/fatture/allinea";
import { codiciDs } from "@/domain/fatture/fatturato";
import { oggiRoma, puoGiro } from "@/lib/portale-sync/server";
import { STATI_RICORSO } from "@/domain/incentivi/stati";
import { quante } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Registro fatture Amazon — FleetDSP" };

/** Righe disegnate subito e tetto con "Mostra tutte" (il tetto è quello di sempre). */
const RIGHE_SUBITO = 50;
const MASSIMO = 500;

const STATI = { tutte: "Tutte", esportata: "Esportate", presente: "Presenti in fatt_2026", entrambi: "Esportate e presenti", "da-incollare": "Esportate ma non in fatt_2026" } as const;
const eur = (x: unknown) => Number(x).toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const gg = (d: Date | null) => (d ? d.toLocaleDateString("it-IT", { timeZone: "UTC" }) : "—");

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ ds?: string; da?: string; a?: string; stato?: string; q?: string; tutte?: string; incentivi?: string }> }) {
  const user = await utenteCon("fatture.registro");
  const p = await searchParams;
  const stato = (p.stato && p.stato in STATI ? p.stato : "tutte") as keyof typeof STATI;
  const where: Prisma.AmazonInvoiceWhereInput = {
    // una station comprende i codici accorpati (DVN1 → DVN5, DVN6); con «solo incentivo» vale la DS scritta sulla fattura
    // (gli incentivi di DVN5, DVN6 e DLZ3 sono separati: link dalla pagina Premi di Natale da Amazon)
    ...(p.ds ? (p.incentivi === "1" ? { OR: [{ dsFattura: p.ds }, { dsFattura: null, ds: { in: codiciDs(p.ds) } }] } : { ds: { in: codiciDs(p.ds) } }) : {}),
    ...(p.q ? { numero: { contains: p.q.trim().toUpperCase() } } : {}),
    // solo le fatture «Incentivo stagionale» (titolare 16/12/2026: dal pagato degli Incentivi Peak si arriva qui già filtrati)
    ...(p.incentivi === "1" ? { righe: { some: { descrizione: "Incentivo stagionale" } } } : {}),
    ...(p.da || p.a ? { periodoA: { ...(p.da ? { gte: new Date(p.da + "T00:00:00Z") } : {}), ...(p.a ? { lte: new Date(p.a + "T00:00:00Z") } : {}) } } : {}),
    ...(stato === "esportata" ? { esportataIl: { not: null } } : stato === "presente" ? { presenteInFatt2026Il: { not: null } } : stato === "entrambi" ? { esportataIl: { not: null }, presenteInFatt2026Il: { not: null } } : stato === "da-incollare" ? DA_INCOLLARE : {}),
  };
  // subito le prime RIGHE_SUBITO fatture; con ?tutte=1 fino a MASSIMO. Filtri e conteggio lavorano sempre su tutto il registro.
  const tutte = p.tutte === "1";
  const limite = tutte ? MASSIMO : RIGHE_SUBITO;
  const [fatture, tot, dsList, doppie] = await Promise.all([
    db.amazonInvoice.findMany({ where, orderBy: { numero: "desc" }, take: limite, select: { id: true, numero: true, ds: true, tipo: true, dataFattura: true, periodoDa: true, periodoA: true, importoDovuto: true, sommaAvere: true, nRighe: true, fonte: true, esportataIl: true, presenteInFatt2026Il: true } }),
    // quante sono e quanto fanno in tutto, con gli stessi filtri: il totale in fondo vale anche per le fatture non mostrate
    db.amazonInvoice.aggregate({ where, _count: { _all: true }, _sum: { importoDovuto: true, sommaAvere: true, nRighe: true } }),
    db.amazonInvoice.findMany({ distinct: ["ds"], select: { ds: true }, orderBy: { ds: "asc" } }),
    // fatture con righe forse doppie (stesso giorno, quantità e imponibile; rotte escluse): stesso criterio di src/domain/fatture/doppioni.ts
    db.$queryRaw<{ numero: string; gruppi: bigint }[]>`select i.numero, count(*) gruppi from (select "invoiceId" from "AmazonInvoiceLine" where abs(avere) >= 0.005 and descrizione !~* 'block of' group by "invoiceId", data::date, quantita, avere having count(*) > 1) x join "AmazonInvoice" i on i.id = x."invoiceId" group by i.numero order by i.numero`.catch(() => []),
  ]);
  const n = tot._count._all;
  const filtri = new URLSearchParams(Object.entries({ q: p.q, ds: p.ds, da: p.da, a: p.a, stato: p.stato, incentivi: p.incentivi }).filter((x): x is [string, string] => !!x[1]));
  const indirizzo = (conTutte: boolean) => { const u = new URLSearchParams(filtri); if (conTutte) u.set("tutte", "1"); const t = u.toString(); return `/fatture-amazon/registro${t ? `?${t}` : ""}`; };
  const puoAnnullare = can(user, "fatture.annulla");
  // incentivi Peak (chi apre la pagina degli incentivi): esito della verifica sulle fatture «Incentivo stagionale» del registro
  const peak = (await puoGiro(user)) ? await import("@/lib/incentivi/peak").then((m) => m.incentiviPeak(oggiRoma())).catch(() => null) : null;
  const esitoIncentivo = new Map((peak?.righe ?? []).flatMap((r) => r.fatture.map((n) => [n, r] as const)));
  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/registro" title="Registro delle fatture"
        subtitle="Tutte le fatture conosciute dal sito: quelle esportate da Importa e quelle trovate in fatt_2026 con l'allineamento." />
      {doppie.length > 0 && (
        <details className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">
          <summary className="cursor-pointer font-semibold">{doppie.length} fatture con righe forse doppie (stesso giorno, quantità e importo): aprile e controlla <Aiuto k="fatture.elimina-riga" /></summary>
          <div className="mt-2 flex flex-wrap gap-2">{doppie.map((d) => <Link key={d.numero} className="rounded-control bg-surface-raised px-2 py-1 font-mono text-xs text-ink underline" href={`/fatture-amazon/registro/${encodeURIComponent(d.numero)}`}>{d.numero} ({Number(d.gruppi)})</Link>)}</div>
        </details>
      )}
      <form className="card flex flex-wrap items-end gap-3 p-4">
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Numero<input name="q" defaultValue={p.q ?? ""} className="input h-10 w-44" placeholder="es. 2543" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">DS
          <select name="ds" defaultValue={p.ds ?? ""} className="input h-10 w-32"><option value="">Tutte</option>{dsList.map((d) => <option key={d.ds}>{d.ds}</option>)}</select>
        </label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Periodo dal<input type="date" name="da" defaultValue={p.da ?? ""} className="input h-10 w-40" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">al<input type="date" name="a" defaultValue={p.a ?? ""} className="input h-10 w-40" /></label>
        <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Stato
          <select name="stato" defaultValue={stato} className="input h-10 w-56">{Object.entries(STATI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </label>
        <label className="flex h-10 items-center gap-2 text-sm"><input type="checkbox" name="incentivi" value="1" defaultChecked={p.incentivi === "1"} /> Solo fatture incentivo</label>
        <button className="btn-primary h-10">Filtra</button> <Aiuto k="fatture.annulla" />
      </form>
      <section className="card overflow-x-auto p-4 md:p-5">
        <h2 className="mb-3 text-[19px] font-semibold">{n.toLocaleString("it-IT")} fatture{n > fatture.length ? ` (prime ${fatture.length})` : ""}<Guida cosa={`L'elenco delle fatture Amazon che rispettano i filtri qui sopra, dalla più recente. Subito le prime ${RIGHE_SUBITO}; con "Mostra tutte" fino a ${MASSIMO} per volta. Il numero nel titolo, i filtri e la riga «Totale» contano sempre tutte le fatture, anche quelle non mostrate.`} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"Importo = importo dovuto scritto in fattura. AVERE = somma delle righe senza IVA. Esportata = scaricata o copiata da Importa. In fatt_2026 = trovata nel tuo file con Controllo con il tuo file → Allinea."} perche={"Per sapere quali fatture il sito conosce e quali devi ancora incollare nel tuo file."} /></h2>
        <table className="table-base text-sm">
          <thead><tr><th>Numero</th><th>DS</th><th>Tipo</th><th>Data fattura</th><th>Periodo</th><th className="text-right">Importo</th><th className="text-right">AVERE</th><th>Righe</th><th>Fonte</th><th>Esportata</th><th>In fatt_2026</th>{puoAnnullare && <th></th>}</tr></thead>
          <tbody>
            {fatture.map((f) => (
              <tr key={f.id}>
                <td className="font-mono text-xs"><Link className="underline" href={`/fatture-amazon/registro/${encodeURIComponent(f.numero)}`}>{f.numero}</Link>{(() => {
                  const r = esitoIncentivo.get(f.numero);
                  if (!r) return null;
                  const deciso = r.stato && r.stato !== "aperta";
                  const testo = deciso ? `Incentivo: ${STATI_RICORSO[r.stato!].toLowerCase()}` : r.esito === "OK" ? "Incentivo verificato" : r.esito === "Pagato in meno: valuta ricorso" ? (r.scaduto ? "Incentivo pagato meno: ricorso scaduto" : "Incentivo da contestare") : r.esito === "Pagato in più: controlla rotte" ? "Amazon conta più rotte: settimanali forse incomplete" : `Incentivo: ${r.esito}`;
                  const classe = deciso || r.esito === "OK" ? "badge-ok" : "badge-warn";
                  return <Link href={`/incentivi-peak?ds=${r.ds}#verifica`} className={`ml-1 font-sans ${classe}`} title={`Settimana dal ${r.inizio.split("-").reverse().join("/")}: calcolato ${Math.round(r.calcolato)} €, pagato ${Math.round(r.pagato ?? 0)} €`}>{testo}</Link>;
                })()}</td><td className="font-mono">{f.ds}</td><td>{f.tipo}</td><td>{gg(f.dataFattura)}</td>
                <td className="whitespace-nowrap">{gg(f.periodoDa)} – {gg(f.periodoA)}</td><td className="text-right font-mono">{eur(f.importoDovuto)}</td><td className="text-right font-mono">{eur(f.sommaAvere)}</td>
                <td>{f.nRighe}</td><td>{f.fonte}</td>
                <td>{f.esportataIl ? <span className="badge-ok">{gg(f.esportataIl)}</span> : ""}</td>
                <td>{f.presenteInFatt2026Il ? <span className="badge-ok">sì</span> : f.esportataIl ? <span className="badge-warn">non ancora</span> : ""}</td>
                {puoAnnullare && <td>{f.esportataIl && <form action={annullaEsportazione.bind(null, f.numero)}><button className="btn-secondary px-2 py-1 text-xs">Annulla esportazione</button></form>}</td>}
              </tr>
            ))}
          </tbody>
          {n > 0 && <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{n > fatture.length ? `tutte le ${quante(n, "fattura", "fatture")}` : quante(n, "fattura", "fatture")}</td><td></td><td></td><td className="text-right font-mono">{eur(tot._sum.importoDovuto ?? 0)}</td><td className="text-right font-mono">{eur(tot._sum.sommaAvere ?? 0)}</td><td>{(tot._sum.nRighe ?? 0).toLocaleString("it-IT")}</td><td></td><td></td><td></td>{puoAnnullare && <td></td>}</tr></tfoot>}
        </table>
        {!tutte && n > fatture.length && <p className="mt-3 text-sm"><Link className="btn-secondary" href={indirizzo(true)} scroll={false}>{n > MASSIMO ? `Mostra le prime ${MASSIMO} di ${n.toLocaleString("it-IT")} fatture` : `Mostra tutte le ${n.toLocaleString("it-IT")} fatture`}</Link> <span className="text-ink-muted">Per trovarne una usa i filtri qui sopra: cercano in tutto il registro.</span></p>}
        {tutte && n > RIGHE_SUBITO && <p className="mt-3 text-sm"><Link className="btn-secondary" href={indirizzo(false)}>Mostra solo le prime {RIGHE_SUBITO}</Link>{n > MASSIMO && <span className="text-ink-muted"> Sono mostrate le prime {MASSIMO}: per le altre restringi con i filtri.</span>}</p>}
      </section>
    </div>
  );
}
