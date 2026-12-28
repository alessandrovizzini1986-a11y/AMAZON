import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
import { amazonTenuto, type MeseAvanti } from "@/lib/riunione";
import { aMese, meseScritto } from "@/lib/mesi";
import { chiMancaBase, confronto, fraseMese, NOMI_TIPI, num, pctBreve } from "./sintesiRotte";

const giornoBreve = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "numeric", timeZone: "UTC" });

/** Rotte e giorno più pieno, mese per mese, per la station scelta (titolare 28/12/2026). Nessun conto nuovo: sono i mesi di «Numeri per la riunione». */
export async function RotteDelMese({ ds }: { ds: string | null }) {
  const a = await amazonTenuto().catch((e) => { console.error("[rotte previste] rotte del mese", e); return null; });
  if (!a) return <section id="rotte-mese" className="card p-4 text-sm text-warn md:p-5">Le rotte mese per mese adesso non si leggono: ricarica la pagina.</section>;
  const d = ds ? a.perDs[ds] : a.tutte, chi = ds ?? "tutte le station insieme", buono = (m: MeseAvanti) => m.rotte.ora !== null && m.giorniSenza <= 1;
  const mesi = d.avanti, prossimo = mesi[1], manca = chiMancaBase(prossimo.base.nuovi), an = Number(prossimo.chiave.slice(0, 4)) - 1, stessoMese = meseScritto(`${an}${prossimo.chiave.slice(4)}`);
  const righeDs = DS_FATTURATO.map((s) => ({ s, m: a.perDs[s].avanti[1] }));
  return (
    <section id="rotte-mese" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="mb-1 text-[19px] font-semibold">Quante rotte faremo, {chi}<Guida
        cosa="Le rotte di questo mese e dei due dopo, e il giorno più pieno: quante rotte escono insieme, cioè quanti furgoni servono."
        da="L'ultimo file di Amazon con le rotte previste. Per i giorni già passati, le rotte fatte. Un anno fa: le fatture."
        come="Si sommano i giorni del mese. Questa settimana e la prossima sono corrette con l'errore solito di Amazon. I ritiri SWA, che Amazon scrive solo per due settimane, dopo vengono da un anno fa. Per più station il giorno più pieno è la somma di quelli di ognuna."
        perche="Le rotte in tutto dicono quante persone servono, il giorno più pieno quanti furgoni." /></h2>
      <p className="mb-3 text-[17px]">{fraseMese(prossimo, ds)}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {mesi.map((m, i) => { const monco = m.senza.length > 0, r = monco ? null : confronto(m.rotte.ora, m.rotte.annoFa), x = monco ? null : confronto(m.massime.ora, m.massime.annoFa); return (
          <div key={m.chiave} className={`min-w-0 rounded-control border bg-surface p-3 ${i === 1 ? "border-brand" : "border-line"}`}>
            <p className="text-sm text-ink-muted">{meseScritto(m.chiave)}{i === 0 ? ", mese intero" : ""}</p>
            {buono(m) ? <>
              <p className="text-[26px] font-semibold leading-tight">{num(m.rotte.ora)} <span className="text-sm font-normal">rotte</span></p>
              {m.perTipo && <p className="text-xs text-ink-muted">{NOMI_TIPI.filter(([t]) => m.perTipo![t] > 0).map(([t, n]) => `${n} ${num(m.perTipo![t])}`).join(" · ")}</p>}
              {monco && <p className="text-xs text-warn">Il numero è basso: per qualche giorno già passato mancano le rotte fatte{ds ? "" : ` di ${m.senza.join(", ")}`}.</p>}
              {r && <p className="text-xs">Un anno fa {num(m.rotte.annoFa)}: {r}</p>}
              <p className="mt-2 text-[20px] font-semibold leading-tight">{num(m.massime.ora)} <span className="text-sm font-normal">nel giorno più pieno{m.massime.giorno ? `, ${giornoBreve(m.massime.giorno)}` : ""}</span></p>
              {x && <p className="text-xs">Un anno fa {num(m.massime.annoFa)}: {x}</p>}
            </> : <><p className="text-[26px] font-semibold leading-tight">—</p><p className="text-xs text-warn">Amazon non ha ancora dato {m.giorniSenza} giorni di questo mese.</p></>}
          </div>); })}
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {!ds && <Esplodi dentro id="rotte-station" titolo={`${meseScritto(prossimo.chiave)}, station per station`} riassunto="Rotte, giorno più pieno e un anno fa">
          <div className="overflow-x-auto"><table className="table-base text-sm" data-tabella="larga">
            <thead><tr><th>Station</th>{NOMI_TIPI.map(([t, n]) => <th key={t} className="text-right">{n}</th>)}<ThSpiegato className="text-right" cosa="Le tre categorie sommate.">Rotte</ThSpiegato><ThSpiegato className="text-right" cosa="Rotte fatte nello stesso mese di un anno fa." da="Le fatture Amazon.">Un anno fa</ThSpiegato><ThSpiegato className="text-right" cosa="Rotte che escono insieme nel giorno con più rotte: i furgoni che servono." come="Next senza cargo bike, più SWA/Micro, più il giro Same day più grande.">Giorno più pieno</ThSpiegato><th className="text-right">Un anno fa</th></tr></thead>
            <tbody>{righeDs.map(({ s, m }) => <tr key={s}><td><Link className="font-mono text-brand underline" href={`/fatture-amazon/forecast?ds=${s}#rotte-mese`}>{s}</Link></td>{NOMI_TIPI.map(([t]) => <td key={t} className="text-right font-mono">{num(m.perTipo?.[t] ?? null)}</td>)}<td className="text-right font-mono font-semibold">{num(m.rotte.ora)}</td><td className="text-right font-mono">{num(m.rotte.annoFa)}</td><td className="text-right font-mono font-semibold">{num(m.massime.ora)}</td><td className="text-right font-mono">{num(m.massime.annoFa)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td>{NOMI_TIPI.map(([t]) => <td key={t} className="text-right font-mono">{num(prossimo.perTipo?.[t] ?? null)}</td>)}<td className="text-right font-mono">{num(prossimo.rotte.ora)}</td><td className="text-right font-mono">{num(prossimo.rotte.annoFa)}</td><td className="text-right font-mono">{num(prossimo.massime.ora)}</td><td className="text-right font-mono">{num(prossimo.massime.annoFa)}</td></tr></tfoot>
          </table></div>
          <p className="mt-1 text-xs text-ink-muted">I totali di ogni station sono arrotondati da soli: la somma può differire di una rotta.</p>
          <ScaricaExcel file={`rotte_${prossimo.chiave}`} colonne={["Station", ...NOMI_TIPI.map(([, n]) => n), "Rotte", "Rotte un anno fa", "Giorno più pieno", "Giorno più pieno un anno fa"]} righe={righeDs.map(({ s, m }) => [s, ...NOMI_TIPI.map(([t]) => m.perTipo?.[t] ?? null), m.rotte.ora, m.rotte.annoFa, m.massime.ora, m.massime.annoFa])} totale={["Totale", ...NOMI_TIPI.map(([t]) => prossimo.perTipo?.[t] ?? null), prossimo.rotte.ora, prossimo.rotte.annoFa, prossimo.massime.ora, prossimo.massime.annoFa]} />
        </Esplodi>}
        <Esplodi dentro id="come-rotte" titolo="Da dove viene questa previsione" riassunto={prossimo.base.rotte !== null ? <>Amazon e il sito: {num(prossimo.rotte.ora)} rotte {aMese(prossimo.chiave)}. Guardando solo il {an}: {num(prossimo.base.rotte)}</> : "Dalle rotte previste da Amazon, giorno per giorno"}>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
            <li><b>Dove Amazon ha dato le rotte, comandano quelle.</b> Il sito somma i giorni del mese presi dall&apos;ultimo file caricato.</li>
            <li><b>Il {an} serve da controllo.</b> A {stessoMese} {ds ? `${ds} ha` : "abbiamo"} fatto {num(prossimo.rotte.annoFa)} rotte. Il sito guarda quante rotte in più o in meno {ds ? "fa" : "facciamo"} nelle ultime otto settimane rispetto a un anno fa, e applica la stessa differenza.
              {prossimo.base.rotte !== null ? <> Risultato: <b>{num(prossimo.base.rotte)} rotte</b>{prossimo.base.massima !== null ? <> e <b>{num(prossimo.base.massima)}</b> nel giorno più pieno</> : null}, contro {num(prossimo.rotte.ora)} e {num(prossimo.massime.ora)}.</> : <> Per questo mese il conto non si può fare: manca un anno fa.</>}
              {manca && prossimo.base.rotte !== null ? <> {manca}</> : null}</li>
            {prossimo.base.fattori && prossimo.base.rotte !== null && <li>Il conto, tipo per tipo: {NOMI_TIPI.filter(([t]) => prossimo.base.annoFa[t] && prossimo.base.fattori![t]).map(([t, n]) => `${n} ${num(prossimo.base.annoFa[t])} × ${prossimo.base.fattori![t]!.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" })}`).join(" · ")}.</li>}
            <li>{d.prova.errore !== null ? <>Quanto sbaglia il conto dal solo anno prima: in media {pctBreve(d.prova.errore)}, provato su {d.prova.mesi} mesi già chiusi. Per questo è un controllo e non la risposta.</> : <>Quanto sbaglia il conto dal solo anno prima non lo so ancora: {ds ? `${ds} ha` : "ci sono"} pochi mesi da provare.</>}</li>
          </ol>
          <p className="mt-2 text-sm">Settimana per settimana: <Link className="text-brand underline" href="/fatture-amazon/forecast/storico#furgoni">Quanto sono giuste le rotte previste</Link>.</p>
        </Esplodi>
      </div>
    </section>
  );
}
