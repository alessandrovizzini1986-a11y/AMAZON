import Link from "next/link";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ColonnePezzi, ScaricaExcel, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { cosaDice, FAMIGLIE, tondo } from "@/domain/gls/penali";
import type { DatiPenali, GiornoDaChiudere } from "@/lib/gls/penali";
import { etichettaMese, meseScritto } from "@/lib/mesi";
import { fraseAttese, fraseContestare, fraseGrandi, risposta } from "./sintesi";

const n = (x: number, d = 0) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const it = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}/${g.slice(0, 4)}`;
const euro = (x: number) => n(x, Number.isInteger(x) ? 0 : 2);

/** Le penali di GLS: quanto costano in media ogni giorno, quali non tornano con i nostri file, e una per una con il giorno vero (titolare 26/12/2026). */
export function Penali({ d, chiudere, oggi, dettaglio }: { d: DatiPenali | null; chiudere: GiornoDaChiudere[] | null; oggi: string; /** penali una per una, palmari e contestazione: il titolare e chi ha il ruolo «Penali GLS» */ dettaglio: boolean }) {
  if (!d) return <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">In questo momento non riesco a leggere le penali: ricarica la pagina.</p>;
  if (!d.pezzi.length) return null;
  const s = d.stima, r = risposta(s), una = d.pezzi.filter((p) => p.famiglia !== "mese"), grandi = d.pezzi.filter((p) => p.famiglia === "mese"), somma = (xs: { euro: number }[]) => xs.reduce((a, x) => a + x.euro, 0);
  const pesanti = fraseGrandi(grandi, somma(una), d.pezzi.map((p) => p.mandato)), giuste = s ? s.mesi.map((m) => ({ ...m, attese: tondo(m.attese) })) : [];
  const pal = new Map<number, { quante: number; euro: number }>();
  for (const p of una) if (p.traccia?.pda) { const x = pal.get(p.traccia.pda) ?? { quante: 0, euro: 0 }; x.quante++; x.euro += p.euro; pal.set(p.traccia.pda, x); }
  const palmari = [...pal].map(([pda, x]) => ({ pda, ...x })).sort((a, b) => b.quante - a.quante || b.euro - a.euro);
  return (
    <>
      <section id="stima" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Quanto ci costano ogni giorno?<Guida cosa="Quanto costano in media le penali piccole di GLS in un giorno di lavoro, e quante devono ancora arrivare." da="Le sanzioni dei mandati e le stampe di ogni giorno di consegne e ritiri." come={`Penali dei mesi già arrivati per intero, divise per i giorni lavorati da lunedì a venerdì. Il mese di ogni penale è quello in cui è successa, non quello del mandato.${s ? ` Provata su ogni mese senza usarlo, la stima ha sbagliato in media di ${n(tondo(s.errore))} € al mese.` : ""}`} perche="GLS le scrive nel mandato anche due mesi dopo: così sai prima quanto aspettarti." /></h2>
        <p className="text-[26px] font-bold leading-tight">{r.grande}</p>
        <p className="mt-1 text-sm">{r.frase}</p>
        {s && <>
          <p className="mt-1 text-sm">{fraseAttese(s)}</p>
          {pesanti && <p className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm text-warn"><b>Fuori dal conto ci sono le due più pesanti</b>: la resa mancata e l&apos;arretrato del lunedì. {pesanti} Dai file non si calcolano: il conto non torna con quello che GLS ha chiesto.</p>}
          <div className="mt-4"><ColonnePezzi altezza={190} formato="euro" descrizione="Penali piccole di GLS per mese in cui sono successe: già nel mandato e ancora da arrivare." serie={[{ nome: "Già nel mandato", colore: COLORI.blu }, { nome: "Da arrivare (stima)", colore: COLORI.grigio }]}
            periodi={s.mesi.map((m) => ({ chiave: m.mese, etichetta: etichettaMese(m.mese).slice(0, 3), nome: etichettaMese(m.mese), parti: [Math.round(m.certe), tondo(m.attese)], pieno: m.attese < 1, nota: "non sono ancora arrivate tutte" }))} />
            <VediNumeri file="Penali GLS mese per mese" colonne={["Mese in cui sono successe", "Già nel mandato", "Da arrivare (stima)", "In tutto"]} formati={[null, "euro", "euro", "euro"]} righe={giuste.map((m) => [etichettaMese(m.mese), m.certe, m.attese, m.certe + m.attese])} totale={["Totale", giuste.reduce((a, m) => a + m.certe, 0), giuste.reduce((a, m) => a + m.attese, 0), giuste.reduce((a, m) => a + m.certe + m.attese, 0)]} /></div>
          <div className="mt-3"><Esplodi dentro id="motivi" titolo="Per che cosa" riassunto={`La prima: ${s.famiglie[0].nome.toLowerCase()}, ${n(s.famiglie[0].euro)} € nel periodo.`}>
            <table className="table-base text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:px-1.5 max-sm:[&_th]:text-[11px]" data-tabella="larga" data-tabella-intera>
              <thead><tr><th>Motivo</th><ThSpiegato className="text-right" cosa="Quante ne ha scritte GLS in tutti i mandati caricati." da="Mandati GLS.">Quante</ThSpiegato><th className="text-right">Euro</th><ThSpiegato className="text-right" cosa="Quanto costa in media in un giorno di lavoro." come="Euro dei mesi già arrivati per intero ÷ giorni lavorati da lunedì a venerdì.">€ al giorno</ThSpiegato></tr></thead>
              <tbody>{s.famiglie.map((f) => <tr key={f.id}><td>{f.nome}</td><td className="text-right font-mono">{f.quante}</td><td className="text-right font-mono">{n(f.euro)}</td><td className="text-right font-mono">{n(f.alGiorno, 1)}</td></tr>)}</tbody>
              <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{una.length}</td><td className="text-right font-mono">{n(somma(una))}</td><td className="text-right font-mono">{n(s.alGiorno, 1)}</td></tr></tfoot>
            </table>
          </Esplodi></div>
        </>}
      </section>

      {d.guardare.length > 0 && (
        <section id="non-tornano" className="card scroll-mt-28 p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">{d.guardare.length === 1 ? "Una penale non torna" : `${d.guardare.length} penali non tornano`} con i nostri file<Guida cosa="Le penali in cui le stampe di GLS dicono una cosa diversa dalla sanzione." da="Mandati GLS, stampe di consegne e ritiri." come="Ritiro multato come non fatto, ma fatto al primo passaggio. Reso multato su una spedizione mai consegnata. Lo stesso numero due volte. Express 12: entro 5 minuti dalle 12 non si paga, fino a 30 minuti sono 15 €, dopo 30 €." perche="Per contestarle: con GLS c'è tempo 30 giorni, con raccomandata o PEC." /></h2>
          <p className="text-sm font-semibold">{fraseContestare(d.guardare, oggi)}</p>
          <p className="mb-3 mt-1 text-sm">Guardale prima di contestarle: un ritiro può risultare fatto sul palmare e non esserlo.</p>
          {dettaglio && <p className="mb-3"><Link className="btn-primary" href="/costi/gls/mandati/contesta">Contestale: prove, testo e pacchetto per la PEC</Link></p>}
          <div className="overflow-x-auto"><table className="table-base text-sm" data-tabella-intera>
            <thead><tr><ThSpiegato cosa="Il mandato in cui GLS l'ha scritta.">Mandato</ThSpiegato><ThSpiegato cosa="Sigla della sede e numero della spedizione o del ritiro, come nella nota del mandato.">Numero</ThSpiegato><th>Penale</th><ThSpiegato cosa="Perché non torna." da="Stampe di consegne e ritiri.">Cosa dicono i file</ThSpiegato><ThSpiegato cosa="Fino a quando si può contestare." come="30 giorni dalla fine del mese del mandato (contratto, art. 16).">Entro il</ThSpiegato><ThSpiegato className="text-right" cosa="Quanto GLS ha messo in più, se hanno ragione i file.">In più €</ThSpiegato></tr></thead>
            <tbody>{d.guardare.map((x, i) => <tr key={i}><td className="whitespace-nowrap">{etichettaMese(x.mandato)}</td><td className="whitespace-nowrap font-mono text-xs">{x.chiave}</td><td>{FAMIGLIE[x.famiglia].nome}</td><td>{x.perche}</td><td className="whitespace-nowrap">{x.entro >= oggi ? it(x.entro) : <span className="text-ink-muted">passato</span>}</td><td className="text-right font-mono">{euro(x.diff)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td colSpan={5}>Totale</td><td className="text-right font-mono">{n(d.guardare.reduce((a, x) => a + x.diff, 0))}</td></tr></tfoot>
          </table></div>
        </section>
      )}

      {dettaglio && chiudere && chiudere.length > 0 && (
        <Esplodi id="ritiri" titolo="I ritiri da chiudere bene, giorno per giorno" riassunto={`Il ${it(chiudere[0].data)}: ${n(chiudere[0].nonFatti)} non fatti, ${n(chiudere[0].senzaEsito)} rimasti senza esito.`}>
          <p className="mb-2 text-sm">Per ogni ritiro non fatto serve la prova del passaggio firmata: se manca sono 25 €. Un ritiro dimenticato ne costa 100.<Guida cosa="I ritiri non fatti degli ultimi dieci giorni, e quelli chiusi male." da="Stampa Ritiri del Giorno." come="Senza esito = nessuno l'ha chiuso sul palmare. Senza motivo = chiuso con «nessuna giustificazione»." perche="Le penali sui ritiri nascono qui, quasi sempre da «niente da ritirare» senza la prova firmata. Quale verrà multato non si può sapere: capita a circa uno su 600." /></p>
          <table className="table-base text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:px-1.5 max-sm:[&_th]:text-[11px]" data-tabella="larga" data-tabella-intera>
            <thead><tr><th>Giorno</th><th className="text-right">Ritiri</th><th className="text-right">Non fatti</th><th className="text-right">Senza esito</th><th className="text-right">Senza motivo</th></tr></thead>
            <tbody>{chiudere.map((g) => <tr key={g.data}><td>{it(g.data)}</td><td className="text-right font-mono">{n(g.ritiri)}</td><td className="text-right font-mono">{n(g.nonFatti)}</td><td className="text-right font-mono">{n(g.senzaEsito)}</td><td className="text-right font-mono">{n(g.senzaMotivo)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td>{(["ritiri", "nonFatti", "senzaEsito", "senzaMotivo"] as const).map((k) => <td key={k} className="text-right font-mono">{n(chiudere.reduce((a, g) => a + g[k], 0))}</td>)}</tr></tfoot>
          </table>
        </Esplodi>
      )}

      {dettaglio && <Esplodi id="una-per-una" titolo="Ogni penale, con il giorno vero" riassunto={`${una.length} penali. Di ${d.trovati} su ${d.cercati} ho trovato il giorno nei file.`}>
        <p className="mb-2 text-sm">Nel mandato hanno tutte la data del primo del mese. Il giorno vero viene dal numero della spedizione o del ritiro, cercato nelle stampe di ogni giorno. Una riga del mandato può valere due penali: qui sono {una.length}, in {d.righe - grandi.length} righe.<Guida cosa="Tutte le penali piccole, una per una, dal giorno più recente." da="Sanzioni dei mandati, stampe di consegne e ritiri." come="Il numero nella nota del mandato si cerca nelle stampe dei tre mesi prima." perche="Per sapere cosa è successo davvero, e con quale palmare." /></p>
        <p className="mb-2"><ScaricaExcel file="Penali GLS una per una" colonne={["Giorno", "Mandato", "Penale", "Numero", "Palmare", "Zona", "Cosa dicono i file", "Euro"]} formati={[null, null, null, null, null, null, null, "euro2"]}
          righe={una.map((p) => [p.traccia ? it(p.traccia.giorno) : "—", etichettaMese(p.mandato), FAMIGLIE[p.famiglia].nome, p.chiave ?? "—", p.traccia?.pda ? String(p.traccia.pda) : "—", p.traccia?.zona ?? "—", cosaDice(p), p.euro])} totale={["Totale", "", "", "", "", "", "", somma(una)]} /></p>
        <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Il giorno in cui è successo. Se non lo trovo nei file c'è il mese più probabile." da="Stampe di consegne e ritiri.">Giorno</ThSpiegato><th>Penale</th>
            <ThSpiegato cosa="Il palmare per le consegne, la zona per i ritiri.">Palmare o zona</ThSpiegato><th>Cosa dicono i file</th><th className="text-right">Euro</th>
          </tr></thead>
          <tbody>{una.map((p, i) => <tr key={i}><td className="whitespace-nowrap">{p.traccia ? it(p.traccia.giorno) : <span className="text-ink-muted">{meseScritto(p.mese)}?</span>}</td><td>{FAMIGLIE[p.famiglia].nome}<span className="block font-mono text-xs text-ink-muted">{p.chiave ?? "numero tagliato"} · mandato di {meseScritto(p.mandato)}</span></td><td className="font-mono">{p.traccia ? p.traccia.pda ?? p.traccia.zona ?? "—" : "—"}</td><td>{cosaDice(p)}</td><td className="text-right font-mono">{euro(p.euro)}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td colSpan={4}>Totale</td><td className="text-right font-mono">{n(somma(una))}</td></tr></tfoot>
        </table></div>
      </Esplodi>}

      {dettaglio && palmari.length > 0 && (
        <Esplodi id="palmari" titolo="Su quali palmari capitano" riassunto={`Il ${palmari[0].pda}: ${palmari[0].quante} penali. Sono solo quelle delle consegne: i ritiri nel file hanno la zona.`}>
          <p className="mb-2 text-sm">Il palmare è il codice, non una persona.<Guida cosa="Le penali sulle consegne, raggruppate per palmare." da="Mandati e stampa delle consegne." come="Il palmare che aveva la spedizione il primo giorno." perche="Per vedere se si concentrano su pochi giri." /></p>
          <table className="table-base text-sm max-sm:[&_td]:px-1.5 max-sm:[&_th]:whitespace-normal max-sm:[&_th]:px-1.5 max-sm:[&_th]:text-[11px]" data-tabella="larga">
            <thead><tr><th>Palmare</th><th className="text-right">Penali</th><th className="text-right">Euro</th></tr></thead>
            <tbody>{palmari.map((p) => <tr key={p.pda}><td className="font-mono">{p.pda}</td><td className="text-right font-mono">{p.quante}</td><td className="text-right font-mono">{n(p.euro)}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{palmari.reduce((a, p) => a + p.quante, 0)}</td><td className="text-right font-mono">{n(somma(palmari))}</td></tr></tfoot>
          </table>
        </Esplodi>
      )}
    </>
  );
}
