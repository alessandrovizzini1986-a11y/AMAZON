import { Guida } from "@/components/Guida";
import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { eta } from "@/domain/personale/schedaHr";
import { CaricaHr } from "./CaricaHr";

export const dynamic = "force-dynamic";
export const metadata = { title: "Anagrafica HR — FleetDSP" };

type Dati = Record<string, string | number>;
const s = (d: Dati, k: string) => (d[k] === undefined ? "" : String(d[k]));
const data = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v);
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export default async function AnagraficaHrPage({ searchParams }: { searchParams: Promise<{ versione?: string; station?: string; q?: string; cf?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const versioni = (await db.organicoScheda.groupBy({ by: ["versione"], _count: { _all: true }, orderBy: { versione: "desc" } }).catch(() => []));
  const versione = versioni.find((v) => v.versione === sp.versione)?.versione ?? versioni[0]?.versione ?? "";
  const station = DS_FATTURATO.includes(sp.station ?? "") ? sp.station! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const oggi = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const base = `/personale-buste/anagrafica?versione=${versione}`;
  const pill = (attivo: boolean) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${attivo ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

  // scheda di una persona: tutti i campi del file e le sue buste in archivio
  if (sp.cf && versione) {
    const p = await db.organicoScheda.findUnique({ where: { versione_cf: { versione, cf: sp.cf } } }).catch(() => null);
    if (!p) return <p className="text-sm">Scheda non trovata. <Link className="underline" href={base}>Torna all&apos;elenco</Link></p>;
    const d = p.dati as Dati;
    const buste = await db.bustaCedolino.findMany({ where: { cf: p.cf }, orderBy: { meseBusta: "asc" }, select: { id: true, meseBusta: true, netto: true, station: true } }).catch(() => []);
    return (
      <div className="flex flex-col gap-5">
        <PageHeader eyebrow={`Anagrafica HR · file di ${MESI[Number(versione.slice(5, 7))]} ${versione.slice(0, 4)}`} title={`${p.cognome} ${p.nome}`} subtitle={`${s(d, "Mansione: descrizione")} · ${p.station || "—"} · matricola ${p.matricola}`} />
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          <Link href={`${base}&station=${station || "tutte"}`} className="btn-secondary">← Elenco</Link>
          {buste.map((b) => <Link key={b.id} href={`/personale-buste/archivio?id=${b.id}`} className="inline-flex h-9 items-center rounded-full border border-[#d5dbe3] bg-surface-raised px-3 text-xs font-semibold hover:border-brand">busta {MESI[Number(b.meseBusta.slice(5, 7))].slice(0, 3)}</Link>)}
        </div>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Tutti i dati del file<Guida cosa={"Tutti i campi della persona come sono nel file HR, compresi contatti personali e collocamento obbligatorio."} da={"il file HR \"LeogruppoCompleto\" che carichi qui ogni mese"} come={"Nessun calcolo: i valori del file; l'età è calcolata dalla data di nascita."} perche={"È la scheda completa della persona, visibile solo a te."} /></h2>
          <table className="table-base mt-2 text-sm"><tbody>{Object.entries(d).map(([k, v]) => <tr key={k}><td className="text-ink-muted">{k.replace(/\s+/g, " ")}</td><td>{data(String(v))}</td></tr>)}</tbody></table>
        </section>
      </div>
    );
  }

  const righe = versione ? await db.organicoScheda.findMany({
    where: { versione, ...(station ? { station } : {}), ...(q ? { OR: [{ cognome: { contains: q, mode: "insensitive" } }, { nome: { contains: q, mode: "insensitive" } }, { matricola: { contains: q } }, { cf: { contains: q.toUpperCase() } }] } : {}) },
    orderBy: [{ station: "asc" }, { cognome: "asc" }, { nome: "asc" }],
  }).catch(() => []) : [];
  const dati = righe.map((r) => ({ r, d: r.dati as Dati }));
  const conta = (f: (d: Dati) => boolean) => dati.filter((x) => f(x.d)).length;
  const eta_ = dati.map((x) => eta(s(x.d, "Nascita: Data"), oggi)).filter((x): x is number => x !== null);
  const etaMedia = eta_.length ? Math.round((eta_.reduce((a, b) => a + b, 0) / eta_.length) * 10) / 10 : null;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Archivio · Buste paga" title="Anagrafica HR"
        subtitle="La scheda completa di ogni dipendente dal file HR del mese: contratto, livello, part-time, anzianità, contatti, dati di nascita, collocamento obbligatorio. La vedi solo tu." />
      <div className="flex flex-wrap items-end gap-3 text-sm print:hidden">
        <Link href="/personale-buste" className="btn-secondary">← Buste paga</Link>
        {versioni.map((v) => <Link key={v.versione} href={`/personale-buste/anagrafica?versione=${v.versione}&station=${station || "tutte"}`} className={pill(v.versione === versione)}>{MESI[Number(v.versione.slice(5, 7))]} {v.versione.slice(0, 4)} ({v._count._all})</Link>)}
        <form action="/personale-buste/anagrafica" className="flex items-end gap-2">
          <input type="hidden" name="versione" value={versione} /><input type="hidden" name="station" value={station || "tutte"} />
          <label className="flex flex-col gap-1 text-xs font-semibold text-ink-muted">Cerca<input name="q" defaultValue={q} placeholder="nome, matricola o codice fiscale" className="input h-10 w-56" /></label>
          <button className="btn-secondary h-10">Cerca</button>
        </form>
      </div>
      <CaricaHr />
      {!versione ? <p className="text-sm text-ink-muted">Nessun file HR caricato.</p> : (
        <>
          <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Station">
            <Link href={`${base}&station=tutte`} className={pill(!station)}>Tutte</Link>
            {DS_FATTURATO.map((ds) => <Link key={ds} href={`${base}&station=${ds}`} className={pill(station === ds)}>{ds}</Link>)}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {([["Persone", dati.length, "Conta le righe del file per la station scelta."], ["Tempo pieno", conta((d) => s(d, "Tipo Part Time") === "FULL TIME"), "Persone con \"Tipo Part Time\" = FULL TIME."], ["Part-time", conta((d) => s(d, "Tipo Part Time") !== "FULL TIME" && s(d, "Tipo Part Time") !== ""), "Persone con \"Tipo Part Time\" compilato e diverso da FULL TIME."], ["A termine", conta((d) => /DETERMINATO/.test(s(d, "Tipo Contratto")) && !/INDETERMINATO/.test(s(d, "Tipo Contratto"))), "Persone con \"Tipo Contratto\" a tempo determinato."], ["Età media", etaMedia ?? "—", "Media delle età calcolate dalla data di nascita, a una cifra decimale."]] as [string, number | string, string][]).map(([l, v, come]) => (
              <div key={l} className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l}<Guida cosa={`${l} nel file HR della versione scelta.`} da={"il file HR \"LeogruppoCompleto\" che carichi qui ogni mese"} come={come} perche={"Per avere il quadro dell'organico prima dell'elenco."} /></div><div className="mt-1 text-xl font-bold tabular-nums md:text-2xl">{typeof v === "number" ? v.toLocaleString("it-IT") : v}</div></div>
            ))}
          </div>
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">{station || "Tutte le station"} — {dati.length} persone<Guida cosa={`Le persone del file HR di ${MESI[Number(versione.slice(5, 7))]} ${versione.slice(0, 4)} (la versione scelta in alto), per station.`} da={"il file HR \"LeogruppoCompleto\" che carichi qui ogni mese"} come={"Nessun calcolo: una riga per persona del file."} perche={"Per trovare una persona e aprire la sua scheda completa. La vedi solo tu."} /></h2>
            <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Nome</th><th>Station</th><th>Mansione</th><th>Livello</th><th>Contratto</th><th className="text-right">Part-time %</th><th>Assunto il</th><th className="text-right">Età</th><th>Email</th><th>Cellulare</th></tr></thead>
              <tbody>
                {dati.map(({ r, d }) => (
                  <tr key={r.cf}>
                    <td><Link className="font-semibold text-brand underline" href={`${base}&station=${station || "tutte"}&cf=${r.cf}`}>{r.cognome} {r.nome}</Link>{s(d, "Data Cessazione") && <span className="ml-1 text-xs text-ink-muted">cessato {data(s(d, "Data Cessazione"))}</span>}</td>
                    <td>{r.station}</td><td>{s(d, "Mansione: descrizione")}</td><td>{s(d, "Livello")}</td><td>{s(d, "Tipo Contratto").toLowerCase()}</td>
                    <td className="text-right font-mono">{s(d, "Tipo Part Time") === "FULL TIME" ? "" : s(d, "% Part Time")}</td><td>{data(s(d, "Data Assunzione"))}</td><td className="text-right font-mono">{eta(s(d, "Nascita: Data"), oggi) ?? ""}</td>
                    <td className="break-all">{s(d, "Email Personale")}</td><td className="font-mono">{s(d, "Nr. Cellulare")}</td>
                  </tr>
                ))}
                {!dati.length && <tr><td colSpan={10} className="text-ink-muted">Nessuna persona.</td></tr>}
              </tbody>
            </table></div>
          </section>
        </>
      )}
    </div>
  );
}
