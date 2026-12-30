import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { SelettoreMese } from "@/components/SelettoreMese";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ColonneAffiancate, LineeSerie, ScaricaExcel, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { NOME_GRUPPO, gruppiSommati, riepilogo, type RigaGiorno, type RigaGruppo } from "@/domain/gls/controllo";
import { lunga } from "@/domain/gls/fileGls";
import type { Conto, Offerta, Ritmo } from "@/domain/gls/offerta";
import { aMese, meseScritto } from "@/lib/mesi";
import { euro, fraseMese, fraseProduttivita, n, pc } from "./sintesi";

export type Periodo = "giorno" | "settimana" | "mese";
const GIORNO: Record<string, string> = { lun: "lunedì", mar: "martedì", mer: "mercoledì", gio: "giovedì", ven: "venerdì", sab: "sabato", dom: "domenica" };
const corta = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const DA_MANDATO = "Il mandato di GLS, tutte le righe con il palmare: gli stessi numeri di «Com'è andata GLS».";

function Numero({ nome, valore, sotto, evidenza }: { nome: string; valore: string; sotto: string; evidenza?: boolean }) {
  return <div className={`flex flex-col rounded-control border p-3 ${evidenza ? "border-brand bg-brand-light" : "border-line bg-surface-raised"}`}><dt className="text-[13px] font-semibold text-ink-muted">{nome}</dt><dd className="mt-1 text-[24px] font-bold leading-tight tabular-nums">{valore}</dd><dd className="mt-1 text-[13px] leading-snug text-ink-muted">{sotto}</dd></div>;
}

/** Il controllo di ogni giorno: affidato, consegnato, ritiri e rotte, contro la produttività messa nella tariffa, e mezzo per mezzo. */
export function ComeVa({ mese, periodo, righe, delMese, gruppi, offerta, perRotta: tariffa, finale, fase, ritmo, conto, chiuso, nonTornano }: {
  mese: string; periodo: Periodo;
  /** i giorni del periodo scelto e quelli di tutto il mese, solo con il mandato */
  righe: RigaGiorno[]; delMese: RigaGiorno[]; gruppi: Map<string, RigaGruppo[]>;
  /** le spedizioni per rotta messe nel prezzo: della proposta finale, o dell'offerta finché la proposta non c'è */
  perRotta: number | null; finale: boolean;
  offerta: Offerta | null; fase: number; ritmo: Ritmo; conto: Conto | null; chiuso: boolean; nonTornano: string[];
}) {
  const t = riepilogo(righe), ultimo = righe.at(-1);
  const inParole = periodo === "mese" ? aMese(mese) : periodo === "giorno" ? (ultimo ? `${GIORNO[ultimo.giorno]} ${corta(ultimo.data)}` : "quel giorno") : righe.length ? `nella settimana dal ${corta(righe[0].data)} al ${corta(ultimo!.data)}` : "in quella settimana";
  const mezzi = gruppiSommati(righe.map((g) => gruppi.get(g.data) ?? [])), nostri = mezzi.filter((g) => g.rotte > 0);
  const giorni = delMese.filter((g) => g.operativo), colonneMezzo = (["VAN", "CASSONATO", "SPONDA", "MOTRICE", "NON ABBINATO"] as const).filter((k) => delMese.some((g) => (gruppi.get(g.data) ?? []).some((x) => x.gruppo === k && x.rotte > 0)));
  const perMezzoGiorno = (g: RigaGiorno, k: string) => (gruppi.get(g.data) ?? []).find((x) => x.gruppo === k)?.affidatePerRotta ?? null;
  const totMezzo = gruppiSommati(delMese.map((g) => gruppi.get(g.data) ?? [])), m = riepilogo(delMese);
  const riga = (g: { rotte: number; affidate: number; consegnate: number; performance: number | null; ritiriAffidati: number; ritiriFatti: number; percRitiriFatti: number | null; affidatePerRotta: number | null }) => (
    <><td className="text-right">{n(g.rotte)}</td><td className="text-right">{n(g.affidate)}</td><td className="text-right">{n(g.consegnate)}</td><td className="text-right">{pc(g.performance)}</td><td className="text-right">{n(g.ritiriAffidati)}</td><td className="text-right">{n(g.ritiriFatti)}</td><td className="text-right">{pc(g.percRitiriFatti)}</td><td className="text-right font-semibold">{n(g.rotte ? g.affidatePerRotta : null, 1)}</td></>
  );
  const titoli = (prima: React.ReactNode) => (
    <tr>{prima}
      <ThSpiegato className="!text-right" cosa="Furgoni usciti." come="Una rotta = una riga con la giornata delle nostre società; le motrici di terzi non contano." da={DA_MANDATO}>Rotte</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Spedizioni affidate, senza i ritiri." da={DA_MANDATO}>Affidate</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Spedizioni consegnate." come="Consegnate a mano più quelle lasciate al GLS Point." da={DA_MANDATO}>Consegnate</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Quante ne consegniamo." come="Consegnate ÷ affidate." da={DA_MANDATO}>% consegnata</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Ritiri che GLS ci ha dato da fare." come="Ritiri fatti più ritiri non fatti." da={DA_MANDATO}>Ritiri affidati</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Ritiri andati a buon fine." da={DA_MANDATO}>Ritiri fatti</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="Quanti ritiri riusciamo a fare." come="Ritiri fatti ÷ ritiri affidati." da={DA_MANDATO}>% ritirata</ThSpiegato>
      <ThSpiegato className="!text-right" cosa="La produttività: spedizioni affidate a ogni furgone che esce." come="Affidate ÷ rotte, sempre somma ÷ somma. È la misura usata nell'Excel dell'offerta." da={DA_MANDATO}>Per rotta</ThSpiegato>
    </tr>
  );

  return (
    <div className="flex flex-col gap-5" id="come-va">
      <div className="flex flex-wrap items-end gap-3">
        <SelettoreMese value={mese} href="/gls/tariffa" da="2026-01" mesiAvanti={0} ricorda={false} />
        <nav aria-label="Periodo" className="flex flex-wrap gap-2">
          {([["mese", "Tutto il mese"], ["settimana", "Ultima settimana"], ["giorno", "Ultimo giorno"]] as const).map(([k, v]) => <Link key={k} scroll={false} href={`/gls/tariffa?mese=${mese}&periodo=${k}`} aria-current={periodo === k ? "true" : undefined} className={`flex h-11 items-center rounded-full border px-4 text-sm font-medium ${periodo === k ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised hover:border-brand"}`}>{v}</Link>)}
        </nav>
      </div>

      <section className="card flex flex-col gap-4 p-4 md:p-5">
        <div>
          <h2 className="text-[19px] font-semibold">Siamo produttivi quanto dice la tariffa?<Guida cosa="Affidato, consegnato, ritiri e rotte del periodo scelto, e la produttività contro quella della tariffa." da={`${DA_MANDATO} La produttività della tariffa viene dall'Excel ${finale ? "della proposta finale" : "dell'offerta"}.`} come="Le percentuali e le medie sono sempre somma ÷ somma. Un giorno senza mandato manca: non vale zero." perche="Il prezzo regge se ogni furgone porta almeno le spedizioni messe nel conto." /></h2>
          <p className="mt-1">{fraseProduttivita(t.affidatePerRotta, tariffa, inParole)}</p>
          {ultimo && <p className="text-sm text-ink-muted">Mandati fino al {lunga(ultimo.data)}.</p>}
        </div>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Numero nome="Per rotta" valore={n(t.affidatePerRotta, 1)} sotto={tariffa === null ? "spedizioni affidate" : `la tariffa ne conta ${n(tariffa, 1)}`} evidenza />
          <Numero nome="Affidate" valore={righe.length ? n(t.affidate) : "—"} sotto="spedizioni da consegnare" />
          <Numero nome="Consegnate" valore={righe.length ? n(t.consegnate) : "—"} sotto={`${pc(t.performance)} delle affidate`} />
          <Numero nome="Ritiri affidati" valore={righe.length ? n(t.ritiriAffidati) : "—"} sotto={`${n(t.ritiriPerRotta, 1)} per rotta`} />
          <Numero nome="Ritiri fatti" valore={righe.length ? n(t.ritiriFatti) : "—"} sotto={`${pc(t.percRitiriFatti)} degli affidati`} />
          <Numero nome="Rotte" valore={righe.length ? n(t.rotte) : "—"} sotto={`in ${n(t.giorniOperativi)} ${t.giorniOperativi === 1 ? "giorno" : "giorni"} di lavoro`} />
        </dl>
      </section>

      <section className="card scroll-mt-28 p-4 md:p-5" id="mezzi">
        <h2 className="text-[19px] font-semibold">Mezzo per mezzo<Guida cosa="Gli stessi numeri divisi per il tipo di mezzo uscito." da="Il mandato per i volumi, il log giornaliero per la targa di ogni palmare, la scheda del mezzo per il tipo." come="Palmare → targa del log → tipo del mezzo. Van = furgoni ed elettrici. Senza targa o senza tipo la rotta va in «Non abbinato»: il tipo non si indovina. I terzi hanno spedizioni ma non sono rotte nostre." perche="Una sponda porta molte meno spedizioni di un furgone: la media da sola non lo dice." /></h2>
        {!mezzi.length ? <p className="mt-2 text-sm text-ink-muted">Non ci sono ancora mandati in questo periodo.</p> : (
          <>
            {nostri.length > 0 && <div className="mt-3"><ColonneAffiancate descrizione="Spedizioni affidate e consegnate per rotta, per tipo di mezzo" serie={[{ nome: "Affidate per rotta", colore: COLORI.blu }, { nome: "Consegnate per rotta", colore: COLORI.acqua }]} periodi={nostri.map((g) => ({ chiave: g.gruppo, etichetta: NOME_GRUPPO[g.gruppo], nome: NOME_GRUPPO[g.gruppo], valori: [Math.round(g.affidate / g.rotte), Math.round(g.consegnate / g.rotte)] }))} /></div>}
            <div className="mt-4 overflow-x-auto">
              <table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella="larga" data-tabella-intera>
                <thead>{titoli(<th scope="col">Mezzo</th>)}</thead>
                <tbody>{mezzi.map((g) => <tr key={g.gruppo}><td className="font-semibold">{NOME_GRUPPO[g.gruppo]}</td>{riga(g)}</tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td>{riga(t)}</tr></tfoot>
              </table>
            </div>
            {nonTornano.length > 0 && <p role="alert" className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">La somma dei mezzi non è uguale al mandato in {nonTornano.map(corta).join(", ")}.</p>}
          </>
        )}
      </section>

      {offerta && (
        <section className="card scroll-mt-28 p-4 md:p-5" id="mese-tariffa">
          <h2 className="text-[19px] font-semibold">Con {finale ? "l'offerta di prima" : "la tariffa nuova"}, {meseScritto(mese)} starebbe in piedi?<Guida cosa="Le spedizioni del mese messe sotto il prezzo dell'offerta." da="I mandati del mese e l'Excel dell'offerta, foglio BREAK EVEN." come={`Incasso = spedizioni × prezzo della fase ${offerta.fasi[fase]}, almeno il minimo garantito. Costi = costi fissi della fase, più il costo delle spedizioni che i nostri autisti non riescono a portare. Se il mese non è finito, per i giorni che mancano vale la previsione di GLS; dove non c'è, la media dei giorni già fatti.`} perche="Dice subito se un mese vero regge il prezzo che chiediamo." /></h2>
          <p className="mt-1">{fraseMese(mese, ritmo, conto, chiuso)}</p>
          <p className="text-sm text-ink-muted">È una stima con i costi del piano, non il conto vero di quel mese. Le penali sono fuori.{finale && <> I prezzi sono quelli dell&apos;offerta di prima, non della <a className="font-semibold text-brand underline" href="/gls/tariffa/proposta">proposta finale</a>.</>}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Numero nome={chiuso ? "Spedizioni del mese" : "Spedizioni a fine mese"} valore={chiuso ? n(ritmo.affidate) : ritmo.stima === null ? "—" : `≈ ${n(ritmo.stima)}`} sotto={chiuso ? "mandati completi" : `finora ${n(ritmo.affidate)}; ${ritmo.mancano === 1 ? "manca un giorno" : `mancano ${n(ritmo.mancano)} giorni`}`} evidenza />
            <Numero nome="Punto di pareggio" valore={n(offerta.pareggio.spedizioni[fase])} sotto="sotto queste spedizioni si perde" />
            <Numero nome="Minimo garantito" valore={n(offerta.minimo.spedizioni[fase])} sotto="GLS ne paga almeno queste" />
            <Numero nome={conto && conto.resta < 0 ? "Mancherebbero" : "Resterebbero"} valore={conto ? `≈ ${euro(Math.round(Math.abs(conto.resta) / 100) * 100)}` : "—"} sotto={`a ${n(offerta.prezzo.spedizione[fase], 2)} € per spedizione`} />
          </dl>
        </section>
      )}

      <section className="card scroll-mt-28 p-4 md:p-5" id="andamento">
        <h2 className="text-[19px] font-semibold">Giorno per giorno, {meseScritto(mese)}<Guida cosa="Le spedizioni affidate a ogni rotta, un giorno alla volta, contro la tariffa." da={DA_MANDATO} come="Affidate ÷ rotte del giorno. Solo i giorni in cui siamo usciti." perche="Un giorno sotto la linea è un giorno in cui il prezzo a spedizione rende meno." /></h2>
        <div className="mt-3"><LineeSerie descrizione={`Spedizioni affidate per rotta, giorno per giorno, ${meseScritto(mese)}`} formato="numero1" differenza={tariffa !== null} periodi={giorni.map((g, i) => ({ chiave: g.data, etichetta: corta(g.data), stretta: i % 4 === 0 ? corta(g.data) : "", nome: `${GIORNO[g.giorno]} ${corta(g.data)}`, nota: g.anomalo ? "poche rotte (sciopero?)" : undefined }))} serie={[{ nome: "Affidate per rotta", colore: COLORI.blu, valori: giorni.map((g) => g.volumi!.affidatePerRotta) }, ...(tariffa === null ? [] : [{ nome: "Messe nella tariffa", colore: COLORI.arancio, tratteggio: true, valori: giorni.map(() => tariffa) }])]} /></div>
        <div className="mt-4">
          <Esplodi dentro id="giorni" titolo="Tutti i giorni in tabella" riassunto={`${n(delMese.length)} giorni, dal più recente, con la produttività di ogni tipo di mezzo.`}>
            <div className="overflow-x-auto">
              <table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella="larga" data-tabella-intera>
                <thead>{titoli(<th scope="col">Giorno</th>)}</thead>
                <tbody>{[...delMese].reverse().map((g) => <tr key={g.data}><td className="whitespace-nowrap font-semibold">{g.giorno} {corta(g.data)}</td>{riga(g.volumi!)}</tr>)}</tbody>
                <tfoot><tr className="font-semibold"><td>Totale</td>{riga(m)}</tr></tfoot>
              </table>
            </div>
            <VediNumeri file={`GLS per rotta e mezzo ${mese}`} colonne={["Giorno", ...colonneMezzo.map((k) => NOME_GRUPPO[k]), "Tutti"]} formati={[null, ...colonneMezzo.map(() => "numero1" as const), "numero1"]} righe={giorni.map((g) => [corta(g.data), ...colonneMezzo.map((k) => perMezzoGiorno(g, k)), g.volumi!.affidatePerRotta])} totale={["Totale", ...colonneMezzo.map((k) => totMezzo.find((x) => x.gruppo === k)?.affidatePerRotta ?? null), m.affidatePerRotta]} nota="Spedizioni affidate per rotta, per tipo di mezzo." />
            <div className="mt-3"><ScaricaExcel testo="Scarica i volumi in Excel" file={`GLS volumi ${mese}`} colonne={["Giorno", "Rotte", "Affidate", "Consegnate", "% consegnata", "Ritiri affidati", "Ritiri fatti", "% ritirata", "Affidate per rotta"]} formati={[null, "numero", "numero", "numero", "pct", "numero", "numero", "pct", "numero1"]} righe={delMese.map((g) => [lunga(g.data), ...celle(g.volumi!)])} totale={["Totale", ...celle(m)]} /></div>
          </Esplodi>
        </div>
      </section>
    </div>
  );
}
const celle = (v: { rotte: number; affidate: number; consegnate: number; performance: number | null; ritiriAffidati: number; ritiriFatti: number; percRitiriFatti: number | null; affidatePerRotta: number | null }) => [v.rotte, v.affidate, v.consegnate, v.performance === null ? null : v.performance * 100, v.ritiriAffidati, v.ritiriFatti, v.percRitiriFatti === null ? null : v.percRitiriFatti * 100, v.rotte ? v.affidatePerRotta : null];
