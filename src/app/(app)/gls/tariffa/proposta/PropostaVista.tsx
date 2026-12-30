import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { ColonnePezzi, LineeSerie, ScaricaExcel } from "@/components/panoramica/Grafici";
import { COLORI, SERIE } from "@/components/panoramica/colori";
import { fmt } from "@/components/panoramica/formati";
import type { PropostaInUso } from "@/lib/gls/tariffa";
import { Tabella } from "../OffertaVista";
import { euro, n, pc } from "../sintesi";
import { tornaConIlFile } from "@/domain/gls/provaProposta";
import { EseCambio } from "./EseCambio";
import { COPERTURA, fraseAumento, frasePrezzo, fraseResta } from "./sintesi";

const Frasi = ({ frasi }: { frasi: string[] }) => (frasi.length ? <ol className="mt-4 list-decimal space-y-1 rounded-control bg-surface-sunken p-3 pl-8 text-sm">{frasi.map((x) => <li key={x}>{x}</li>)}</ol> : null);

/** La proposta di tariffa letta dal suo Excel: il prezzo, quanto ci resta, e poi le parti da aprire. Nessun conto nuovo. */
export function PropostaVista({ x }: { x: PropostaInUso }) {
  const p = x.proposta, { prezzo, conti, anno, adeguamento: ad } = p, per = p.periodi, da = `L'Excel «${x.nome}», foglio `;
  const punti = per.map((nome) => ({ chiave: nome, etichetta: nome, stretta: nome.replace(/ 20(\d\d)$/, " '$1").replace("Da gennaio", "Dal"), nome }));
  const nove = anno.mesi.length - 1, mesi = anno.mesi.slice(0, nove), tot = (v: number[]) => v[nove];
  const righeCosti: { nome: string; v: number; forte?: boolean }[] = [...anno.costi.map((c) => ({ nome: c.nome, v: tot(c.valori) })), { nome: "Tutti i costi", v: tot(anno.totale), forte: true }, { nome: "Struttura, 7%", v: tot(anno.struttura) }, { nome: "Margine rimasto", v: tot(anno.margine) }, { nome: "Fatturato", v: tot(anno.fatturato), forte: true }];
  const copre = COPERTURA[ad.cosa] ?? "con l'aumento chiesto a GLS";
  return (
    <div className="flex flex-col gap-4">
      <section className="card flex flex-col gap-4 p-4 md:p-5" id="prezzo" data-tour="prop-prezzo">
        <div>
          <h2 className="text-[19px] font-semibold">Che prezzo proponiamo?<Guida cosa="Il prezzo di ogni periodo e le spedizioni per rotta che garantiamo." da={`${da}PROPOSTA PER GLS.`} come="Il prezzo a rotta diviso per le spedizioni affidate a ogni rotta. Il sito legge i valori del file: non rifà i conti." perche="È quello che si dice a GLS al tavolo." /></h2>
          <p className="mt-1">{frasePrezzo(p)}</p>
          {fraseAumento(p) && <p className="mt-1">{fraseAumento(p)}</p>}
          <p className="text-sm text-ink-muted">Numeri letti da «{x.nome}», caricato il {x.caricatoIl.toLocaleDateString("it-IT", { timeZone: "Europe/Rome" })}.</p>
          {x.nonLetta && <p role="alert" className="mt-2 rounded-control bg-warn-soft px-3 py-2 text-sm">«{x.nonLetta}» è più nuovo, ma i numeri non si leggono. Aprilo con Excel, salvalo e caricalo di nuovo.</p>}
        </div>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">{per.map((nome, i) => <div key={nome} className="flex flex-col rounded-control border border-line bg-surface-raised p-3"><dt className="text-[13px] font-semibold text-ink-muted">{nome}</dt><dd className="mt-1 text-[24px] font-bold leading-tight tabular-nums">{euro(prezzo.spedizione[i], 2)}</dd><dd className="mt-1 text-[13px] leading-snug text-ink-muted">a spedizione, {euro(prezzo.rotta[i])} a rotta. Si parte da {n(prezzo.partenza[i])} per rotta.</dd></div>)}</dl>
        <Esplodi dentro id="proposta-tabella" titolo="Tutta la proposta, periodo per periodo" riassunto={`Capacità, impegno, rotta annullata e tariffa con l'aumento.`}>
          <Tabella file="Proposta GLS 2027" colonne={per} righe={[
            { nome: "Affidate per rotta: partenza", valori: prezzo.partenza, f: "numero" }, { nome: "Affidate per rotta: impegno a fine periodo", valori: prezzo.impegno, f: "numero" }, { nome: "Capacità massima al giorno, spedizioni", valori: prezzo.capacita, f: "numero" },
            { nome: "Tariffa a spedizione affidata", valori: prezzo.spedizione, f: "euro2", forte: true }, { nome: "La stessa, a rotta", valori: prezzo.rotta }, { nome: "Rotta annullata dopo la richiesta", valori: prezzo.abort },
            { nome: `${ad.cosa === "Giugno" ? "Da giugno 2027: a" : "A"}umento, a spedizione`, valori: ad.spedizione, f: "euro2" }, { nome: "Tariffa con l'aumento, a spedizione", valori: ad.tariffaSpedizione, f: "euro2", forte: true }, { nome: "La stessa, a rotta", valori: ad.tariffaRotta },
            { nome: "Due tariffe: furgoni e cassonati, a spedizione", valori: p.alternative.furgoni, f: "euro2" }, { nome: "Due tariffe: sponde e motrici, a rotta", valori: p.alternative.pesanti }, { nome: "Sabato a chiamata, a rotta", valori: p.alternative.sabato },
          ]} />
          <p className="mt-2 text-sm text-ink-muted">Consegnate su 100 affidate, obiettivo: {[...new Set(prezzo.consegnate)].join(", ")}. Dove la capacità è «—» è da concordare.</p>
        </Esplodi>
      </section>

      <section className="card p-4 md:p-5" id="resta" data-tour="prop-resta">
        <h2 className="text-[19px] font-semibold">Ci resta qualcosa?<Guida cosa="Quanto resta ogni mese, con tre livelli di costi." da={`${da}I CONTI, parti 4 e 5.`} come="Prezzo a rotta meno il prezzo sotto cui si perde, per le rotte del mese. Dentro ci sono struttura, esodo e penali. Carburante, elettricità, pedaggi e alberghi sono a parte." perche="Dice se il prezzo regge quando arrivano gli aumenti del 2027." /></h2>
        <p className="mt-1">{fraseResta(conti.restaAdeguato, per, copre)}</p>
        <div className="mt-3"><LineeSerie descrizione="Quanto resta al mese nei quattro periodi" formato="euro" differenza={false} periodi={punti} serie={[{ nome: "Con i costi del 2026", colore: COLORI.blu, valori: conti.resta26 }, { nome: "Con gli aumenti, se GLS copre la sua parte", colore: COLORI.acqua, valori: conti.restaAdeguato }, { nome: "Con gli aumenti, senza chiedere niente", colore: COLORI.arancio, valori: conti.resta27 }]} /></div>
        <div className="mt-4"><Tabella file="Quanto resta al mese" colonne={per} righe={[
          { nome: "Con i costi del 2026", valori: conti.resta26 }, { nome: "Con gli aumenti, se GLS copre la sua parte", valori: conti.restaAdeguato, forte: true }, { nome: "Con gli aumenti, senza chiedere niente", valori: conti.resta27 },
          { nome: "Prezzo minimo a rotta, con gli aumenti", valori: conti.minimo, f: "euro" }, { nome: `Se il prezzo scende ma restiamo a ${n(prezzo.partenza[0])} per rotta`, valori: conti.fermi },
        ]} /></div>
        <p className="mt-2 text-sm text-ink-muted">Cifre al mese. L&apos;ultima riga è il rischio più grande: succede se GLS ottiene lo scatto a data fissa (costi del 2026). Esodo nel prezzo: {conti.esodo.toLowerCase().replace("si", "sì")}. Premio di risultato contato: {pc(conti.quotaPremio, 0)}.</p>
      </section>

      <section className="card scroll-mt-28 p-4 md:p-5" id="prova" data-tour="prop-prova">
        <h2 className="text-[19px] font-semibold">E se cambio qualcosa?<Guida cosa="I parametri della proposta, da muovere: responsabili, malattie, produttività, prezzo, volumi, esodo, premio e aumenti." da={`${da}I CONTI: sono le sue caselle gialle.`} come="Gli stessi conti dell'Excel, rifatti qui a ogni numero che cambi." perche="Al tavolo si chiede sempre: e se escono solo due responsabili?" /></h2>
        <p className="mb-3 text-sm text-ink-muted">Scrivi i tuoi numeri: il conto cambia subito. Non salva niente e non tocca la proposta.</p>
        {tornaConIlFile(p) ? <EseCambio p={p} corti={punti.map((q) => q.stretta)} /> : <p className="rounded-control bg-warn-soft px-3 py-2 text-sm">Qui il conto non torna con l&apos;Excel, quindi non lo mostro. Usa le caselle gialle del foglio I CONTI.</p>}
      </section>

      <Esplodi id="aumenti" titolo="Gli aumenti del 2027: chi li copre?" riassunto={`Contratto e premio costano da ${euro(Math.min(...conti.aumenti.daCoprire))} a ${euro(Math.max(...conti.aumenti.daCoprire))} al mese. Nella proposta chiediamo ${ad.cosa === "Giugno" ? "solo lo scatto di giugno: gennaio e premio sono già nel prezzo" : (COPERTURA[ad.cosa] ?? ad.cosa).replace(/^con /, "")}.`}>
        <p className="mb-2 text-sm">Quanto resta al mese, a seconda di cosa copre GLS:</p>
        <Tabella file="Aumenti 2027" colonne={per} righe={[...conti.scelte.map((s) => ({ nome: s.nome, valori: s.valori, forte: s.valori.every((v, i) => v === conti.restaAdeguato[i]) })), { nome: "Costo del contratto nazionale", valori: conti.aumenti.contratto }, { nome: "Costo del premio di risultato", valori: conti.aumenti.premio }, { nome: "Da coprire, con la struttura", valori: conti.aumenti.daCoprire }, { nome: "Aumento della tariffa, in %", valori: ad.pct.map((v) => v * 100), f: "pct" }]} />
      </Esplodi>

      <Esplodi id="costo" titolo="Quanto costa una rotta, e perché" riassunto={`Da ${euro(conti.totale[0])} a ${euro(conti.totale[3])}, prima di esodo, penali e struttura. In grassetto il prezzo sotto cui si perde.`}>
        <ColonnePezzi descrizione="Costo di una rotta diviso per voce, periodo per periodo" formato="euro" serie={conti.costo.map((c, i) => ({ nome: c.nome, colore: SERIE[i] }))} periodi={per.map((nome, i) => ({ chiave: nome, etichetta: punti[i].stretta, nome, parti: conti.costo.map((c) => c.valori[i]) }))} />
        <div className="mt-4"><Tabella file="Costo di una rotta" colonne={per} righe={[...conti.costo.map((c) => ({ nome: c.nome, valori: c.valori })), { nome: "Costo di una rotta", valori: conti.totale, forte: true }, { nome: "Esodo e penali", valori: conti.esodoPenali }, { nome: "Struttura, 7%", valori: conti.struttura }, { nome: "Sotto questo prezzo si perde", valori: conti.pareggio, forte: true }, { nome: "Prezzo proposto", valori: prezzo.rotta }, { nome: "Prezzo con il margine pieno", valori: conti.pieno }]} /></div>
        <Frasi frasi={conti.frasi} />
      </Esplodi>

      <Esplodi id="persone" titolo="Quante persone e quanti mezzi servono" riassunto={`Autisti e motricisti: da ${conti.autisti[0]} a ${conti.autisti[3]}. Mezzi: da ${n(conti.mezzi[0])} a ${n(conti.mezzi[3])}.`}>
        <div className="overflow-x-auto"><table className="table-base text-[14px]" data-tabella="larga" data-tabella-intera>
          <thead><tr>{["Voce", ...per].map((c, i) => <th key={c} scope="col" className={i ? "whitespace-nowrap !text-right" : ""}>{c}</th>)}</tr></thead>
          <tbody>{([["Autisti + motricisti", conti.autisti], ["Autisti ancora da far uscire a inizio periodo", conti.daUscire.map((v) => n(v, 1))], ["Interinali, in media", conti.interinali.map((v) => n(v, 1))], ["Coordinatori + ufficio", conti.ufficio], ["Mezzi", conti.mezzi.map((v) => n(v))], ["Rotte al mese", conti.rotte.map((v) => n(v))], ["Spedizioni al mese", conti.spedizioni.map((v) => n(v))], ["Assenze su 100 giornate", conti.assenze.map((v) => n(v * 100, 0))], ["Responsabili che escono a consegnare", conti.responsabili.map((v, i) => (v ? `${n(v)}, ${n(conti.giorniResponsabili[i])} giorni al mese` : "nessuno"))]] as [string, string[]][]).map(([nome, v]) => <tr key={nome}><td className="min-w-[11rem]">{nome}</td>{v.map((t, i) => <td key={i} className="whitespace-nowrap text-right tabular-nums">{t}</td>)}</tr>)}</tbody>
        </table></div>
        {Math.max(...conti.daUscire) >= 1 && <p className="mt-2 text-sm">L&apos;esodo paga un&apos;uscita al mese, il piano ne chiede di più: a inizio periodo restano fino a {n(Math.max(...conti.daUscire))} autisti da far uscire. Il loro costo non è in «Ci resta».</p>}
      </Esplodi>

      <Esplodi id="anno" titolo="Cosa è successo nel 2026" riassunto={`Nove mesi: una rotta è costata ${euro(tot(anno.costoRotta))} e l'abbiamo fatturata ${euro(tot(anno.fatturatoRotta))}.`}>
        <LineeSerie descrizione="Costo e fatturato di una rotta, mese per mese" formato="euro" periodi={mesi.map((m) => ({ chiave: m, etichetta: m.slice(0, 3).toLowerCase(), nome: `${m} 2026` }))} serie={[{ nome: "Costo di una rotta", colore: COLORI.arancio, valori: anno.costoRotta.slice(0, nove) }, { nome: "Fatturato di una rotta", colore: COLORI.blu, valori: anno.fatturatoRotta.slice(0, nove) }]} />
        <Frasi frasi={anno.frasi} />
        <h3 className="mt-5 font-semibold">Di cosa è fatto il fatturato</h3>
        <div className="overflow-x-auto"><table className="table-base text-[14px]" data-tabella="larga" data-tabella-intera>
          <thead><tr>{["Voce", "Nove mesi", "A rotta", "Su 100 € di fatturato"].map((c, i) => <th key={c} scope="col" className={i ? "!text-right" : ""}>{c}</th>)}</tr></thead>
          <tbody>{righeCosti.map((r) => <tr key={r.nome} className={r.forte ? "font-semibold" : ""}><td>{r.nome}</td><td className="whitespace-nowrap text-right tabular-nums">{euro(r.v)}</td><td className="whitespace-nowrap text-right tabular-nums">{euro(r.v / tot(anno.rotte))}</td><td className="text-right tabular-nums">{n((r.v / tot(anno.fatturato)) * 100, 1)}</td></tr>)}</tbody>
        </table></div>
        <div className="mt-2"><ScaricaExcel file="GLS 2026 fatturato e costi" colonne={["Voce", "Nove mesi", "A rotta", "Su 100 € di fatturato"]} formati={[null, "euro", "euro2", "numero1"]} righe={righeCosti.map((r) => [r.nome, r.v, r.v / tot(anno.rotte), (r.v / tot(anno.fatturato)) * 100])} /></div>
        <h3 className="mt-5 font-semibold">Mese per mese</h3>
        <Tabella file="GLS 2026 mese per mese" colonne={mesi} totale={anno.mesi[nove]} righe={([["Spedizioni affidate", anno.affidate, "numero"], ["Rotte", anno.rotte, "numero"], ["Affidate per rotta", anno.perRotta, "numero1"], ...anno.costi.map((c) => [c.nome, c.valori, "euro"] as const), ["Tutti i costi", anno.totale, "euro", true], ["Fatturato", anno.fatturato, "euro", true], ["Costo di una rotta", anno.costoRotta, "euro"], ["Fatturato di una rotta", anno.fatturatoRotta, "euro"], ["Costo di una spedizione", anno.costoSpedizione, "euro2"]] as const).map(([nome, v, f, forte]) => ({ nome, valori: v.slice(0, nove), tot: v[nove], f, forte }))} />
        <h3 className="mt-5 font-semibold">Quanto portiamo nelle giornate buone</h3>
        <div className="overflow-x-auto"><table className="table-base text-[14px]" data-tabella="larga" data-tabella-intera>
          <thead><tr>{["Giornate 2026", "Quante", "Affidate per rotta", "Furgoni e cassonati", "Sponde e motrici", "Consegnate su 100", "Ritiri fatti per rotta"].map((c, i) => <th key={c} scope="col" className={i ? "!text-right" : ""}>{c}</th>)}</tr></thead>
          <tbody>{anno.giornate.map((g) => <tr key={g.nome}><td className="min-w-[11rem]">{g.nome}</td>{g.valori.map((v, i) => <td key={i} className="text-right tabular-nums">{fmt(v, i ? "numero1" : "numero")}</td>)}</tr>)}</tbody>
        </table></div>
      </Esplodi>

      <Esplodi id="ipotesi" titolo="Le tre ipotesi" riassunto={p.ipotesi.nomi.join(", ")}>
        <div className="grid gap-3 md:grid-cols-3">{p.ipotesi.nomi.map((nome, i) => <div key={nome} className="rounded-control border border-line p-3"><h3 className="font-semibold">{nome}</h3><dl className="mt-2 flex flex-col gap-2 text-sm">{p.ipotesi.righe.map((r) => <div key={r.nome}><dt className="text-[13px] font-semibold text-ink-muted">{r.nome}</dt><dd>{r.testi[i]}</dd></div>)}</dl></div>)}</div>
        <Frasi frasi={p.ipotesi.frasi} />
      </Esplodi>

      <Esplodi id="condizioni" titolo="Le condizioni che chiediamo a GLS" riassunto={`${p.condizioni.length} punti: volumi, capacità, penali, aumento e cosa resta a parte.`}>
        <ul className="list-disc space-y-2 pl-5">{p.condizioni.map((c) => <li key={c}>{c}</li>)}</ul>
      </Esplodi>

      <Esplodi id="prove" titolo="I conti tornano?" riassunto={`Sì: ${p.prove.length} prove su ${p.prove.length}. ${p.mancano.length} cose da sapere.`}>
        <ul className="flex flex-col gap-1 text-sm">{p.prove.map((r) => <li key={r.nome}>✓ <b>{r.nome}</b>. <span className="text-ink-muted">{r.cosa}</span></li>)}</ul>
        <h3 className="mt-4 font-semibold">Da sapere</h3>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{p.mancano.map((c) => <li key={c}>{c}</li>)}</ul>
      </Esplodi>
    </div>
  );
}
