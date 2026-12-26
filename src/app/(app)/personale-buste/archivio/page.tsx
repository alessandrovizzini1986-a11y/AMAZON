import { Guida } from "@/components/Guida";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import Link from "next/link";
import { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { SelettoreMese } from "@/components/SelettoreMese";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { nomeRateo, perSezione, type CalendarioCedolino, type TotaleVoce, type VoceCedolino, SEZIONI, posto } from "@/domain/personale/cedolino";
import { ExportArchivio } from "./ExportArchivio";
import { doveArchivio, STATION_BUSTE } from "./filtro";
import { diCosaSono, fraseSenzaBuste, totaliDelleVoci } from "./sintesi";
import { PERSONE_PER_MESE, recapBuste, type RecapGruppo } from "@/domain/personale/recapBuste";
import { righeRecapBuste } from "@/lib/personale/archivioBuste";
import { quante, sommaDi, totaliPerAppalto } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Cedolini — FleetDSP" };

const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string | null) => (m ? `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}` : "—");
const num = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" }));
const data = (s: string | null) => (s ? s.split("-").reverse().join("/") : "—");
const GIORNI = ["D", "L", "M", "M", "G", "V", "S"];
/** Cedolini mostrati subito nell'elenco: gli altri con "Mostra tutte" (?tutte=1) o con la ricerca, che guarda tutti i mesi. */
const RIGHE_SUBITO = 60;

const CHI: Record<string, string> = { SIC: "dipendenti", STD: "somministrati" };

type Riga = { id: string; meseBusta: string; gruppo: string; station: string; codice: string; nome: string; qualifica: string; livello: string; totCompetenze: number | null; totTrattenute: number | null; netto: number | null; oreLav: number | null; ggLav: number | null; daControllare: boolean; dataCessazione: string | null };

export default async function ArchivioBustePage({ searchParams }: { searchParams: Promise<{ mese?: string; gruppo?: string; station?: string; q?: string; id?: string; codice?: string; vista?: string; tutte?: string; controllare?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  // ?codice=…&mese=… apre il cedolino di quella persona in quel mese (lo usano i Controlli sulle buste); se non c'è, o senza mese,
  // elenca tutti i cedolini di quel codice esatto (la ricerca libera troverebbe anche i codici che lo contengono: 45 → 145, 450…)
  const gruppoCodice = sp.gruppo === "STD" || sp.gruppo === "SIC" ? sp.gruppo : undefined;
  let codiceEsatto: string | undefined;
  if (!sp.id && sp.codice && /^\d{4}-\d{2}$/.test(sp.mese ?? "")) {
    const trovato = await db.bustaCedolino.findFirst({ where: { codice: sp.codice, meseBusta: sp.mese, ...(gruppoCodice ? { gruppo: gruppoCodice } : {}) }, orderBy: { gruppo: "asc" }, select: { id: true } }).catch(() => null);
    if (trovato) sp.id = trovato.id; else codiceEsatto = sp.codice;
  } else if (!sp.id && !sp.q && sp.codice) codiceEsatto = sp.codice;
  if (codiceEsatto) sp.q = codiceEsatto;
  const ultimo = await db.bustaCedolino.findFirst({ orderBy: { meseBusta: "desc" }, select: { meseBusta: true } }).catch(() => null);
  const mese = /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese! : ultimo?.meseBusta ?? new Date().toISOString().slice(0, 7);
  const gruppo = sp.gruppo === "STD" ? "STD" : "SIC";
  const station = STATION_BUSTE.includes(sp.station ?? "") ? sp.station! : "";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const base = `/personale-buste/archivio?mese=${mese}&gruppo=${gruppo}${station ? `&station=${station}` : ""}`;
  const sel = { id: true, meseBusta: true, gruppo: true, station: true, codice: true, nome: true, qualifica: true, livello: true, totCompetenze: true, totTrattenute: true, netto: true, oreLav: true, ggLav: true, daControllare: true, dataCessazione: true } as const;

  // scheda di un cedolino
  if (sp.id) {
    const c = await db.bustaCedolino.findUnique({ where: { id: sp.id } }).catch(() => null);
    if (!c) return <p className="text-sm">Non trovo questo cedolino. <Link className="text-brand underline" href={base}>Tutti i cedolini</Link></p>;
    const voci = c.voci as unknown as VoceCedolino[], tot = (c.totali ?? {}) as Record<string, number>, ratei = (c.ratei ?? {}) as Record<string, Record<string, number>>;
    const cal = c.calendario as unknown as CalendarioCedolino | null, el = c.elementi as unknown as { voci: Record<string, number>; totale: number | null };
    const altri = await db.bustaCedolino.findMany({ where: c.cf ? { cf: c.cf } : { codice: c.codice, gruppo: c.gruppo }, orderBy: { meseBusta: "asc" }, select: { id: true, meseBusta: true, station: true, netto: true } });
    const TOT: [string, string][] = [["totCompetenze", "Totale competenze"], ["totTrattenute", "Totale trattenute"], ["netto", "Netto in busta"], ["imponibileFiscale", "Imponibile fiscale del mese"], ["impostaLorda", "Imposta lorda"], ["totDetrazioni", "Totale detrazioni"], ["impostaNetta", "Imposta netta (IRPEF)"], ["impostaTfr", "Imposta sul TFR"], ["trattPrevFisc", "Trattenute previdenziali e fiscali"], ["trattenute", "Altre trattenute"], ["trattSulNetto", "Trattenute sul netto"], ["progrImponibileFiscale", "Imponibile fiscale progressivo"], ["impostaDovuta", "Imposta dovuta da inizio anno"], ["impostaPagata", "Imposta pagata da inizio anno"], ["conguaglioCredito", "Conguaglio a credito"], ["conguaglioDebito", "Conguaglio a debito"], ["arrotPrec", "Arrotondamento precedente"], ["arrotAtt", "Arrotondamento attuale"]];
    const meseCal = cal?.mese ?? null;
    const giornoSett = (g: number) => (meseCal ? GIORNI[new Date(`${meseCal}-${String(g).padStart(2, "0")}T12:00:00Z`).getUTCDay()] : "");
    return (
      <div className="flex flex-col gap-5">
        <PageHeader backHref={`/personale-buste/archivio?mese=${c.meseBusta}&gruppo=${c.gruppo}&station=${c.station}`} backLabel="Cedolini" eyebrow={`${c.gruppo === "SIC" ? "Dipendente" : "Somministrato"} · ${c.station} · busta di ${nomeMese(c.meseBusta)}`} title={c.nome} subtitle={`${c.cf ? `Codice fiscale ${c.cf} · ` : ""}Codice ${c.codice}${c.matricola ? ` · matricola ${c.matricola}` : ""} · ${c.qualifica || "—"}${c.livello ? ` · livello ${c.livello}` : ""} · assunto il ${data(c.dataAssunzione)}${c.dataCessazione ? ` · uscito il ${data(c.dataCessazione)}` : ""}`} />
        <div className="flex flex-wrap items-center gap-2 text-sm print:hidden">
          {altri.map((a) => <Link key={a.id} href={`/personale-buste/archivio?id=${a.id}`} aria-current={a.id === c.id ? "true" : undefined} className={`inline-flex h-9 items-center rounded-full border px-3 text-xs font-semibold ${a.id === c.id ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised hover:border-brand"}`}>{MESI[Number(a.meseBusta.slice(5, 7))].slice(0, 3)}</Link>)}
        </div>
        {c.daControllare && <p role="note" className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Da guardare sul PDF: la somma delle righe non torna con i totali (competenze {num(c.scartoComp)} €, trattenute {num(c.scartoTratt)} €). Può mancare una riga.</p>}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {[["Competenze", c.totCompetenze], ["Trattenute", c.totTrattenute], ["Netto", c.netto], ["Ore lavorate", c.oreLav], ["Giorni lavorati", c.ggLav]].map(([l, v]) => (
            <div key={l as string} className="card p-4"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l}<Guida cosa={`${l} di questo cedolino.`} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Nessun calcolo: sono i valori scritti in busta."} perche={"Per leggere la busta in fretta, prima delle righe."} /></div><div className="mt-1 text-xl font-bold tabular-nums md:text-2xl">{v === null || v === undefined ? "—" : `${num(v as number)}${["Competenze", "Trattenute", "Netto"].includes(l as string) ? " €" : ""}`}</div></div>
          ))}
        </div>

        {perSezione(voci).map((s) => (
          <section key={s.sezione} className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">{s.titolo}<Guida cosa={"Le righe di questa parte del cedolino, come sono scritte nel PDF: voce, quantità, importo unitario, competenza o trattenuta."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Nessun calcolo: sono le righe lette dal cedolino."} perche={"Per rileggere una busta senza cercare il PDF."} /></h2>
            <div className="mt-2 overflow-x-auto">
              <table className="table-base text-sm">
                <thead><tr><th>Voce</th><th>Descrizione</th><th className="text-right">Ore / giorni</th><th className="text-right">{s.sezione === "VOCI" ? "Importo unitario" : "Imponibile"}</th><th className="text-right">{s.sezione === "VOCI" ? "Figurativo" : "Aliquota"}</th><th className="text-right">Competenze €</th><th className="text-right">Trattenute €</th></tr></thead>
                <tbody>
                  {s.voci.map((v, i) => (
                    <tr key={i} className={v.esclusa ? "text-ink-muted" : ""}>
                      <td className="font-mono">{v.codice}</td>
                      <td>{v.descrizione}{v.nota && <span className="block text-xs text-ink-muted">{v.nota}</span>}{v.esclusa && <span className="block text-xs text-ink-muted">{v.esclusa === "azienda" ? "a carico dell'azienda, non trattenuto" : v.esclusa === "totale" ? "riga di riepilogo" : "compensata, fuori dai totali"}</span>}</td>
                      <td className="text-right font-mono">{num(v.quantita, 3)}{v.unita ? ` ${v.unita}` : ""}</td><td className="text-right font-mono">{num(v.unitario, s.sezione === "VOCI" ? 5 : 2)}</td><td className="text-right font-mono">{num(v.figurato, s.sezione === "VOCI" ? 2 : 3)}</td>
                      <td className="text-right font-mono">{num(v.competenza)}</td><td className="text-right font-mono">{num(v.trattenuta)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold"><td /><td>Totale della sezione</td><td /><td /><td /><td className="text-right font-mono">{num(s.competenze)}</td><td className="text-right font-mono">{num(s.trattenute)}</td></tr>
                </tbody>
              </table>
            </div>
          </section>
        ))}

        <div className="grid gap-5 md:grid-cols-2">
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Totali del cedolino, in euro<Guida cosa={"I totali scritti in fondo alla busta: competenze, trattenute, netto, imponibili."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Sono i numeri del cedolino. Il sito li confronta con la somma delle righe: se non tornano la busta è segnata \"da guardare\"."} perche={"Per sapere se la lettura della busta è affidabile."} /></h2>
            <table className="table-base mt-2 text-sm"><tbody>{TOT.filter(([k]) => tot[k] !== undefined && tot[k] !== null).map(([k, l]) => <tr key={k}><td>{l}</td><td className="text-right font-mono">{num(tot[k])}</td></tr>)}</tbody></table>
          </section>
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Elementi della retribuzione e ratei<Guida cosa={"La paga base con i suoi elementi e i saldi di ferie, ROL e permessi alla data della busta."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Nessun calcolo: valori scritti in busta."} perche={"Per vedere saldi negativi o ferie accumulate."} /></h2>
            <table className="table-base mt-2 text-sm"><tbody>
              {Object.entries(el?.voci ?? {}).map(([k, v]) => <tr key={k}><td>{k}</td><td className="text-right font-mono">{num(v)}</td></tr>)}
              {el?.totale !== null && el?.totale !== undefined && <tr className="font-semibold"><td>Totale mensile</td><td className="text-right font-mono">{num(el.totale)}</td></tr>}
            </tbody></table>
            <div className="mt-3 overflow-x-auto"><table className="table-base text-sm">
              <thead><tr><th>Rateo</th><th className="text-right">Residuo anno prima</th><th className="text-right">Maturato</th><th className="text-right">Goduto</th><th className="text-right">Saldo</th></tr></thead>
              <tbody>{Object.entries(ratei).filter(([, v]) => Object.keys(v).length).map(([k, v]) => <tr key={k}><td>{nomeRateo(k)}</td><td className="text-right font-mono">{num(v["Res.ap"], 3)}</td><td className="text-right font-mono">{num(v.Matur, 3)}</td><td className="text-right font-mono">{num(v.Goduto, 3)}</td><td className="text-right font-mono">{num(v.Saldo, 3)}</td></tr>)}</tbody>
            </table></div>
          </section>
        </div>

        {cal && cal.giorni.length > 0 && (
          <section className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Calendario di {nomeMese(meseCal)}<Guida cosa={"Giorno per giorno le ore lavorate e le assenze del mese di lavoro (per i dipendenti è il mese prima della busta)."} da={"il calendario presenze allegato al LUL"} come={"Nessun calcolo: ore e giustificativi come nel LUL."} perche={"Serve a contare giorni lavorati, rotte ed eventi di malattia."} /></h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {cal.giorni.map((g) => (
                <div key={g.g} className={`w-[74px] rounded-md border p-1.5 text-xs ${g.giust.length ? "border-warn/40 bg-warn-soft" : g.ore ? "border-line bg-surface-raised" : "border-line bg-surface text-ink-muted"}`}>
                  <div className="font-semibold">{String(g.g).padStart(2, "0")} {giornoSett(g.g)}</div>
                  <div className="font-mono">{g.ore ? num(g.ore, 2) : "·"}{g.str ? ` +${num(g.str, 2)}` : ""}</div>
                  {g.giust.map(([k, h], i) => <div key={i} className="font-mono">{k} {num(h, 2)}</div>)}
                </div>
              ))}
            </div>
            {cal.riepilogo.length > 0 && <p className="mt-3 text-sm">{cal.riepilogo.map((r) => `${r.codice} ${r.descrizione}: ${num(r.quantita, 2)}`).join(" · ")}</p>}
          </section>
        )}
      </div>
    );
  }

  // recap: persone per mese e station, da tutte le buste in archivio
  if (sp.vista === "recap" && !q) {
    const rr = await righeRecapBuste();
    const gruppi = [recapBuste(rr, "SIC", STATION_BUSTE), recapBuste(rr, "STD", DS_FATTURATO)];
    const mm = (m: string) => MESI[Number(m.slice(5, 7))].slice(0, 3);
    const Tab = ({ g, cosa }: { g: RecapGruppo; cosa: "teste" | "competenze" | "mov" }) => (
      <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
        <thead><tr><th>Station</th>{g.mesi.map((m) => <th key={m} className="text-right">{mm(m)}</th>)}{cosa === "teste" && <th className="text-right">Media</th>}{cosa === "competenze" && <th className="text-right">Totale</th>}</tr></thead>
        <tbody>
          {g.stations.map((s) => (
            <tr key={s}><td>{s}</td>{g.mesi.map((m) => { const c = g.celle[s][m]; return <td key={m} className="text-right font-mono">{cosa === "teste" ? (c.teste ? <Link className="text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ mese: m, gruppo: g.gruppo, station: s, vista: "persone" })}`}>{c.teste}</Link> : "—") : cosa === "competenze" ? num(c.competenze || null, 0) : `+${c.entrati} −${c.usciti}`}</td>; })}
              {cosa === "teste" && <td className="text-right font-mono">{num(g.media[s], 1)}</td>}{cosa === "competenze" && <td className="text-right font-mono">{num(g.mesi.reduce((a, m) => a + g.celle[s][m].competenze, 0), 0)}</td>}</tr>
          ))}
          <tr className="font-semibold"><td>Totale</td>{g.mesi.map((m) => { const c = g.totali[m]; return <td key={m} className="text-right font-mono">{cosa === "teste" ? c.teste : cosa === "competenze" ? num(c.competenze, 0) : `+${c.entrati} −${c.usciti}`}</td>; })}
            {cosa === "teste" && <td className="text-right font-mono">{num(g.mediaTotale, 1)}</td>}{cosa === "competenze" && <td className="text-right font-mono">{num(g.mesi.reduce((a, m) => a + g.totali[m].competenze, 0), 0)}</td>}</tr>
        </tbody>
      </table></div>
    );
    return (
      <div className="flex flex-col gap-5">
        <PageHeader pagina="/personale-buste/archivio" title={PERSONE_PER_MESE} backHref={`${base}&vista=persone`} backLabel="Cedolini" subtitle="Quante persone hanno avuto una busta ogni mese, chi è entrato e chi è uscito." />
        {gruppi.map((g) => g.mesi.length > 0 && (
          <section key={g.gruppo} className="card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">{g.gruppo === "SIC" ? "Dipendenti" : "Somministrati"}, da {nomeMese(g.mesi[0])} a {nomeMese(g.mesi.at(-1)!)}<Guida cosa={"Per ogni mese e station quante persone hanno una busta, chi è entrato e uscito, e il totale delle competenze."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Persone = cedolini non vuoti del mese. Entrati e usciti = data di assunzione o di cessazione dentro il mese della busta. Competenze = somma dei totali. Il numero di persone apre l'elenco dei cedolini di quel mese e station. La busta di un mese paga le voci variabili del mese prima, ma la persona è in forza nel mese della busta."} perche={"Per seguire l'organico vero mese per mese; lo usa anche il Cruscotto."} /></h2>
            {g.gruppo === "STD" && <p className="mt-1 text-xs text-ink-muted">Chi ha due contratti nel mese ha due cedolini e conta due volte.</p>}
            <h3 className="mt-3 font-semibold">Persone in busta</h3><Tab g={g} cosa="teste" />
            <h3 className="mt-4 font-semibold">Entrati e usciti nel mese</h3><Tab g={g} cosa="mov" />
            <h3 className="mt-4 font-semibold">Totale competenze, in euro</h3><Tab g={g} cosa="competenze" />
          </section>
        ))}
        {gruppi.every((g) => !g.mesi.length) && <p className="text-sm text-ink-muted">Non trovo nessuna busta. Ricarica la pagina: se resta così, nel sito non ce ne sono ancora.</p>}
      </div>
    );
  }

  // elenco
  const filtro = { mese, gruppo, station, q, ...(codiceEsatto ? { codice: codiceEsatto, gruppoCodice } : {}) }, dove = doveArchivio(filtro); // lo stesso filtro lo usa l'Excel, che legge i cedolini al clic
  const [righe, mesi] = await Promise.all([
    db.bustaCedolino.findMany({ where: dove, select: sel, orderBy: q ? [{ nome: "asc" }, { meseBusta: "asc" }] : [{ station: "asc" }, { nome: "asc" }], take: 1500 }) as Promise<Riga[]>,
    db.bustaCedolino.groupBy({ by: ["meseBusta", "gruppo", "station"], _count: { _all: true }, orderBy: { meseBusta: "asc" } }),
  ]);
  const cond = Prisma.sql`c."meseBusta" = ${mese} and c.gruppo = ${gruppo} ${station ? Prisma.sql`and c.station = ${station}` : Prisma.empty}`;
  const voci = sp.vista === "voci" && !q ? await db.$queryRaw<(TotaleVoce & { compGls: number; trattGls: number })[]>`
    select v->>'sezione' as sezione, v->>'codice' as codice, max(v->>'descrizione') as descrizione, count(distinct c.id)::int as persone,
      coalesce(sum((v->>'quantita')::float8), 0) as quantita, coalesce(sum((v->>'competenza')::float8), 0) as competenze, coalesce(sum((v->>'trattenuta')::float8), 0) as trattenute,
      coalesce(sum((v->>'competenza')::float8) filter (where c.station = 'GLS'), 0) as "compGls", coalesce(sum((v->>'trattenuta')::float8) filter (where c.station = 'GLS'), 0) as "trattGls"
    from "BustaCedolino" c, jsonb_array_elements(c.voci) v where ${cond} and v->>'esclusa' is null
    group by 1, 2 having coalesce(sum((v->>'competenza')::float8), 0) <> 0 or coalesce(sum((v->>'trattenuta')::float8), 0) <> 0 or coalesce(sum((v->>'quantita')::float8), 0) <> 0
    order by 1, 6 desc, 7 desc` : null;
  const somma = (f: (r: Riga) => number | null) => righe.reduce((s, r) => s + (f(r) ?? 0), 0);
  const pill = (attivo: boolean) => `inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const url = (p: Record<string, string>) => { // station e vista sempre scritte: il sito ricorda gli ultimi filtri e senza il valore esplicito rimetterebbe quelli vecchi
    const u = new URLSearchParams({ mese, gruppo, station: station || "tutte", vista: sp.vista === "voci" ? "voci" : "persone", ...p }); for (const [k, v] of [...u]) if (!v) u.delete(k); return `/personale-buste/archivio?${u}`; };
  const daContrRighe = righe.filter((r) => r.daControllare), daContr = daContrRighe.length;
  // ?controllare=1 (dalla tessera «Da controllare»): l'elenco mostra solo i cedolini segnati da controllare; le tessere contano sempre tutti
  const soloDaContr = sp.controllare === "1" && !voci;
  const elenco = soloDaContr ? daContrRighe : righe;
  // a video le prime righe; tessere, totali ed Excel contano sempre tutti i cedolini trovati
  const aVideo = sp.tutte === "1" ? elenco : elenco.slice(0, RIGHE_SUBITO);
  // stessi filtri dell'elenco (mese, gruppo, station, oppure la ricerca), con o senza «solo da controllare»
  const conFiltri = (p: Record<string, string>) => codiceEsatto ? `/personale-buste/archivio?${new URLSearchParams({ codice: codiceEsatto, ...(gruppoCodice ? { gruppo: gruppoCodice } : {}), ...p })}` : q ? `/personale-buste/archivio?${new URLSearchParams({ q, ...p })}` : url(p);
  const hrefTutte = conFiltri({ tutte: "1", ...(soloDaContr ? { controllare: "1" } : {}) });
  const hrefDaContr = `${conFiltri({ vista: "persone", controllare: "1" })}#elenco`;
  const hrefTogli = `${conFiltri({})}#elenco`;
  // nessun cedolino per il mese, il gruppo e la station scelti: i numeri mancano, non sono zero
  const vuoto = !q && righe.length === 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/personale-buste/archivio" title="Cedolini"
        subtitle="Tutti i cedolini, voce per voce. Si cerca anche per nome." />
      <form action="/personale-buste/archivio" className="flex flex-wrap items-end gap-2 text-sm print:hidden">
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-ink-muted sm:max-w-sm">Cerca una persona, in tutti i mesi<input name="q" defaultValue={q} placeholder="nome, codice o codice fiscale" className="input h-11 w-full" /></label>
        <button className="btn-secondary h-11">Cerca</button>
        {q && <Link href="/personale-buste/archivio" className="self-center text-brand underline">Togli la ricerca</Link>}
      </form>
      {vuoto && <p role="note" className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">{fraseSenzaBuste({ mese, gruppo, station, mesi })}</p>}
      <section className="flex flex-col gap-2" aria-label="I numeri dell'elenco">
        <p className="text-[15px] font-semibold">{diCosaSono({ q, gruppo, station, mese: nomeMese(mese) })}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {/* con la ricerca le righe sono di mesi e gruppi diversi: si mostra solo quanti cedolini, gli importi sommati non dicono niente */}
          {/* ogni numero porta all'elenco dei cedolini che somma (#elenco, senza il filtro «da controllare»); «Da controllare» filtra l'elenco a quei cedolini */}
          {([["Cedolini", num(righe.length, 0), "Quanti cedolini ci sono nell'elenco qui sotto.", "Conta i cedolini trovati. Tocca il numero per l'elenco."], ...(q ? [] : [["Competenze", num(somma((r) => r.totCompetenze), 0), "Il totale delle competenze dei cedolini dell'elenco.", "Somma del totale competenze scritto in ogni busta. Tocca il numero per l'elenco, con le competenze di ogni busta."], ["Trattenute", num(somma((r) => r.totTrattenute), 0), "Il totale delle trattenute dei cedolini dell'elenco.", "Somma del totale trattenute scritto in ogni busta. Tocca il numero per l'elenco, con le trattenute di ogni busta."], ["Netto", num(somma((r) => r.netto), 0), "Il netto pagato con i cedolini dell'elenco.", "Somma del netto scritto in ogni busta. Tocca il numero per l'elenco, con il netto di ogni busta."]])] as string[][]).map(([l, v, cosa, come]) => (
            <NumeroDettaglio key={l} etichetta={l} valore={vuoto ? "—" : l === "Cedolini" ? v : `${v} €`} href={voci ? "#elenco" : hrefTogli} guida={{ cosa, da: "i PDF dei LUL letti e salvati nell'archivio dei cedolini", come, perche: "Per avere i numeri dell'elenco prima di aprire le buste." }} />
          ))}
          <NumeroDettaglio etichetta="Da guardare sul PDF" valore={vuoto ? "—" : num(daContr, 0)} href={hrefDaContr} attivo={soloDaContr} tono={daContr ? "warn" : undefined}
            anteprima={daContrRighe.slice(0, 12).map((r) => [`${r.nome || "(senza nome)"}${station ? "" : ` (${r.station})`}`, q ? nomeMese(r.meseBusta) : r.codice] as [string, string])} totaleRighe={daContr}
            guida={{ cosa: "Cedolini in cui la somma delle righe lette non torna con i totali della busta.", da: "i PDF dei LUL letti e salvati nell'archivio dei cedolini", come: "Righe lette dal PDF confrontate con i totali del cedolino; sono segnati nella colonna a destra dell'elenco. Tocca il numero per vedere solo questi cedolini.", perche: "Per avere i numeri dell'elenco prima di aprire le buste." }} />
        </div>
      </section>

      <div className="flex flex-wrap items-end gap-3 text-sm print:hidden">
        <SelettoreMese value={mese} href={url({ mese: "" }).replace(/[?&]$/, "")} da="2026-01" mesiAvanti={0} />
        <div role="group" aria-label="Gruppo" className="flex gap-1">{(["SIC", "STD"] as const).map((g) => <Link key={g} href={url({ gruppo: g })} className={pill(gruppo === g)}>{g === "SIC" ? "Dipendenti" : "Somministrati"}</Link>)}</div>
        <ExportArchivio filtro={filtro} voci={voci} nome={q ? `ricerca_${q}` : `${mese}_${gruppo}${station ? `_${station}` : ""}`} />
        <Link href={`${base}&vista=recap`} className="btn-secondary">{PERSONE_PER_MESE}</Link>
        <Link href="/personale-buste/tredicesime" className="btn-secondary">Tredicesime</Link>
      </div>
      {!q && (
        <div className="flex flex-col gap-1.5 print:hidden">
          <div className="flex gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden [&>a]:shrink-0" role="group" aria-label="Station">
            <Link href={url({ station: "tutte" })} className={pill(!station)}>Tutte</Link>
            {STATION_BUSTE.map((d) => <Link key={d} href={url({ station: d })} className={pill(station === d)}>{d}</Link>)}
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Cosa vedere">
            <Link href={url({ vista: "persone" })} className={pill(sp.vista !== "voci")}>Persona per persona</Link>
            <Link href={url({ vista: "voci" })} className={pill(sp.vista === "voci")}>Voce per voce</Link>
          </div>
        </div>
      )}

      {voci ? (
        <section id="elenco" className="scroll-mt-4 card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">Voce per voce: {CHI[gruppo]}, {station || "tutte le station"}, busta di {nomeMese(mese)}<Guida cosa={"Tutte le voci pagate o trattenute nel mese, sommate su tutte le persone scelte."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Somma di quantità, competenze e trattenute per codice voce; \"persone\" conta chi ha la voce."} perche={"Per vedere quanto pesa ogni voce (straordinari, trasferte, malattia…) in una station."} /></h2>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Sezione</th><th>Voce</th><th>Descrizione</th><th className="text-right">Persone</th><th className="text-right">Ore / giorni</th><th className="text-right">Competenze €</th><th className="text-right">Trattenute €</th></tr></thead>
            <tbody>{[...voci].sort((a, b) => posto(a.sezione) - posto(b.sezione)).map((v) => <tr key={`${v.sezione}|${v.codice}`}><td>{SEZIONI[v.sezione] ?? v.sezione}</td><td className="font-mono">{v.codice}</td><td>{v.descrizione}</td><td className="text-right font-mono">{v.persone}</td><td className="text-right font-mono">{num(v.quantita, 2)}</td><td className="text-right font-mono">{num(v.competenze || null)}</td><td className="text-right font-mono">{num(v.trattenute || null)}</td></tr>)}</tbody>
            {/* ore e giorni di voci diverse non si sommano, e la stessa persona ha più voci: il totale è solo degli importi */}
            {voci.length > 0 && <tfoot>{totaliDelleVoci(voci, station).map((t) => <tr key={t.nome} className="font-semibold"><td>{t.nome}</td><td></td><td>{t.voci !== null && quante(t.voci, "voce", "voci")}</td><td></td><td></td><td className="text-right font-mono">{num(t.competenze)}</td><td className="text-right font-mono">{num(t.trattenute)}</td></tr>)}</tfoot>}
          </table></div>
        </section>
      ) : (
        <section id="elenco" className="scroll-mt-4 card p-4 md:p-5">
          <h2 className="text-[19px] font-semibold">{q ? `Cedolini trovati cercando «${q}»` : `${CHI[gruppo][0].toUpperCase()}${CHI[gruppo].slice(1)}, ${station || "tutte le station"}, busta di ${nomeMese(mese)}`}{soloDaContr && ` · da guardare sul PDF: ${elenco.length} ${elenco.length === 1 ? "cedolino" : "cedolini"}`}{soloDaContr && <Link href={hrefTogli} className="ml-3 text-sm font-normal text-brand underline">togli il filtro</Link>}<Guida cosa={"Una riga per cedolino: persona, qualifica, giorni, competenze, trattenute e netto. Il nome apre la busta completa."} da={"i PDF dei LUL letti e salvati nell'archivio dei cedolini"} come={"Valori scritti in busta. \"Da guardare\" = la somma delle righe non torna con i totali."} perche={"È l'elenco da cui aprire ogni busta, senza cercare il PDF."} /></h2>
          <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
            <thead><tr><th>Nome</th>{q && <th>Busta</th>}<th>Station</th><th>Codice</th><th>Qualifica</th><th className="text-right">Ore lav.</th><th className="text-right">Competenze €</th><th className="text-right">Trattenute €</th><th className="text-right">Netto €</th><th /></tr></thead>
            <tbody>
              {aVideo.map((r) => (
                <tr key={r.id}>
                  <td><Link className="font-semibold text-brand underline" href={`/personale-buste/archivio?id=${r.id}`}>{r.nome || "(senza nome)"}</Link>{r.dataCessazione && <span className="ml-1 text-xs text-ink-muted">uscito</span>}</td>
                  {q && <td>{nomeMese(r.meseBusta)} · {r.gruppo}</td>}<td>{r.station}</td><td className="font-mono">{r.codice}</td><td>{r.qualifica}</td>
                  <td className="text-right font-mono">{num(r.oreLav, 0)}</td><td className="text-right font-mono">{num(r.totCompetenze)}</td><td className="text-right font-mono">{num(r.totTrattenute)}</td><td className="text-right font-mono">{num(r.netto)}</td>
                  <td>{r.daControllare && <span className="badge-warn">da guardare</span>}</td>
                </tr>
              ))}
              {!elenco.length && <tr><td colSpan={9} className="text-ink-muted">{soloDaContr && righe.length ? "✓ Nessuno da guardare: in questi cedolini le righe tornano con i totali." : q ? `Nessun cedolino con «${q}». Prova solo con il cognome.` : "Nessun cedolino con questi filtri."}</td></tr>}
            </tbody>
            {/* di tutto l'elenco scelto, anche dei cedolini non ancora mostrati; con la ricerca gli importi di mesi e gruppi diversi non si sommano */}
            {elenco.length > 0 && <tfoot>{totaliPerAppalto(elenco, (r) => r.station === "GLS").map(({ nome, righe: g }) => <tr key={nome} className="font-semibold"><td>{nome}</td>{q && <td></td>}<td></td><td></td><td>{quante(g.length, "cedolino", "cedolini")}</td><td className="text-right font-mono">{q ? "" : num(sommaDi(g, (r) => r.oreLav), 0)}</td><td className="text-right font-mono">{q ? "" : num(sommaDi(g, (r) => r.totCompetenze))}</td><td className="text-right font-mono">{q ? "" : num(sommaDi(g, (r) => r.totTrattenute))}</td><td className="text-right font-mono">{q ? "" : num(sommaDi(g, (r) => r.netto))}</td><td></td></tr>)}</tfoot>}
          </table></div>
          {q && righe.length >= 1500 && <p className="mt-3 text-sm text-warn">Qui ci sono al massimo 1.500 cedolini: scrivi un nome più preciso.</p>}
          {aVideo.length < elenco.length && <p className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi i primi {aVideo.length} cedolini di {elenco.length}. I numeri in alto e l&apos;Excel li contano tutti. <Link className="btn-secondary" href={hrefTutte} scroll={false}>Mostra tutte le {elenco.length} righe</Link></p>}
        </section>
      )}
    </div>
  );
}
