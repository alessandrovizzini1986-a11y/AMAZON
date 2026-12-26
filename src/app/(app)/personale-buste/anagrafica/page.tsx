import { Guida } from "@/components/Guida";
import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { eta, inForzaScheda } from "@/domain/personale/schedaHr";
import { CaricaHr } from "./CaricaHr";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scheda dei dipendenti — FleetDSP" };

type Dati = Record<string, string | number>;
const s = (d: Dati, k: string) => (d[k] === undefined ? "" : String(d[k]));
const data = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v.split("-").reverse().join("/") : v);
/** Filtri su una riga che sul telefono scorre di lato. */
const RIGA = "flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden [&>a]:shrink-0";
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

export default async function AnagraficaHrPage({ searchParams }: { searchParams: Promise<{ versione?: string; station?: string; q?: string; cf?: string; filtro?: string; ordine?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const versioni = (await db.organicoScheda.groupBy({ by: ["versione"], _count: { _all: true }, orderBy: { versione: "desc" } }).catch(() => []));
  const versione = versioni.find((v) => v.versione === sp.versione)?.versione ?? versioni[0]?.versione ?? "";
  const station = DS_FATTURATO.includes(sp.station ?? "") ? sp.station! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const adesso = new Date(), oggi = adesso.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const base = `/personale-buste/anagrafica?versione=${versione}`;
  const pill = (attivo: boolean) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

  // scheda di una persona: tutti i campi del file e le sue buste in archivio
  if (sp.cf && versione) {
    const p = await db.organicoScheda.findUnique({ where: { versione_cf: { versione, cf: sp.cf } } }).catch(() => null);
    if (!p) return <p className="text-sm">Non trovo questa scheda. <Link className="text-brand underline" href={base}>Tutti i dipendenti</Link></p>;
    const d = p.dati as Dati;
    const buste = await db.bustaCedolino.findMany({ where: { cf: p.cf }, orderBy: { meseBusta: "asc" }, select: { id: true, meseBusta: true, netto: true, station: true } }).catch(() => []);
    return (
      <div className="flex flex-col gap-5">
        <PageHeader backHref={`${base}&station=${station || "tutte"}`} backLabel="Scheda dei dipendenti" eyebrow={`file HR di ${MESI[Number(versione.slice(5, 7))]} ${versione.slice(0, 4)}`} title={`${p.cognome} ${p.nome}`} subtitle={`${s(d, "Mansione: descrizione")} · ${p.station || "—"} · matricola ${p.matricola}`} />
        <div className="flex flex-wrap gap-2 text-sm print:hidden">
          {buste.map((b) => <Link key={b.id} href={`/personale-buste/archivio?id=${b.id}`} className="inline-flex h-9 items-center rounded-full border border-[#d5dbe3] bg-surface-raised px-3 text-xs font-semibold hover:border-brand">busta {MESI[Number(b.meseBusta.slice(5, 7))].slice(0, 3)}</Link>)}
        </div>
        <section className="card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Tutti i dati del file<Guida cosa={"Tutti i campi della persona come sono nel file HR, compresi contatti personali e collocamento obbligatorio."} da={"il file HR \"LeogruppoCompleto\" che carichi qui ogni mese"} come={"Nessun calcolo: i valori del file; l'età è calcolata dalla data di nascita."} perche={"È la scheda completa della persona."} /></h2>
          <table className="table-base mt-2 text-sm"><tbody>{Object.entries(d).map(([k, v]) => <tr key={k}><td className="text-ink-muted">{k.replace(/\s+/g, " ")}</td><td>{data(String(v))}</td></tr>)}</tbody></table>
        </section>
      </div>
    );
  }

  const righe = versione ? await db.organicoScheda.findMany({
    where: { versione, ...(station ? { station } : {}), ...(q ? { OR: [{ cognome: { contains: q, mode: "insensitive" } }, { nome: { contains: q, mode: "insensitive" } }, { matricola: { contains: q } }, { cf: { contains: q.toUpperCase() } }] } : {}) },
    orderBy: [{ station: "asc" }, { cognome: "asc" }, { nome: "asc" }],
  }).catch(() => []) : [];
  const tutti = righe.map((r) => ({ r, d: r.dati as Dati }));
  // filtri delle tessere: ogni numero apre l'elenco delle persone che conta
  const FILTRI: Record<string, { nome: string; f: (d: Dati) => boolean }> = {
    // «in forza» come in Buste paga → Organico e somministrati (inForzaAl): da lì ci si arriva toccando il numero
    forza: { nome: "In forza", f: (d) => inForzaScheda(s(d, "Data Cessazione"), adesso) },
    pieno: { nome: "Tempo pieno", f: (d) => s(d, "Tipo Part Time") === "FULL TIME" },
    pt: { nome: "Part-time", f: (d) => s(d, "Tipo Part Time") !== "FULL TIME" && s(d, "Tipo Part Time") !== "" },
    autisti: { nome: "Autisti in forza", f: (d) => inForzaScheda(s(d, "Data Cessazione"), adesso) && /AUTIST/i.test(s(d, "Mansione: descrizione")) },
    cessati: { nome: "Usciti", f: (d) => s(d, "Data Cessazione") !== "" },
    termine: { nome: "A termine", f: (d) => /DETERMINATO/.test(s(d, "Tipo Contratto")) && !/INDETERMINATO/.test(s(d, "Tipo Contratto")) },
  };
  const filtro = FILTRI[sp.filtro ?? ""] ? sp.filtro! : "";
  const perEta = sp.ordine === "eta";
  // i numeri di chi è in forza vengono dall'organico, un'altra tabella: se il mese è diverso i due conti possono non coincidere
  const organico = filtro === "forza" || filtro === "autisti" ? await db.organicoPersona.findFirst({ orderBy: { versione: "desc" }, select: { versione: true } }).catch(() => null) : null;
  const nomeMese = (v: string) => `${MESI[Number(v.slice(5, 7))]} ${v.slice(0, 4)}`;
  const scade = (d: Dati) => s(d, "Data Scadenza T/D");
  const giorniA = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? Math.round((Date.parse(`${v}T00:00:00Z`) - Date.parse(`${oggi}T00:00:00Z`)) / 864e5) : null);
  let dati = filtro ? tutti.filter((x) => FILTRI[filtro].f(x.d)) : tutti;
  if (filtro === "termine") dati = [...dati].sort((a, b) => (scade(a.d) || "9999").localeCompare(scade(b.d) || "9999"));
  if (perEta) dati = [...dati].sort((a, b) => (eta(s(b.d, "Nascita: Data"), oggi) ?? -1) - (eta(s(a.d, "Nascita: Data"), oggi) ?? -1));
  const conta = (f: (d: Dati) => boolean) => tutti.filter((x) => f(x.d)).length;
  const eta_ = tutti.map((x) => eta(s(x.d, "Nascita: Data"), oggi)).filter((x): x is number => x !== null);
  const etaMedia = eta_.length ? Math.round((eta_.reduce((a, b) => a + b, 0) / eta_.length) * 10) / 10 : null;
  const link = (o: Record<string, string>) => `${base}&station=${station || "tutte"}${q ? `&q=${encodeURIComponent(q)}` : ""}${Object.entries(o).map(([k, v]) => (v ? `&${k}=${v}` : "")).join("")}`;
  const anteprima = (f: (d: Dati) => boolean, dato: (d: Dati) => string) => { const l = tutti.filter((x) => f(x.d)); return { righe: l.slice(0, 12).map((x) => [`${x.r.cognome} ${x.r.nome}${station ? "" : ` (${x.r.station})`}`, dato(x.d)] as [string, string]), n: l.length }; };
  const termine = (() => { const l = tutti.filter((x) => FILTRI.termine.f(x.d)).sort((a, b) => (scade(a.d) || "9999").localeCompare(scade(b.d) || "9999")); return { righe: l.slice(0, 12).map((x) => [`${x.r.cognome} ${x.r.nome}${station ? "" : ` (${x.r.station})`}`, scade(x.d) ? `scade ${data(scade(x.d))}` : "scadenza non indicata"] as [string, string]), n: l.length }; })();
  const fonte = "il file HR \"LeogruppoCompleto\" che carichi qui ogni mese";

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/personale-buste/anagrafica" title="Scheda dei dipendenti"
        subtitle="Contratto, scadenza e contatti di ogni dipendente."
        action={versione ? <a href="#carica" className="btn-secondary print:hidden">Carica il file nuovo</a> : undefined} />
      {versione && <div className="flex flex-col gap-2 text-sm print:hidden">
        <form action="/personale-buste/anagrafica" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="versione" value={versione} /><input type="hidden" name="station" value={station || "tutte"} />
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-muted sm:max-w-sm">Cerca una persona<input name="q" defaultValue={q} placeholder="nome, matricola o codice fiscale" className="input h-11 w-full" /></label>
          <button className="btn-secondary h-11">Cerca</button>
        </form>
        {versioni.length > 1 && <div className={RIGA} role="group" aria-label="Mese del file">{versioni.map((v) => <Link key={v.versione} href={`/personale-buste/anagrafica?versione=${v.versione}&station=${station || "tutte"}`} className={pill(v.versione === versione)}>{MESI[Number(v.versione.slice(5, 7))]} {v.versione.slice(0, 4)} ({v._count._all})</Link>)}</div>}
      </div>}
      {!versione ? <><p className="text-sm text-ink-muted">Non trovo nessun file HR. Se l&apos;hai già caricato ricarica la pagina, se no mettilo qui.</p><CaricaHr vuota /></> : (
        <>
          <div className={`${RIGA} print:hidden`} role="group" aria-label="Station">
            <Link href={`${base}&station=tutte`} className={pill(!station)}>Tutte</Link>
            {DS_FATTURATO.map((ds) => <Link key={ds} href={`${base}&station=${ds}`} className={pill(station === ds)}>{ds}</Link>)}
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <NumeroDettaglio etichetta="Persone" valore={tutti.length} href={link({})} attivo={!filtro && !perEta} sotto="nel file, anche chi è uscito" guida={{ cosa: "Persone nel file HR del mese e della station scelti.", da: fonte, come: "Una riga del file per persona. Tocca il numero per l'elenco completo.", perche: "Per sapere quante sono prima di guardare l'elenco." }} />
            <NumeroDettaglio etichetta="In forza" valore={conta(FILTRI.forza.f)} href={link({ filtro: "forza" })} attivo={filtro === "forza"} sotto={`oggi, sul file di ${nomeMese(versione)}`} guida={{ cosa: "Persone del file che oggi sono ancora in azienda.", da: fonte, come: "Chi non ha una data di cessazione, o ce l'ha dopo oggi: la stessa regola di Buste paga → Organico e somministrati. Tocca il numero per l'elenco.", perche: "Il file ha anche chi è appena uscito: qui si contano solo quelli che ci sono." }} />
            {(() => { const a = anteprima(FILTRI.pieno.f, (d) => s(d, "Mansione: descrizione")); return <NumeroDettaglio etichetta="Tempo pieno" valore={a.n} href={link({ filtro: "pieno" })} attivo={filtro === "pieno"} anteprima={a.righe} totaleRighe={a.n} guida={{ cosa: "Persone a tempo pieno.", da: fonte, come: "«Tipo Part Time» = FULL TIME. Tocca il numero per l'elenco.", perche: "Per sapere quante persone lavorano a orario pieno." }} />; })()}
            {(() => { const a = anteprima(FILTRI.pt.f, (d) => `${s(d, "% Part Time")} %`); return <NumeroDettaglio etichetta="Part-time" valore={a.n} href={link({ filtro: "pt" })} attivo={filtro === "pt"} anteprima={a.righe} totaleRighe={a.n} guida={{ cosa: "Persone part-time, con la percentuale.", da: fonte, come: "«Tipo Part Time» compilato e diverso da FULL TIME. Tocca il numero per l'elenco.", perche: "Per sapere quante persone lavorano a orario ridotto." }} />; })()}
            <NumeroDettaglio etichetta="A termine" valore={termine.n} href={link({ filtro: "termine" })} attivo={filtro === "termine"} anteprima={termine.righe} totaleRighe={termine.n} tono={termine.righe.some(([, d]) => { const g = giorniA(d.replace("scade ", "").split("/").reverse().join("-")); return g !== null && g <= 60; }) ? "warn" : undefined} guida={{ cosa: "Persone con contratto a tempo determinato e la data in cui scade.", da: fonte, come: "«Tipo Contratto» a tempo determinato; scadenza = «Data Scadenza T/D». In giallo se una scade entro 60 giorni. Tocca il numero per l'elenco ordinato per scadenza.", perche: "Per decidere in tempo se rinnovare." }} />
            <NumeroDettaglio etichetta="Età media" valore={etaMedia ?? "—"} href={link({ ordine: "eta" })} attivo={perEta} guida={{ cosa: "Età media delle persone.", da: fonte, come: "Media delle età calcolate dalla data di nascita, a una cifra decimale. Tocca il numero per l'elenco dal più anziano.", perche: "Per sapere che età hanno le persone." }} />
          </div>
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">{station || "Tutte le station"}{filtro ? ` · ${FILTRI[filtro].nome}` : ""}{perEta ? " · dal più anziano" : ""}: {dati.length === 1 ? "una persona" : `${dati.length} persone`}{(filtro || perEta) && <Link href={link({})} className="ml-3 text-sm font-normal text-brand underline">Togli il filtro</Link>}<Guida cosa={`Le persone del file HR di ${MESI[Number(versione.slice(5, 7))]} ${versione.slice(0, 4)} (il mese scelto in alto), per station.`} da={"il file HR \"LeogruppoCompleto\" che carichi qui ogni mese"} come={"Nessun calcolo: una riga per persona del file."} perche={"Per trovare una persona e aprire la sua scheda."} /></h2>
            {organico && organico.versione !== versione && <p className="mt-1 text-sm text-warn">L&apos;elenco è del file di {nomeMese(versione)}; quello di Buste paga è di {nomeMese(organico.versione)}: i due numeri possono essere diversi.</p>}
            <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Nome</th><th>Station</th><th>Mansione</th><th>Livello</th><th>Contratto</th><th>Scade il</th><th className="text-right">Part-time %</th><th>Assunto il</th><th className="text-right">Età</th><th>Email</th><th>Cellulare</th></tr></thead>
              <tbody>
                {dati.map(({ r, d }) => (
                  <tr key={r.cf}>
                    <td><Link className="font-semibold text-brand underline" href={`${base}&station=${station || "tutte"}&cf=${r.cf}`}>{r.cognome} {r.nome}</Link>{s(d, "Data Cessazione") && <span className="ml-1 text-xs text-ink-muted">uscito il {data(s(d, "Data Cessazione"))}</span>}</td>
                    <td>{r.station}</td><td>{s(d, "Mansione: descrizione")}</td><td>{s(d, "Livello")}</td><td>{s(d, "Tipo Contratto").toLowerCase()}</td><td className="whitespace-nowrap">{scade(d) ? <>{data(scade(d))}{(() => { const g = giorniA(scade(d)); return g === null ? null : <span className={`ml-1 text-xs ${g <= 60 ? "font-semibold text-warn" : "text-ink-muted"}`}>{g < 0 ? "scaduto" : `tra ${g} gg`}</span>; })()}</> : ""}</td>
                    <td className="text-right font-mono">{s(d, "Tipo Part Time") === "FULL TIME" ? "" : s(d, "% Part Time")}</td><td>{data(s(d, "Data Assunzione"))}</td><td className="text-right font-mono">{eta(s(d, "Nascita: Data"), oggi) ?? ""}</td>
                    <td className="break-all">{s(d, "Email Personale")}</td><td className="font-mono">{s(d, "Nr. Cellulare")}</td>
                  </tr>
                ))}
                {!dati.length && <tr><td colSpan={11} className="text-ink-muted">{filtro || station || q ? <>Niente con questi filtri. <Link className="text-brand underline" href={`${base}&station=tutte`}>Togli i filtri</Link></> : "Non riesco a leggere le schede adesso. Ricarica la pagina."}</td></tr>}
              </tbody>
            </table></div>
          </section>
          <CaricaHr />
        </>
      )}
    </div>
  );
}
