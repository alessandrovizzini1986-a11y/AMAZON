import Link from "next/link";
import { PageHeader, EmptyState } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { BadgeDato } from "@/components/BadgeDato";
import { requireGiro } from "@/lib/portale-sync/server";
import { qualitaDriver, qualitaStazioni } from "@/lib/portale-sync/qualita";
import { andamento, METRICHE, numeroSettimana, riassuntoMetriche, stationControAltre, type Giudizio, type Metrica, type ValoreMetrica } from "@/domain/qualitaAmazon";
import { Esplodi } from "@/components/Esplodi";
import { GrigliaPunteggi } from "@/components/panoramica/GrigliaPunteggi";
import { LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";

export const dynamic = "force-dynamic";
export const metadata = { title: "Come ci giudica Amazon — FleetDSP" };

const CLASSE: Record<Giudizio, string> = { "Fantastic+": "badge-ok", Fantastic: "badge-ok", Great: "badge-info", Fair: "badge-warn", Poor: "badge-danger" };
const TESTO: Record<Giudizio, string> = { "Fantastic+": "text-ok", Fantastic: "text-ok", Great: "", Fair: "text-warn", Poor: "text-danger" };
const n = (x: number | null, dec = 0) => (x === null ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: dec, maximumFractionDigits: dec }));
const sett = (s: string) => { const x = numeroSettimana(s); return x ? `sett. ${x.n}` : s; };
const settLunga = (s: string) => { const x = numeroSettimana(s); return x ? `settimana ${x.n} del ${x.anno}` : s; };
const valore = (m: Metrica, v: number | null) => (v === null ? "—" : m.formato === "pct" ? `${n(v, 2)}%` : n(v));
const Badge = ({ g }: { g: Giudizio | null }) => (g ? <span className={CLASSE[g]}>{g}</span> : null);
const ORDINI = { dnr: "DNR DPMO", dcr: "DCR", pod: "POD", cc: "CC", consegnati: "Pacchi" } as const;

/**
 * Qualità e sicurezza di Amazon per station e settimana (titolare 16/12/2026: i dati settimanali che il giro scarica vanno
 * collegati a una pagina). Punteggi e giudizi sono quelli di Amazon. I driver, dati individuali, solo per il super admin.
 */
export default async function QualitaAmazonPage({ searchParams }: { searchParams: Promise<{ settimana?: string; ds?: string; ordine?: string }> }) {
  const user = await requireGiro();
  const sp = await searchParams;
  const dati = await qualitaStazioni(8);
  const testa = <PageHeader pagina="/qualita-amazon" title="Come ci giudica Amazon" subtitle="La scorecard di Amazon per ogni station, settimana per settimana: punteggio, qualità delle consegne e sicurezza dei furgoni. I dati arrivano dal giro del portale: qui non c'è niente da caricare." />;
  if (!dati.settimane.length) return <div className="flex flex-col gap-5">{testa}<EmptyState message="Il giro del portale non ha ancora salvato dati di qualità: mancano, non sono a zero." /></div>;

  // settimana di default: l'ultima che ha la qualità (la sicurezza arriva una settimana prima)
  const scelta = sp.settimana && dati.settimane.includes(sp.settimana) ? sp.settimana : dati.qualitaFinoA && dati.settimane.includes(dati.qualitaFinoA) ? dati.qualitaFinoA : dati.settimane[0];
  const prima = dati.settimane[dati.settimane.indexOf(scelta) + 1] ?? null;
  const di = (st: string, s: string | null) => (s ? dati.righe.find((r) => r.stazione === st && r.settimana === s) ?? null : null);
  const stazioni = [...DS_FATTURATO, ...[...new Set(dati.righe.filter((r) => r.settimana === scelta).map((r) => r.stazione))].filter((s) => !DS_FATTURATO.includes(s)).sort()];
  const righe = stazioni.map((st) => ({ st, ora: di(st, scelta), prima: di(st, prima) }));
  const ultima = scelta === dati.settimane[0] || scelta === dati.qualitaFinoA;
  const ds = sp.ds && DS_FATTURATO.includes(sp.ds) ? sp.ds : null;
  const ordine = (Object.keys(ORDINI) as (keyof typeof ORDINI)[]).find((k) => k === sp.ordine) ?? "dnr";
  const driver = user.superAdmin && ds ? await qualitaDriver(ds, scelta) : [];
  const ordinati = [...driver].sort((a, b) => ordine === "dnr" ? (b.dnrDpmo ?? -1) - (a.dnrDpmo ?? -1) : ordine === "consegnati" ? (b.consegnati ?? 0) - (a.consegnati ?? 0) : (a[ordine] ?? 101) - (b[ordine] ?? 101));
  const q = (extra: Record<string, string>) => `/qualita-amazon?${new URLSearchParams({ settimana: scelta, ...(ds ? { ds } : {}), ...extra })}`;
  const freccia = (v: ValoreMetrica | undefined, p: ValoreMetrica | undefined, meglio: "alto" | "basso", dec = 0) => {
    const a = andamento(v?.valore ?? null, p?.valore ?? null, meglio);
    if (!a || a.verso === "uguale") return null;
    return <span className={`ml-1 text-xs ${a.verso === "meglio" ? "text-ok" : "text-danger"}`} title={`dalla settimana prima: ${a.differenza > 0 ? "+" : ""}${n(a.differenza, dec)}`}>{a.differenza > 0 ? "▲" : "▼"}</span>;
  };
  // dalla più vecchia alla più recente, come si legge un grafico
  const cronologia = [...dati.settimane].reverse();
  const linee = ds ? stationControAltre(dati.righe, cronologia, DS_FATTURATO, ds, dati.qualitaFinoA) : [];
  const conPunteggio = righe.filter((r) => r.ora?.punteggio !== null && r.ora?.punteggio !== undefined);
  const peggiori = righe.filter((r) => r.ora?.giudizio === "Poor" || r.ora?.giudizio === "Fair");

  return (
    <div className="flex flex-col gap-5">
      {testa}

      <nav className="flex flex-wrap items-center gap-2 text-sm" aria-label="Settimana">
        <span className="text-ink-muted">Settimana:</span>
        {dati.settimane.map((s) => <Link key={s} href={`/qualita-amazon?${new URLSearchParams({ settimana: s, ...(ds ? { ds } : {}) })}`} aria-current={s === scelta ? "page" : undefined} className={`rounded-full border px-3 py-1 font-semibold ${s === scelta ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`}>{sett(s)}</Link>)}
        <BadgeDato info={{ stato: ultima ? "parziale" : "definitivo", periodo: settLunga(scelta), fonte: "portale Amazon, giro del portale", nota: ultima ? "Amazon può ancora correggere l'ultima settimana" : undefined }} />
      </nav>
      {dati.qualitaFinoA !== dati.sicurezzaFinoA && (
        <p className="-mt-3 text-xs text-ink-muted">
          {dati.qualitaFinoA && dati.sicurezzaFinoA
            ? <>La qualità arriva fino alla {sett(dati.qualitaFinoA)}, la sicurezza fino alla {sett(dati.sicurezzaFinoA)}: Amazon le pubblica in giorni diversi.</>
            : <>Per ora il giro ha salvato solo {dati.qualitaFinoA ? "la qualità" : "la sicurezza"}: l&apos;altra parte arriva con i prossimi giri.</>}{" "}
          Dove una delle due manca c&apos;è «—», non zero.
        </p>
      )}

      <section className="card p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Punteggio della {settLunga(scelta)}<Guida
          cosa="Il punteggio complessivo della scorecard di Amazon (da 0 a 100) e il giudizio, per ogni station, con le due parti che lo compongono: qualità delle consegne e sicurezza."
          da="Il portale Amazon (Performance), letto ogni settimana dal giro del portale."
          come="Numeri e giudizi sono quelli di Amazon: il sito non li ricalcola. La freccia dice se il punteggio è salito o sceso dalla settimana prima."
          perche="Il giudizio della scorecard decide premi e rischi del contratto: va visto ogni settimana, prima che diventi un problema." /></h2>
        <p className="mb-3 text-sm">{conPunteggio.length} station con il punteggio{peggiori.length ? <>; <b className="text-warn">{peggiori.length} sotto «Great»</b>: {peggiori.map((r) => `${r.st} (${r.ora!.giudizio})`).join(", ")}</> : <>: tutte almeno «Great»</>}.</p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {righe.map(({ st, ora, prima: p }) => (
            <li key={st}>
              <Link href={`${q({ ds: st })}#metriche`} className="block rounded-control border border-line px-3 py-2 hover:bg-surface-2" title={ora ? `${st}: apri le metriche${user.superAdmin ? " e i driver" : ""}` : `${st}: nessun dato per questa settimana`}>
                <span className="flex items-baseline justify-between gap-2"><b className="font-mono">{st}</b>{ora ? <Badge g={ora.giudizio} /> : <span className="badge-neutral">manca</span>}</span>
                <span className={`block text-2xl font-bold tabular-nums ${ora?.giudizio ? TESTO[ora.giudizio] : ""}`}>{ora ? n(ora.punteggio, 1) : "—"}{ora && freccia({ valore: ora.punteggio, giudizio: null }, p ? { valore: p.punteggio, giudizio: null } : undefined, "alto", 1)}</span>
                <span className="block text-xs text-ink-muted">qualità {ora ? n(ora.qualita.valore, 1) : "—"} · sicurezza {ora ? n(ora.sicurezza.valore, 1) : "—"}</span>
              </Link>
            </li>
          ))}
        </ul>
        {righe.some((r) => r.ora?.punteggio === 0 && (r.ora.qualita.valore ?? 0) > 0) && <p className="mt-2 text-xs text-ink-muted">Un punteggio 0 con qualità e sicurezza sopra zero è così nel dato di Amazon: il motivo lo dice la scorecard PDF della station, il sito non lo conosce.</p>}
      </section>

      <section id="andamento" className="card scroll-mt-20 p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">{ds ? `Come va ${ds}, settimana per settimana?` : "Come vanno le station, settimana per settimana?"}<Guida
          cosa={ds ? `Il punteggio della scorecard di ${ds} nelle ultime settimane, accanto alla media delle altre station.` : "Il punteggio della scorecard di ogni station nelle ultime settimane."}
          da="Il portale Amazon, letto dal giro ogni settimana."
          come={ds ? "La linea blu è il punteggio di Amazon della station, la grigia la media semplice dei punteggi delle altre station nella stessa settimana. Le settimane che hanno solo la sicurezza non si disegnano: lì il punteggio non è ancora quello complessivo." : "Una colonna per settimana. Il colore è il giudizio di Amazon di quella settimana. Il clic su una casella apre le metriche della station in quella settimana."}
          perche="Una settimana storta capita; tre di fila sono una tendenza. Qui si vede la differenza." /></h2>
        <p className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm"><span className="text-ink-muted">Station:</span>
          <Link className={ds ? "underline" : "font-bold"} href={`/qualita-amazon?${new URLSearchParams({ settimana: scelta })}#andamento`}>tutte</Link>
          {DS_FATTURATO.map((x) => <Link key={x} className={`font-mono ${x === ds ? "font-bold" : "underline"}`} href={`${q({ ds: x })}#andamento`}>{x}</Link>)}</p>
        {ds ? (
          <LineeSerie descrizione={`Punteggio di ${ds} e media delle altre station per settimana`} formato="numero1"
            periodi={linee.map((x) => ({ chiave: x.settimana, etichetta: sett(x.settimana), stretta: sett(x.settimana).replace("sett. ", ""), nome: settLunga(x.settimana), nota: x.quante ? `Media delle altre: ${x.quante} station con il punteggio.` : "Punteggio complessivo non ancora dato." }))}
            serie={[{ nome: "Media delle altre station", colore: COLORI.grigio, valori: linee.map((x) => x.altre) }, { nome: ds, colore: COLORI.blu, valori: linee.map((x) => x.suo) }]} />
        ) : (
          <GrigliaPunteggi settimane={cronologia} stazioni={DS_FATTURATO} di={di} vai={(st, w) => `/qualita-amazon?${new URLSearchParams({ settimana: w, ds: st })}#metriche`} qualitaFinoA={dati.qualitaFinoA} sicurezzaFinoA={dati.sicurezzaFinoA} />
        )}
        <VediNumeri file="Punteggio scorecard Amazon per settimana" colonne={["DS", ...cronologia.map(sett)]} nota="Punteggio di Amazon da 0 a 100 con il suo giudizio. «—» = non c'è."
          righe={DS_FATTURATO.map((st) => [st, ...cronologia.map((s) => { const x = di(st, s); return !x || x.punteggio === null ? null : `${n(x.punteggio, 1)}${x.giudizio ? ` ${x.giudizio}` : ""}`; })])} />
      </section>

      <Esplodi id="metriche" titolo="Le metriche, station per station" aperto={!!ds} riassunto={riassuntoMetriche(righe.map((r) => ({ st: r.st, metriche: r.ora?.metriche ?? null })), ds)}>
        <p className="mb-2 text-sm text-ink-muted">Il giudizio di ogni metrica è quello di Amazon.<Guida
          cosa="Ogni metrica della scorecard per ogni station, con il giudizio di Amazon e l'andamento dalla settimana prima."
          da="Il portale Amazon, letto dal giro: qualità (consegne) e sicurezza (furgoni)."
          come="Il colore è il giudizio di Amazon per quella metrica. ▲ e ▼ dicono se il valore è salito o sceso; verde se è un miglioramento, rosso se è un peggioramento (per i DPMO scendere è un bene)."
          perche="Il punteggio dice quanto va male; le metriche dicono dove: è da qui che si capisce su cosa lavorare con la station." /></p>
        <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La station (codice del portale Amazon).">DS</ThSpiegato>
              {METRICHE.map((m) => <ThSpiegato key={m.id} className="text-right" cosa={`${m.nome}. ${m.cosa || "È una sigla della scorecard di Amazon: il sito mostra il valore com'è, il significato preciso non è scritto nel dato."}`} come={`${m.formato === "dpmo" ? "Difetti ogni milione (DPMO): " : m.formato === "pct" ? "Percentuale: " : ""}${m.meglio === "alto" ? "più alto è meglio" : "più basso è meglio"}. Il colore è il giudizio di Amazon.`} da={m.fonte === "qualita" ? "portale Amazon, qualità" : "portale Amazon, sicurezza"}>{m.sigla}</ThSpiegato>)}
            </tr></thead>
            <tbody>{righe.map(({ st, ora, prima: p }) => (
              <tr key={st} className={st === ds ? "bg-surface-2" : ""}>
                <td className="font-mono font-semibold"><Link className="hover:underline" href={`${q({ ds: st })}#driver`}>{st}</Link></td>
                {METRICHE.map((m) => { const v = ora?.metriche[m.id]; return (
                  <td key={m.id} className={`text-right tabular-nums ${v?.giudizio ? TESTO[v.giudizio] : ""}`} title={v?.giudizio ? `${m.sigla}: ${v.giudizio} secondo Amazon` : undefined}>{v ? valore(m, v.valore) : "—"}{freccia(v, p?.metriche[m.id], m.meglio, m.formato === "pct" ? 2 : 0)}</td>
                ); })}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-ink-muted"><span className="text-ok">verde</span> = Fantastic · nero = Great · <span className="text-warn">giallo</span> = Fair · <span className="text-danger">rosso</span> = Poor, secondo Amazon. «—» = il dato non c&apos;è per quella station e settimana.</p>
      </Esplodi>

      {user.superAdmin && (
        <Esplodi id="driver" titolo={`I driver${ds ? ` di ${ds}` : ""}, ${settLunga(scelta)}`} aperto={!!ds}
          riassunto={!ds ? "Scegli una station per vederli" : driver.length === 0 ? "Per questa settimana il giro non ha la qualità per driver" : `${driver.length} driver, ${driver.filter((d) => (d.dnr ?? 0) >= 3).length} con 3 o più DNR nella settimana`}>
          <p className="mb-2 text-sm text-ink-muted">Li vede solo il super admin.<Guida
            cosa="Le stesse metriche di qualità, driver per driver, per la station scelta. Li vede solo il super admin."
            da="Il portale Amazon (qualità per driver), letto dal giro; i nomi sono quelli del portale."
            come="Una riga per driver nella settimana. Con pochi pacchi una sola consegna contestata muove molto il DPMO: guarda sempre anche i pacchi consegnati."
            perche="La scorecard della station la fanno i driver: qui si vede chi tira su e chi tira giù, per parlare con le persone giuste." /></p>
          {!ds ? <p className="text-sm text-ink-muted">Scegli una station: {DS_FATTURATO.map((s) => <Link key={s} className="mr-2 font-mono underline" href={`${q({ ds: s })}#driver`}>{s}</Link>)}</p> : driver.length === 0 ? <p className="text-sm text-ink-muted">Per {ds} e questa settimana il giro non ha la qualità per driver: manca, non è zero.</p> : (
            <>
              <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                <span>{driver.length} driver.</span>
                <span className="text-ink-muted">Station:</span>{DS_FATTURATO.map((s) => <Link key={s} className={`font-mono ${s === ds ? "font-bold" : "underline"}`} href={`${q({ ds: s })}#driver`}>{s}</Link>)}
                <span className="text-ink-muted">· In ordine di:</span>{(Object.keys(ORDINI) as (keyof typeof ORDINI)[]).map((k) => <Link key={k} className={k === ordine ? "font-bold" : "underline"} href={`${q({ ordine: k })}#driver`}>{ORDINI[k]}</Link>)}
              </p>
              <div className="overflow-x-auto">
                <table className="table-base text-sm">
                  <thead><tr>
                    <ThSpiegato cosa="Il driver, con il nome del portale Amazon." da="anagrafica dei driver del portale">Driver</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Pacchi consegnati nella settimana.">Pacchi</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Tasso di completamento delle consegne (Delivery Completion Rate): consegnati su usciti in consegna." come="Più alto è meglio.">DCR</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Pacchi segnati consegnati che il cliente dice di non avere." come="Numero di casi nella settimana.">DNR</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Gli stessi DNR ogni milione di consegnati." come="DNR ÷ consegnati × 1.000.000. Più basso è meglio.">DNR DPMO</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Delivery Success Conditions: difetti sulle condizioni di riuscita della consegna, ogni milione di occasioni." come="Più basso è meglio.">DSC DPMO</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Giudizi negativi dei clienti ogni milione di pacchi." come="Più basso è meglio.">CDF DPMO</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Photo On Delivery: consegne con la foto valida." come="Più alto è meglio.">POD</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Conformità dei contatti (Contact Compliance): cliente contattato prima di riportare il pacco." come="Più alto è meglio.">CC</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="Reclami dei clienti arrivati ad Amazon nella settimana.">Reclami</ThSpiegato>
                  </tr></thead>
                  <tbody>{ordinati.map((d) => (
                    <tr key={`${d.stazione}${d.transporterId}`}>
                      <td>{d.nome || <span className="text-ink-muted">senza nome nel portale</span>}{d.stazione !== ds ? <span className="ml-1 text-xs text-ink-muted">({d.stazione})</span> : null}</td>
                      <td className="text-right tabular-nums">{n(d.consegnati)}</td>
                      <td className="text-right tabular-nums">{d.dcr === null ? "—" : `${n(d.dcr, 2)}%`}</td>
                      <td className="text-right tabular-nums">{n(d.dnr)}</td>
                      <td className={`text-right tabular-nums ${d.dnr && d.dnr >= 3 ? "font-semibold text-danger" : ""}`}>{n(d.dnrDpmo)}</td>
                      <td className="text-right tabular-nums">{n(d.dscDpmo)}</td>
                      <td className="text-right tabular-nums">{n(d.cdfDpmo)}</td>
                      <td className="text-right tabular-nums">{d.pod === null ? "—" : `${n(d.pod, 2)}%`}</td>
                      <td className="text-right tabular-nums">{d.cc === null ? "—" : `${n(d.cc, 2)}%`}</td>
                      <td className="text-right tabular-nums">{n(d.reclami)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-ink-muted">In rosso il DNR DPMO di chi ha 3 o più DNR nella settimana (con uno o due casi il DPMO inganna). Costo e pacchi per driver sul mese: <Link className="underline" href={`/costo-pacco/driver?ds=${ds}`}>Costo di un pacco Amazon → Driver</Link>.</p>
            </>
          )}
        </Esplodi>
      )}
    </div>
  );
}
