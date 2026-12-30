import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ColonnePezzi, LineeSerie, ScaricaExcel } from "@/components/panoramica/Grafici";
import { fmt, type Formato } from "@/components/panoramica/formati";
import { COLORI } from "@/components/panoramica/colori";
import type { OffertaInUso } from "@/lib/gls/tariffa";
import type { ProvaSalvata } from "@/domain/gls/simulatorePersone";
import { MESI_NOMI } from "@/lib/mesi";
import { Prova } from "./Prova";
import { Simulatore } from "./Simulatore";
import { euro, n, pc } from "./sintesi";

type R = { nome: string; valori: (number | null)[]; f?: Formato; tot?: number | null; forte?: boolean };
/** Una tabella dell'Excel: le voci sulle righe, le fasi o i mesi sulle colonne. */
export function Tabella({ colonne, righe, totale, file }: { colonne: string[]; righe: R[]; totale?: string; file: string }) {
  const col = ["Voce", ...colonne, ...(totale ? [totale] : [])];
  return (
    <>
      <div className="overflow-x-auto"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella-intera data-tabella="larga">
        <thead><tr>{col.map((c, i) => <th key={c} scope="col" className={i ? "whitespace-nowrap !text-right" : ""}>{c}</th>)}</tr></thead>
        <tbody>{righe.map((r) => <tr key={r.nome} className={r.forte ? "font-semibold" : ""}><td className="min-w-[11rem]">{r.nome}</td>{r.valori.map((v, i) => <td key={i} className={`whitespace-nowrap text-right tabular-nums ${v !== null && v < 0 ? "text-danger" : ""}`}>{fmt(v, r.f ?? "euro")}</td>)}{totale && <td className="whitespace-nowrap text-right font-semibold tabular-nums">{fmt(r.tot ?? null, r.f ?? "euro")}</td>}</tr>)}</tbody>
      </table></div>
      <div className="mt-2"><ScaricaExcel file={file} colonne={col} righe={righe.map((r) => [r.nome, ...r.valori, ...(totale ? [r.tot ?? null] : [])])} /></div>
    </>
  );
}
const Frasi = ({ titolo, frasi }: { titolo: string; frasi: string[] }) => (frasi.length ? <div className="mt-4 rounded-control bg-surface-sunken p-3 text-sm"><p className="font-semibold">{titolo}</p><ol className="mt-1 list-decimal space-y-1 pl-5">{frasi.map((x) => <li key={x}>{x}</li>)}</ol></div> : null);
const somma = (x: number[]) => x.reduce((a, b) => a + b, 0);

/** L'Excel dell'offerta, letto e spiegato: ogni parte con il suo grafico, la tabella e le spiegazioni scritte nel file. */
export function OffertaVista({ x, prove }: { x: OffertaInUso; prove: { prove: ProvaSalvata[]; tolte: { id: string; nome: string }[] } }) {
  const o = x.offerta, fasi = o.fasi, mesi = MESI_NOMI.map((m) => m.slice(0, 3).toLowerCase());
  const fase = (i: number) => ({ chiave: fasi[i], etichetta: fasi[i], stretta: i % 2 === 0 ? fasi[i] : "", nome: `${fasi[i]}${o.periodi[i] ? ` · ${o.periodi[i]}` : ""}` });
  const oggi = o.oggi.mesi, da = `L'Excel «${x.nome}», foglio `;
  const grandi: [string, string, string][] = [
    ["A spedizione affidata", euro(o.prezzo.unicoSpedizione, 2), `media di 24 mesi; oggi GLS paga ${euro(o.oggi.perSpedizione, 2)}`],
    ["A rotta", euro(o.prezzo.unicoRotta, 0), `media di 24 mesi; oggi GLS paga ${euro(o.oggi.perRotta, 0)}`],
    ["Minimo garantito", n(o.minimo.spedizioni[0]), "spedizioni pagate ogni mese"],
    ["Resta in 24 mesi", euro(o.quarter.resta24, 0), "con il piano 2027–2028, prima delle penali"],
  ];
  return (
    <div className="flex flex-col gap-4" id="offerta">
      <section className="card flex flex-col gap-4 p-4 md:p-5">
        <div>
          <h2 className="text-[19px] font-semibold">Che prezzo chiediamo?<Guida cosa="I quattro numeri dell'offerta." da={`${da}OFFERTA e PIANO 2027.`} come="Il sito legge i valori scritti nel file: non rifà i conti." perche="Prima di una chiamata servono subito, senza aprire l'Excel." /></h2>
          <p className="mt-1">Si comincia da {euro(o.prezzo.spedizione[0], 2)} a spedizione e si scende a {euro(o.prezzo.spedizione[5], 2)}, man mano che escono autisti e mezzi. L&apos;esodo {o.esodo === "No" ? "non è nel prezzo: lo paga GLS a parte" : "è nel prezzo"}.</p>
          <p className="text-sm text-ink-muted">Numeri letti da «{x.nome}», caricato il {x.caricatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}. <a className="font-semibold text-brand underline" href={`/api/gls/tariffa/${x.fileId}`} download>Scarica l&apos;Excel</a></p>
          {x.nonLetta && <p role="alert" className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm">«{x.nonLetta}» è più nuovo, ma i numeri non si leggono. Aprilo con Excel, salvalo e caricalo di nuovo.</p>}
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{grandi.map(([a, b, c]) => <div key={a} className="flex flex-col rounded-control border border-line bg-surface-raised p-3"><dt className="text-[13px] font-semibold text-ink-muted">{a}</dt><dd className="mt-1 text-[24px] font-bold leading-tight tabular-nums">{b}</dd><dd className="mt-1 text-[13px] leading-snug text-ink-muted">{c}</dd></div>)}</dl>
      </section>

      <section className="card scroll-mt-28 p-4 md:p-5" id="prova">
        <h2 className="text-[19px] font-semibold">E se cambiano spedizioni o prezzo?<Guida cosa="Quanto resta al mese muovendo spedizioni e prezzo." da={`${da}BREAK EVEN.`} come="Incasso = spedizioni × prezzo. Costi = costi fissi della fase, più il costo di ogni spedizione che i nostri autisti non riescono a portare. La struttura è dentro i costi; le penali no." perche="Al tavolo si chiede sempre: e se scendiamo di dieci centesimi?" /></h2>
        <p className="mb-3 text-sm text-ink-muted">Muovi le due barre: il conto cambia subito. Non salva niente.</p>
        <Prova offerta={{ ...o, persone: null }} inizio={Math.round(o.volumi.mese[0] / 500) * 500} />
      </section>

      <section className="card scroll-mt-28 p-4 md:p-5" id="simulatore">
        <h2 className="text-[19px] font-semibold">Le persone bastano?<Guida cosa="Quante rotte restano senza autista, e quanto costano le persone, muovendo fissi, part-time e MOG." da={`${da}SIMULATORE, PIANO 2027 e DOMANDA 2027.`} come="Gli stessi conti del foglio SIMULATORE, giorno per giorno. Si parte dal numero di persone del piano." perche="Dice subito se si può assumere di meno, e quanto si risparmia." /></h2>
        {o.persone ? <><p className="mb-3 text-sm text-ink-muted">Scrivi quante persone in più o in meno rispetto al piano. Una prova che ti serve si salva con un nome.</p><Simulatore p={o.persone} {...prove} /></> : <p className="mt-1 text-sm">Non lo so: in questo Excel non trovo il foglio SIMULATORE con i suoi dati. Carica la versione intera, con i fogli interni.{prove.prove.length > 0 ? " Le prove salvate ci sono ancora: tornano appena la carichi." : ""}</p>}
      </section>

      <Esplodi id="prezzo" titolo="Come nasce il prezzo, fase per fase" riassunto={`Personale, mezzi e altri costi, con struttura e margine già dentro: ${euro(o.costo.totale[0])} al mese all'inizio.`}>
        <ColonnePezzi descrizione="Incasso mensile dell'offerta diviso per costo, fase per fase" formato="euro" serie={[{ nome: "Personale", colore: COLORI.blu }, { nome: "Mezzi", colore: COLORI.arancio }, { nome: "Altri costi", colore: COLORI.acqua }, { nome: "Part-time e mezzi a giornata", colore: COLORI.giallo }, ...(somma(o.costo.esodo) ? [{ nome: "Esodo", colore: COLORI.rosa }] : [])]} periodi={fasi.map((_, i) => ({ ...fase(i), parti: [o.costo.personale[i], o.costo.mezzi[i], o.costo.altri[i], o.costo.consuntivo[i], ...(somma(o.costo.esodo) ? [o.costo.esodo[i]] : [])] }))} />
        <div className="mt-4"><Tabella file="Offerta fase per fase" colonne={fasi} righe={[
          { nome: "€ per spedizione affidata", valori: o.prezzo.spedizione, f: "euro2", forte: true }, { nome: "€ per rotta", valori: o.prezzo.rotta, f: "euro2", forte: true },
          { nome: "Personale dipendente", valori: o.costo.personale }, { nome: "Mezzi: canoni e danni", valori: o.costo.mezzi }, { nome: "Altri costi", valori: o.costo.altri }, { nome: "Part-time e mezzi a giornata", valori: o.costo.consuntivo }, { nome: "Esodo nel prezzo", valori: o.costo.esodo },
          { nome: "Totale al mese", valori: o.costo.totale, forte: true }, { nome: "Autisti, con i motricisti", valori: o.volumi.autisti, f: "numero" }, { nome: "Part-time", valori: o.volumi.partTime, f: "numero" }, { nome: "Mezzi", valori: o.volumi.mezzi, f: "numero" }, { nome: "Rotte al mese", valori: o.volumi.rotte, f: "numero" }, { nome: "Spedizioni al mese", valori: o.volumi.mese, f: "numero" }, { nome: "Spedizioni per rotta", valori: o.volumi.perRotta, f: "numero1" },
        ]} /></div>
        <Frasi titolo="In breve, dal foglio RIEPILOGO (il 2026 rifatto mese per mese: per questo il prezzo è un altro)" frasi={o.testi.breve} />
      </Esplodi>

      <Esplodi id="pareggio" titolo="Il punto di pareggio" riassunto={`Nella prima fase siamo in pari a ${n(o.pareggio.spedizioni[0])} spedizioni al mese (${pc(o.pareggio.calo[0])} in meno di quelle dell'offerta).`}>
        <LineeSerie descrizione="Spedizioni al mese: punto di pareggio, minimo garantito e volumi dell'offerta" periodi={fasi.map((_, i) => fase(i))} differenza={false} serie={[{ nome: "Spedizioni dell'offerta", colore: COLORI.blu, valori: o.volumi.mese }, { nome: "Minimo garantito", colore: COLORI.acqua, valori: o.minimo.spedizioni }, { nome: "Pareggio", colore: COLORI.arancio, tratteggio: true, valori: o.pareggio.spedizioni }]} />
        <div className="mt-4"><Tabella file="Pareggio GLS" colonne={fasi} righe={[{ nome: "Pareggio, spedizioni al mese", valori: o.pareggio.spedizioni, f: "numero", forte: true }, { nome: "Pareggio, rotte al mese", valori: o.pareggio.rotte, f: "numero" }, { nome: "Quanto possono calare", valori: o.pareggio.calo.map((v) => v * 100), f: "pct" }, { nome: "Costi fissi al mese", valori: o.pareggio.fissi }, { nome: "Spedizioni che portano i nostri autisti", valori: o.pareggio.capacita, f: "numero" }, { nome: "Costo di ogni spedizione in più", valori: o.pareggio.inPiu, f: "euro2" }]} /></div>
        <Frasi titolo="Come si calcola" frasi={o.testi.pareggio} />
      </Esplodi>

      <Esplodi id="engineer" titolo="Noi ed Engineer" riassunto={`Senza esodo per tutti e due: noi ${euro(o.engineer.noiMedia, 0)} a rotta, Engineer ${euro(o.engineer.senzaEsodoMedia, 0)}.`}>
        <LineeSerie descrizione="Euro per rotta, noi ed Engineer, senza esodo" formato="euro2" periodi={fasi.map((_, i) => fase(i))} serie={[{ nome: "Noi", colore: COLORI.blu, valori: o.engineer.noi }, { nome: "Engineer senza esodo", colore: COLORI.arancio, valori: o.engineer.senzaEsodo }]} />
        <div className="mt-4"><Tabella file="Noi ed Engineer" colonne={fasi} totale="Media 24 mesi" righe={[{ nome: "Engineer, come nel suo file (con esodo)", valori: o.engineer.scritto, tot: o.engineer.scrittoMedia, f: "euro2" }, { nome: "Engineer, tolto l'esodo", valori: o.engineer.senzaEsodo, tot: o.engineer.senzaEsodoMedia, f: "euro2" }, { nome: "Noi", valori: o.engineer.noi, tot: o.engineer.noiMedia, f: "euro2", forte: true }, { nome: "Noi meno Engineer", valori: o.engineer.noi.map((v, i) => v - o.engineer.senzaEsodo[i]), tot: o.engineer.noiMedia - o.engineer.senzaEsodoMedia, f: "euro2" }]} /></div>
        <Frasi titolo="Perché i prezzi sono diversi" frasi={o.testi.engineer} />
      </Esplodi>

      <Esplodi id="paga-oggi" titolo="Quanto paga GLS oggi" riassunto={`${euro(o.oggi.perRotta, 0)} a rotta e ${euro(o.oggi.perSpedizione, 2)} a spedizione, tolti carburante e simili.`}>
        <LineeSerie descrizione="Euro per rotta pagati da GLS nel 2026, contro la nostra offerta" formato="euro" differenza={false} periodi={oggi.map((m, i) => ({ chiave: m.mese, etichetta: m.mese.slice(0, 3), stretta: i % 2 === 0 ? m.mese.slice(0, 3) : "", nome: m.mese }))} serie={[{ nome: "Pagato da GLS a rotta", colore: COLORI.blu, valori: oggi.map((m) => m.perRotta) }, { nome: "Nostra offerta, prima fase", colore: COLORI.arancio, tratteggio: true, valori: oggi.map(() => o.prezzo.rotta[0]) }]} />
        <div className="mt-4"><Tabella file="Quanto paga GLS oggi" colonne={oggi.map((m) => m.mese)} totale="Totale" righe={[{ nome: "Fatturato, tutto compreso", valori: oggi.map((m) => m.fatturato), tot: somma(oggi.map((m) => m.fatturato)) }, { nome: "Rotte", valori: oggi.map((m) => m.rotte), tot: somma(oggi.map((m) => m.rotte)), f: "numero" }, { nome: "Spedizioni affidate", valori: oggi.map((m) => m.affidate), tot: somma(oggi.map((m) => m.affidate)), f: "numero" }, { nome: "€ a rotta, senza carburante e simili", valori: oggi.map((m) => m.perRotta), tot: o.oggi.perRotta, f: "euro2", forte: true }, { nome: "€ a spedizione, senza carburante e simili", valori: oggi.map((m) => m.perSpedizione), tot: o.oggi.perSpedizione, f: "euro2", forte: true }]} /></div>
        <Frasi titolo="Come si legge" frasi={o.testi.oggi} />
      </Esplodi>

      <Esplodi id="piano" titolo="Il piano 2027, mese per mese" riassunto={`Persone, mezzi, spesa e quanto resta. Nell'anno ${somma(o.anno.resta) >= 0 ? "restano" : "mancano"} ${euro(Math.abs(somma(o.anno.resta)))}, prima delle penali.`}>
        <p className="mb-2 text-sm font-semibold">Quante persone servono</p>
        <ColonnePezzi descrizione="Autisti fissi, part-time e MOG, mese per mese" serie={[{ nome: "Fissi", colore: COLORI.blu }, { nome: "Part-time", colore: COLORI.acqua }, { nome: "MOG, nel giorno più pieno", colore: COLORI.giallo }]} periodi={mesi.map((m, i) => ({ chiave: m, etichetta: m, nome: MESI_NOMI[i], parti: [o.anno.fissi[i], o.anno.partTime[i], o.anno.mog[i]] }))} />
        <p className="mb-2 mt-5 text-sm font-semibold">Rotte del martedì e mezzi</p>
        <LineeSerie descrizione="Rotte del martedì medio, giorno più pieno e mezzi, mese per mese" differenza={false} periodi={mesi.map((m, i) => ({ chiave: m, etichetta: m, stretta: i % 2 === 0 ? m : "", nome: MESI_NOMI[i] }))} serie={[{ nome: "Rotte del martedì", colore: COLORI.blu, valori: o.anno.martedi }, { nome: "Giorno più pieno", colore: COLORI.arancio, tratteggio: true, valori: o.anno.massima }, { nome: "Mezzi", colore: COLORI.acqua, valori: o.anno.mezzi }]} />
        <div className="mt-4"><Tabella file="Piano GLS 2027" colonne={mesi} totale="Anno" righe={[{ nome: "Spedizioni affidate", valori: o.anno.affidate, tot: somma(o.anno.affidate), f: "numero" }, { nome: "Rotte del martedì", valori: o.anno.martedi, f: "numero" }, { nome: "Giorno più pieno", valori: o.anno.massima, f: "numero" }, { nome: "Mezzi", valori: o.anno.mezzi, f: "numero" }, { nome: "Autisti fissi, senza motricisti", valori: o.anno.fissi, f: "numero" }, { nome: "Part-time", valori: o.anno.partTime, f: "numero" }, { nome: "MOG, nel giorno più pieno", valori: o.anno.mog, f: "numero" }, { nome: "Spesa", valori: o.anno.spesa, tot: somma(o.anno.spesa) }, { nome: "Incasso, minimo compreso", valori: o.anno.incasso, tot: somma(o.anno.incasso) }, { nome: "Resta, tolta la struttura", valori: o.anno.resta, tot: somma(o.anno.resta), forte: true }]} /></div>
        <p className="mb-2 mt-5 text-sm font-semibold">I 24 mesi, quattro alla volta</p>
        <Tabella file="Piano GLS 24 mesi" colonne={o.periodi} totale="24 mesi" righe={[...([["Dipendenti", o.quarter.dipendenti], ["Part-time", o.quarter.partTime], ["MOG", o.quarter.mog], ["Mezzi", o.quarter.mezzi], ["Telefoni, DPI, formazione", o.quarter.altri]] as [string, number[]][]).map(([nome, valori]) => ({ nome, valori, tot: somma(valori) })), { nome: "Totale spesa", valori: o.quarter.spesa, tot: somma(o.quarter.spesa), forte: true }, { nome: "Incasso, minimo compreso", valori: o.quarter.incasso, tot: somma(o.quarter.incasso) }, { nome: "Resta, tolta la struttura", valori: o.quarter.resta, tot: o.quarter.resta24, forte: true }]} />
        <p className="mt-3 text-sm">Per aggiungere o togliere persone: <a className="font-semibold text-brand underline" href="#simulatore">Le persone bastano?</a></p>
      </Esplodi>

      {o.rischi.length > 0 && (
        <Esplodi id="rischi" titolo="E se le cose cambiano?" riassunto="Il 2026 rifatto con la nostra tariffa: a rotta o a spedizione, chi corre il rischio.">
          <div className="overflow-x-auto"><table className="table-base text-[14px] [&_td]:px-2 [&_th]:px-2" data-tabella-intera><thead><tr><th scope="col">Cosa succede</th><th scope="col" className="!text-right">Resta, a rotta</th><th scope="col" className="!text-right">Resta, a spedizione</th><th scope="col">Perché</th></tr></thead>
            <tbody>{o.rischi.map((r) => <tr key={r.nome}><td className="font-semibold">{r.nome}</td><td className={`whitespace-nowrap text-right tabular-nums ${r.aRotta < 0 ? "text-danger" : ""}`}>{euro(r.aRotta)}</td><td className={`whitespace-nowrap text-right tabular-nums ${r.aSpedizione < 0 ? "text-danger" : ""}`}>{euro(r.aSpedizione)}</td><td>{r.spiega}</td></tr>)}</tbody></table></div>
          <p className="mt-2 text-sm text-ink-muted">Dal foglio RIEPILOGO. Ogni riga è un caso a sé: non si sommano.</p>
        </Esplodi>
      )}
      {o.testi.contratto.length > 0 && <Esplodi id="contratto" titolo="Cosa mettere nel contratto" riassunto={`${o.testi.contratto.length} punti, come sono scritti nell'offerta.`}><ol className="list-decimal space-y-2 pl-5">{o.testi.contratto.map((t) => <li key={t}>{t}</li>)}</ol></Esplodi>}
    </div>
  );
}
