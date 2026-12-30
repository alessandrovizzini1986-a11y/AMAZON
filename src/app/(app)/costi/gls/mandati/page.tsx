import Link from "next/link";
import { can } from "@/lib/rbac";
import { requirePenaliGls, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { etichettaMese, meseScritto } from "@/lib/mesi";
import { fileMandati, pdaFuori, pdaStessoCamion, rotteGls, statoLogMezzi } from "@/lib/gls/mandati";
import { volumiGls } from "@/lib/gls/controllo";
import { puoAprire } from "@/components/navModel";
import { divisioneNota, meseIntero } from "@/domain/gls/rotte";
import { apreFileGls } from "@/lib/gls/accesso";
import { utenteCosti } from "../../dati";
import { CaricaLog, CaricaMandato } from "./Carica";
import { ROTTA_GLS, pulsantiGls } from "../../../schedeGls";
import { datiPenaliGls, ritiriDaChiudere } from "@/lib/gls/penali";
import { Penali } from "./Penali";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Penali e mandati GLS — FleetDSP" };

const n = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions));
const it = (d: string | null | undefined) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })} %` : "—");
const quando = (d: Date) => d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function MandatiGlsPage() {
  const segue = can(await requireUser(), "gls.penali"), user = segue ? await requirePenaliGls() : await utenteCosti("costi.view"), dettaglio = segue || !!user.superAdmin, costi = can(user, "costi.view") || can(user, "gls.costi");
  const [rotte, volumi, file, log, fuori, stesso, puoFile, pen, chiudere] = await Promise.all([rotteGls(), volumiGls(), fileMandati(), statoLogMezzi(), pdaFuori(), pdaStessoCamion(), apreFileGls(user), datiPenaliGls().catch(() => null), dettaglio ? ritiriDaChiudere().catch(() => null) : null]);
  // mandato e log si caricano in «Carica i file GLS» (titolare 24/12/2026); chi segue i costi ma quella pagina non la può aprire tiene qui le sue zone
  const zonaQui = !puoFile && can(user, "costi.run");
  const puoControllo = puoAprire(user, "/gls/controllo");
  const ultimo = rotte.reduce((m, r) => (r.ultimo > m ? r.ultimo : m), "");
  const vol = new Map(volumi.map((v) => [v.mese, v]));
  // i mesi tra il primo e l'ultimo caricato che non hanno il mandato: mancano, non sono a zero
  const mesi = rotte.map((r) => r.mese), buchi: string[] = [];
  if (mesi.length) for (let [a, m] = mesi[0].split("-").map(Number); `${a}-${String(m).padStart(2, "0")}` < mesi[mesi.length - 1]; m === 12 ? (a++, m = 1) : m++) { const k = `${a}-${String(m).padStart(2, "0")}`; if (!mesi.includes(k)) buchi.push(k); }
  const tot = rotte.reduce((s, r) => ({ rotte: s.rotte + r.rotte, el: s.el + r.elettriche, senza: s.senza + r.senzaTarga, giorni: s.giorni + r.giorni }), { rotte: 0, el: 0, senza: 0, giorni: 0 });
  const totV = volumi.reduce((s, v) => ({ aff: s.aff + v.affidate, cons: s.cons + v.consegnate, rf: s.rf + v.ritiriFatti, rn: s.rn + v.ritiriNonFatti, sanz: s.sanz + v.sanzioni, ns: s.ns + v.nSanzioni }), { aff: 0, cons: 0, rf: 0, rn: 0, sanz: 0, ns: 0 });
  const ultimoMese = rotte[rotte.length - 1];
  // le penali GLS le scrive una volta al mese: si legge l'ultimo mese intero, in uno a metà «zero» non vorrebbe dire nessuna
  const mesePenali = rotte.filter((r) => meseIntero(r.mese, r.ultimo, ultimo)).at(-1)?.mese, penali = mesePenali ? vol.get(mesePenali) : undefined;
  const okFile = file.filter((f) => f.esito === "OK"), koFile = file.filter((f) => f.esito !== "OK");
  const pulsanti = pulsantiGls(user, [{ href: ROTTA_GLS, nome: "Quanto costa una rotta di GLS" }, { href: "/costi/gls", nome: "Costo del personale GLS" }]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/costi/gls/mandati" title="Penali e mandati GLS"
        subtitle="Penali, rotte e pacchi di ogni mese, dal mandato: il file con cui GLS conta il nostro lavoro." />

      {rotte.length === 0 ? (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Ancora nessun mandato{puoFile ? <>: si carica in <Link className="underline" href="/gls/file#carica">Carica i file GLS</Link></> : ""}. Senza, non so le rotte né le penali di GLS.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <a href="#mesi" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">{mesePenali ? `Penali di ${meseScritto(mesePenali)}` : "Penali"}</span><span className="text-[26px] font-bold leading-tight">{penali ? n(penali.nSanzioni) : "—"}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{penali ? (penali.nSanzioni ? `${penali.sanzioni < 0 ? "GLS ci toglie" : "per"} ${Math.abs(penali.sanzioni).toLocaleString("it-IT", { maximumFractionDigits: 2, useGrouping: "always" })} €` : "nessuna nel mandato del mese") : "non c'è ancora un mese intero"}</span></a>
          <a href="#mesi" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Mandati fino al</span><span className="text-[26px] font-bold leading-tight">{it(ultimo)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{mesi.length === 1 ? "un mese caricato" : `${mesi.length} mesi caricati`}, da {meseScritto(mesi[0])}</span></a>
          <a href="#mesi" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Rotte di {meseScritto(ultimoMese.mese)}</span><span className="text-[26px] font-bold leading-tight">{n(ultimoMese.rotte)}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{meseIntero(ultimoMese.mese, ultimoMese.ultimo, ultimo) ? "mese intero" : `fino al ${it(ultimoMese.ultimo)}: il mese non è finito`}</span></a>
          <a href="#mesi" className={`card flex flex-col gap-0.5 p-4 hover:border-brand ${buchi.length ? "border-danger" : ""}`}><span className="text-sm font-semibold text-ink-muted">Mesi che mancano</span><span className={`text-[26px] font-bold leading-tight ${buchi.length ? "text-danger" : ""}`}>{buchi.length}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span><span className="text-xs text-ink-muted">{buchi.length ? buchi.map(meseScritto).join(", ") : "ci sono tutti, dal primo all'ultimo"}</span></a>
        </div>
      )}
      {buchi.length > 0 && <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Manca il mandato di <b>{buchi.map(meseScritto).join(" e di ")}</b>: senza, {costi ? "il costo per rotta di GLS non si calcola" : "le rotte e le penali di quel mese non si sanno"}. {puoFile ? <>Si carica in <Link className="underline" href="/gls/file#carica">Carica i file GLS</Link>.</> : zonaQui ? "Si carica qui sotto." : "Lo carica chi segue i file di GLS."}</p>}

      {pulsanti.length > 0 && <div className="flex flex-wrap gap-2 text-sm">{pulsanti.map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}</div>}

      <Penali d={pen} chiudere={chiudere} oggi={new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" })} dettaglio={dettaglio} />

      <section id="carica" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">{zonaQui ? "Carica un mandato" : "Dove si carica il mandato"}<Guida cosa="Dove si trascina il file di testo del mandato." da="Il file «E3_AL_ggmmaa.txt» che arriva da GLS." come="Il sito legge ogni colonna dall'intestazione, rifà le somme di ogni blocco, della società, delle penali e del magazzino e le confronta con i totali scritti nel file: se una non torna, o c'è una riga che non riconosce, il file non entra. Lo stesso file non si carica due volte. Per ogni giorno vale il file con il periodo più lungo." perche="Un mandato letto male darebbe rotte sbagliate senza che nessuno se ne accorga." /></h2>
        {zonaQui ? <CaricaMandato /> : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="min-w-0 text-sm">Con gli altri file del giorno, in «Carica i file GLS».{!puoFile && " Lo fa chi segue quella pagina."} Per ora i mandati arrivano al <b>{it(ultimo || null)}</b> e il log dei furgoni al <b>{it(log.al)}</b>.</p>
            {puoFile && <Link href="/gls/file#carica" className="btn-secondary">Carica i file GLS →</Link>}
          </div>
        )}
      </section>

      {rotte.length > 0 && (
        <section id="mesi" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Mese per mese<Guida cosa="Per ogni mese caricato: giorni lavorati, rotte, quante con un furgone elettrico, pacchi, ritiri e penali." da="I mandati caricati; il furgone di ogni rotta dal «GLS Log Giornaliero»." come={`Rotta = un palmare che in un giorno ha fatto la giornata (colonna GG maggiore di zero; mezza giornata vale una rotta), della nostra società. Fuori le motrici di terzi (${fuori.join(", ")}) e, dal 1° gennaio 2027, i palmari dedicati a un cliente (${stesso.join(", ")}), perché li fa un camion già uscito. Le rotte elettriche si contano solo nei mesi in cui il log dei furgoni copre almeno il 90% delle rotte. Pacchi e ritiri contano tutte le righe del mandato, anche quelle dei terzi: sono gli stessi totali delle altre pagine di GLS. Consegnati = a mano più lasciati ai GLS Point. Le penali sono della nostra società, e GLS le scrive una volta al mese.`} perche={costi ? "Sono le rotte che dividono i costi di GLS in Quanto costa una rotta." : "Per vedere, mese per mese, quanto lavoro abbiamo fatto e quante penali ci sono costate."} /></h2>
          <p className="mb-3 text-xs text-ink-muted">«—» = manca il dato, non è zero.{puoControllo && " Tocca un mese per vederlo giorno per giorno."}</p>
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <th>Mese</th>
              <ThSpiegato className="text-right" cosa="Le penali scritte nel mandato del mese, in euro. Con il meno perché GLS le toglie da quello che ci paga." da="Mandato, tabella delle sanzioni.">Penali €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Giorni del mese con almeno una rotta." da="Mandato.">Giorni</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Le rotte del mese." come="Righe del mandato con GG maggiore di zero, della nostra società." da="Mandato.">Rotte</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte fatte con un furgone elettrico." come="Il palmare quel giorno è uscito con una targa che nella scheda del mezzo è elettrica." da="Log dei furgoni e scheda del mezzo.">Elettriche</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte di cui nel log non c'è la targa." da="Log dei furgoni.">Senza targa</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Pacchi affidati in consegna." come="Somma di tutte le righe del mese con un palmare, anche dei terzi: lo stesso numero delle altre pagine di GLS." da="Mandato, colonna Cons. Affid.">Pacchi affidati</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quanti pacchi sono stati consegnati, su quelli affidati." come="(A mano + GLS Point) ÷ affidati.">Consegnati</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Ritiri fatti sul totale dei ritiri." come="Fatti ÷ (fatti + non fatti).">Ritiri fatti</ThSpiegato>
            </tr></thead>
            <tbody>
              {rotte.map((r) => { const v = vol.get(r.mese), intero = meseIntero(r.mese, r.ultimo, ultimo), nota = divisioneNota(r); return (
                <tr key={r.mese}>
                  <td className="whitespace-nowrap">{puoControllo ? <Link href={`/gls/controllo?mese=${r.mese}`} className="underline" title="Giorno per giorno, in «Com'è andata GLS»">{etichettaMese(r.mese)}</Link> : etichettaMese(r.mese)}{!intero && <span className="badge-neutral ml-1">fino al {it(r.ultimo).slice(0, 5)}</span>}</td>
                  <td className="text-right font-mono">{v ? n(Math.round(v.sanzioni)) : "—"}</td>
                  <td className="text-right font-mono">{r.giorni}</td><td className="text-right font-mono font-semibold">{n(r.rotte)}</td>
                  <td className="text-right font-mono">{nota ? n(r.elettriche) : "—"}</td><td className="text-right font-mono">{nota ? n(r.senzaTarga) : "—"}</td>
                  <td className="text-right font-mono">{n(v?.affidate)}</td><td className="text-right font-mono">{v ? pct(v.consegnate, v.affidate) : "—"}</td>
                  <td className="text-right font-mono">{v ? pct(v.ritiriFatti, v.ritiriFatti + v.ritiriNonFatti) : "—"}</td>
                </tr>
              ); })}
            </tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale ({rotte.length === 1 ? "un mese" : `${rotte.length} mesi`})</td><td className="text-right font-mono">{n(Math.round(totV.sanz))}</td><td className="text-right font-mono">{tot.giorni}</td><td className="text-right font-mono">{n(tot.rotte)}</td>
              <td className="text-right font-mono">{n(rotte.filter(divisioneNota).reduce((s, r) => s + r.elettriche, 0))}</td><td className="text-right font-mono">{n(rotte.filter(divisioneNota).reduce((s, r) => s + r.senzaTarga, 0))}</td>
              <td className="text-right font-mono">{n(totV.aff)}</td><td className="text-right font-mono">{pct(totV.cons, totV.aff)}</td><td className="text-right font-mono">{pct(totV.rf, totV.rf + totV.rn)}</td>
            </tr></tfoot>
          </table>
        </section>
      )}

      <section id="furgoni" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Con che furgone è uscita ogni rotta<Guida cosa="Fino a che giorno il sito sa con che furgone è uscito ogni palmare." da="Il «GLS Log Giornaliero» del deposito, foglio LOG_GIORNALIERO." come="Si salvano solo giorno, codice del palmare e targa. Elettrico o no lo dice la scheda del mezzo." perche={costi ? "Il gasolio si divide solo sulle rotte normali e l'elettricità solo su quelle elettriche." : "Un giro si confronta solo con quelli fatti con lo stesso tipo di mezzo."} /></h2>
        <p className="mb-3 text-sm">{log.righe ? <>Il sito ha il furgone di <b>{n(log.righe)}</b> uscite, dal <b>{it(log.dal)}</b> al <b>{it(log.al)}</b>.{log.dal && mesi.length && log.dal.slice(0, 7) > mesi[0] ? ` Di prima non so quante rotte sono elettriche.` : ""}</> : "Manca il log dei furgoni: non so quante rotte sono elettriche."}</p>
        {zonaQui ? <CaricaLog finoAl={log.al} /> : puoFile && <p className="text-sm text-ink-muted">Il «GLS Log Giornaliero» si carica in <Link className="text-brand underline" href="/gls/file#carica">Carica i file GLS</Link>.</p>}
      </section>

      <Esplodi id="file" titolo="Mandati caricati" riassunto={`${okFile.length} salvati${koFile.length ? `, ${koFile.length} fermati dai controlli` : ""}`}>
        <div className="overflow-x-auto px-4 pb-4 md:px-5">
          <p className="mb-2 flex items-center text-xs text-ink-muted">Anche quelli che i controlli hanno fermato.<Guida cosa="L'elenco dei mandati caricati, con il periodo, chi li ha caricati e com'è andata." da="Il registro dei caricamenti dei mandati." come="Un file fermato dai controlli non ha scritto nessun dato: nel dettaglio c'è quale controllo non è passato." perche="Per sapere da quale file viene ogni giorno e perché un file non è entrato." /></p>
          {file.length === 0 ? <p className="text-sm text-ink-muted">Ancora nessun mandato: si carica in Carica i file GLS.</p> : (
            <table className="table-base text-sm" data-tabella-intera>
              <thead><tr><th>File</th><th>Periodo</th><th>Com&apos;è andata</th><th>Caricato</th><th>Dettaglio</th></tr></thead>
              <tbody>{file.map((f) => (
                <tr key={f.id}><td className="font-mono text-xs">{f.nomeFile}</td><td className="whitespace-nowrap">{f.periodoDal ? `${it(f.periodoDal)} – ${it(f.periodoAl)}` : "—"}</td>
                  <td>{f.esito === "OK" ? <span className="badge-ok">salvato</span> : <span className="badge-danger">non salvato</span>}</td>
                  <td className="whitespace-nowrap text-xs">{quando(f.caricatoIl)}<span className="block text-ink-muted">{f.caricatoDa ?? ""}</span></td><td className="text-xs">{f.dettaglio}</td></tr>
              ))}</tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td><td colSpan={4}>{file.length} file: {okFile.length} salvati, {koFile.length} non salvati</td></tr></tfoot>
            </table>
          )}
        </div>
      </Esplodi>
    </div>
  );
}
