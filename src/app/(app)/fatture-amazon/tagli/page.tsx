import Link from "next/link";
import { Guida } from "@/components/Guida";
import { PageHeader } from "@/components/ui";
import { AnnoPrima } from "@/components/AnnoPrima";
import { annoScelto, apriAnno } from "@/domain/annoDaAprire";
import { oggiRoma } from "@/lib/compliance/dati";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Quota } from "@/components/Quota";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { BarreClassifica, ColonneAffiancate } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { datiTagli } from "@/lib/fatture/tagli";
import { GIORNI_SETTIMANA, anniTagli, fraseSenzaTagli, peggiore, perGiornoSettimana, perMese, perSettimana, perStation, totaleTagli, type GruppoTagli } from "@/domain/fatture/tagli";
import { stationUtente, utenteCon } from "../dati";
import { fraseTagli } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Tagli della mattina — FleetDSP" };

const num = (x: number) => x.toLocaleString("it-IT");
const eur = (x: number) => x.toLocaleString("it-IT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const pct = (p: number | null) => (p === null ? "—" : `${(p * 100).toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`);
const dataIt = (d: string) => d.split("-").reverse().join("/");
const FONTE = "le righe «AMZL Late Cancel» delle fatture Amazon (Fatture → Registro)";
const COME = "Rotte tagliate = quantità delle righe «AMZL Late Cancel». % tagliate = tagliate ÷ (fatturate + tagliate) degli stessi giorni e station.";

/** Una tabella per gruppo (giorno della settimana, mese, settimana, station): stesse colonne, stessa riga Totale. */
function tabella(prima: string, cosaPrima: string, gruppi: GruppoTagli[], tot: GruppoTagli | null, fatturato: number) {
  return (
    <div className="mt-2 overflow-x-auto"><table className="table-base text-sm">
      <thead><tr>
        <ThSpiegato cosa={cosaPrima} da="data della riga di fattura">{prima}</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Rotte che Amazon ha annullato in ritardo." come="Somma delle quantità delle righe «AMZL Late Cancel»." da="fatture Amazon">Rotte tagliate</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Quante volte è successo: giorni × station con almeno una rotta tagliata." come="Un giorno con tagli in due station conta due." da="fatture Amazon">Volte</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Giorni di calendario con almeno un taglio, sui giorni del gruppo presenti in fattura." come="Giorni con tagli / giorni in fattura." da="fatture Amazon">Giorni con tagli</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Rotte tagliate in media in ognuno dei giorni in fattura del gruppo." come="Rotte tagliate ÷ giorni in fattura." da="fatture Amazon">Media al giorno</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Quante rotte sono state tagliate, su tutte quelle fatturate o tagliate." come="Tagliate ÷ (fatturate + tagliate) degli stessi giorni e station." da="fatture Amazon">% tagliate</ThSpiegato>
        <ThSpiegato className="text-right" cosa="Quanto Amazon ha pagato per le rotte tagliate (netto), e sotto il suo peso sul fatturato del periodo." come="Somma del netto delle righe «AMZL Late Cancel»." da="fatture Amazon">Pagato per i tagli</ThSpiegato>
      </tr></thead>
      <tbody>
        {gruppi.map((g) => (
          <tr key={g.chiave}>
            <td className="whitespace-nowrap">{g.nome}</td>
            <td className="text-right tabular-nums">{num(g.tagliate)}</td>
            <td className="text-right tabular-nums">{num(g.volte)}</td>
            <td className="text-right tabular-nums">{g.giorni} / {g.giorniTotali}</td>
            <td className="text-right tabular-nums">{g.giorniTotali ? (g.tagliate / g.giorniTotali).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : "—"}</td>
            <td className="text-right tabular-nums">{pct(g.pct)}</td>
            <td className="text-right tabular-nums">{eur(g.importo)}<div><Quota valore={g.importo} base={fatturato} su="del fatturato del periodo" /></div></td>
          </tr>
        ))}
      </tbody>
      {tot && <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right tabular-nums">{num(tot.tagliate)}</td><td className="text-right tabular-nums">{num(tot.volte)}</td><td className="text-right tabular-nums">{tot.giorni} / {tot.giorniTotali}</td>
        <td className="text-right tabular-nums">{tot.giorniTotali ? (tot.tagliate / tot.giorniTotali).toLocaleString("it-IT", { maximumFractionDigits: 1 }) : "—"}</td><td className="text-right tabular-nums">{pct(tot.pct)}</td><td className="text-right tabular-nums">{eur(tot.importo)}</td></tr></tfoot>}
    </table></div>
  );
}

export default async function TagliPage({ searchParams }: { searchParams: Promise<{ anno?: string; settimane?: string }> }) {
  const sp = await searchParams;
  const user = await utenteCon("fatturato.view");
  const solo = await stationUtente(user);
  const tutti = sp.anno === "tutti";
  const oggi = oggiRoma(), corrente = Number(oggi.slice(0, 4));
  // senza un anno nell'indirizzo: quello dell'ultima fattura (a gennaio, finché le prime fatture non arrivano, l'anno prima)
  const aperto = tutti ? null : await apriAnno({ scelto: annoScelto(sp.anno), oggi, mesiFiniti: false, leggi: (a) => datiTagli(Number(a), solo), buono: (x) => x.righe.length > 0 });
  const anno = aperto ? Number(aperto.anno) : null, d = aperto ? aperto.dati : await datiTagli(null, solo);
  const anni = anniTagli(d.anni, corrente);
  const giorni = perGiornoSettimana(d.righe), mesi = perMese(d.righe), settimane = perSettimana(d.righe), station = perStation(d.righe), tot = totaleTagli(d.righe);
  const sette = GIORNI_SETTIMANA.map((nome, i) => giorni.find((g) => g.chiave === String(i)) ?? { chiave: String(i), nome, tagliate: 0, volte: 0, giorni: 0, giorniTotali: 0, importo: 0, fatturate: 0, pct: null });
  const pG = peggiore(giorni), pS = peggiore(settimane), pM = peggiore(mesi);
  const periodo = anno ? String(anno) : "tutti gli anni";
  const qs = `anno=${anno ?? "tutti"}`;
  const tutteLeSettimane = sp.settimane === "tutte";
  const peggiori = settimane.filter((g) => g.tagliate > 0).sort((a, b) => b.tagliate - a.tagliate).slice(0, 12);
  const stationOrdinate = [...station].sort((a, b) => b.tagliate - a.tagliate), pD = peggiore(station);
  // sul telefono dodici etichette «01/26» si accavallano: il nome corto del mese; con più anni insieme solo gennaio e luglio
  const etichettaMese = (g: GruppoTagli) => (mesi.length <= 12 ? g.nome.slice(0, 3) : /-(01|07)$/.test(g.chiave) ? `${g.chiave.slice(5, 7)}/${g.chiave.slice(2, 4)}` : "");
  const guida = (cosa: string, perche: string) => ({ cosa, da: FONTE, come: COME, perche });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/fatture-amazon/tagli" title="Tagli della mattina" subtitle="Le rotte che Amazon annulla in ritardo: quando succede, quante volte, il giorno più frequente, la settimana e il mese peggiore. Dalle fatture, quindi solo giorni già fatturati." />
      {!tot || tot.tagliate === 0 ? <p className="card p-4 text-sm text-ink-muted">{fraseSenzaTagli(d.righe.length, anno, corrente, solo)}</p> : (
        <>
          <p className="text-[17px] font-semibold">{fraseTagli({ anno, tot, giorno: pG, station: solo })}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <NumeroDettaglio etichetta="Rotte tagliate" valore={num(tot.tagliate)} href="#mesi" sotto={<>{pct(tot.pct)} delle rotte · {num(tot.volte)} volte in {tot.giorni} giorni su {tot.giorniTotali}</>} anteprima={mesi.slice(-5).map((m) => [m.nome, num(m.tagliate)])} totaleRighe={mesi.length} guida={guida("Quante rotte Amazon ha annullato in ritardo nel periodo, e quanto pesano su tutte le rotte, fatturate e tagliate.", "È la misura del fenomeno: quante persone e furgoni erano pronti per una rotta che non è partita.")} />
            <NumeroDettaglio etichetta="Giorno più frequente" valore={pG?.nome ?? "—"} href="#giorni" sotto={pG ? <>{num(pG.tagliate)} rotte ({pct(pG.pct)})</> : undefined} anteprima={sette.map((g) => [g.nome, num(g.tagliate)])} guida={guida("Il giorno della settimana con più rotte tagliate nel periodo.", "Per sapere in quali giorni conviene tenersi più margine con persone e furgoni.")} />
            <NumeroDettaglio etichetta="Settimana peggiore" valore={pS?.nome ?? "—"} href="#settimane" sotto={pS ? <>{num(pS.tagliate)} rotte ({pct(pS.pct)})</> : undefined} anteprima={[...settimane].sort((a, b) => b.tagliate - a.tagliate).slice(0, 5).map((s) => [s.nome, num(s.tagliate)])} totaleRighe={settimane.length} guida={guida("La settimana Amazon (da domenica a sabato) con più rotte tagliate.", "Per ricordare quando è successo il peggio e confrontarlo con quello che era previsto.")} />
            <NumeroDettaglio etichetta="Mese peggiore" valore={pM?.nome ?? "—"} href="#mesi" sotto={pM ? <>{num(pM.tagliate)} rotte ({pct(pM.pct)})</> : undefined} anteprima={[...mesi].sort((a, b) => b.tagliate - a.tagliate).slice(0, 5).map((m) => [m.nome, num(m.tagliate)])} totaleRighe={mesi.length} guida={guida("Il mese con più rotte tagliate.", "Per vedere la stagionalità: i tagli salgono nei mesi con più rotte?")} />
          </div>
          <p className="text-sm">Per le rotte tagliate Amazon ha pagato <b>{eur(tot.importo)}</b> <Quota valore={tot.importo} base={d.fatturato} su="del fatturato del periodo" /> con la voce «AMZL Late Cancel», al posto della tariffa della rotta.</p>
        </>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm print:hidden">
        {anni.map((a) => <Link key={a} href={`/fatture-amazon/tagli?anno=${a}`} className={a === anno ? "btn-primary" : "btn-secondary"}>{a}</Link>)}
        {anni.length > 1 && <Link href="/fatture-amazon/tagli?anno=tutti" className={tutti ? "btn-primary" : "btn-secondary"}>Tutti gli anni</Link>}
        <a href={`/api/fatture-amazon/tagli?${qs}`} className="btn-primary">Scarica Excel</a>
      </div>
      <p className="text-sm text-ink-muted">Periodo: <b>{periodo}</b>{solo ? <>, solo <b>{solo}</b></> : null}{d.fino ? <>. Fatture complete fino al <b>{dataIt(d.fino)}</b>: i giorni dopo non ci sono ancora (per quelli c&apos;è Harmony, in <Link className="underline" href="/portale-amazon#harmony">Dati Amazon → Rotte e km pagati</Link>)</> : null}. «Peggiore» vuol dire con più rotte tagliate; accanto c&apos;è sempre la percentuale su tutte le rotte, fatturate e tagliate. Nell&apos;Excel ci sono tutti i giorni, uno per riga, pronti per le pivot.</p>

      <AnnoPrima vuoto={aperto?.vuoto ?? null} anno={String(anno)} href={`/fatture-amazon/tagli?anno=${aperto?.vuoto}`} manca={`nessuna rotta in fattura${solo ? ` per ${solo}` : ""}`} />

      {tot && tot.tagliate > 0 && (
        <>
          <section id="giorni" className="scroll-mt-28 card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">In quale giorno della settimana tagliano di più?<Guida cosa="Le rotte tagliate nel periodo, giorno della settimana per giorno della settimana." da={FONTE} come={COME} perche="È la domanda da cui partire per organizzare i turni: se un giorno taglia sempre, quel giorno serve più margine." /></h2>
            <div className="mt-3"><ColonneAffiancate descrizione={`Rotte tagliate per giorno della settimana, ${periodo}`} serie={[{ nome: "Rotte tagliate", colore: COLORI.blu }]} periodi={sette.map((g) => ({ chiave: g.chiave, etichetta: g.nome.slice(0, 3), nome: g.nome, valori: [g.tagliate], nota: `${pct(g.pct)} delle rotte, ${g.volte} volte` }))} /></div>
            <div className="mt-3"><Esplodi dentro titolo="I numeri, giorno per giorno" riassunto={pG ? <>Il più tagliato: {pG.nome}, {num(pG.tagliate)} rotte ({pct(pG.pct)})</> : undefined}>{tabella("Giorno", "Giorno della settimana.", sette, tot, d.fatturato)}</Esplodi></div>
          </section>

          <section id="mesi" className="scroll-mt-28 card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Qual è il mese peggiore?<Guida cosa="Le rotte tagliate mese per mese." da={FONTE} come={COME} perche="Per vedere se i tagli seguono la stagione (più rotte, più tagli) o se c'è un mese anomalo: per questo c'è anche la percentuale." /></h2>
            <div className="mt-3"><ColonneAffiancate descrizione={`Rotte tagliate per mese, ${periodo}`} serie={[{ nome: "Rotte tagliate", colore: COLORI.blu }]} periodi={mesi.map((g) => ({ chiave: g.chiave, etichetta: etichettaMese(g), nome: g.nome, valori: [g.tagliate], nota: `${pct(g.pct)} delle rotte, ${g.volte} volte` }))} /></div>
            <div className="mt-3"><Esplodi dentro titolo="I numeri, mese per mese" riassunto={pM ? <>Il peggiore: {pM.nome}, {num(pM.tagliate)} rotte ({pct(pM.pct)})</> : undefined}>{tabella("Mese", "Mese di calendario della riga di fattura.", mesi, tot, d.fatturato)}</Esplodi></div>
          </section>

          <section id="settimane" className="scroll-mt-28 card p-4 md:p-5">
            <h2 className="text-[19px] font-semibold">Quali sono le settimane peggiori?<Guida cosa="Le 12 settimane Amazon (da domenica a sabato) con più rotte tagliate. Nella tabella ci sono i numeri; con «Tutte le settimane» l'elenco completo, dalla più recente." da={FONTE} come={COME} perche="Per trovare le settimane in cui è successo il peggio. Tutte le settimane, una per riga, sono anche nell'Excel." /></h2>
            <div className="mt-3"><BarreClassifica descrizione={`Le settimane con più rotte tagliate, ${periodo}`} formato="numero" largoNome={84} righe={peggiori.map((g) => ({ nome: g.nome, valore: g.tagliate, dopo: pct(g.pct) }))} /></div>
            <div className="mt-3"><Esplodi key={String(tutteLeSettimane)} dentro aperto={tutteLeSettimane} titolo={tutteLeSettimane ? "I numeri di tutte le settimane" : "I numeri delle settimane peggiori"} riassunto={pS ? <>La peggiore: {pS.nome}, {num(pS.tagliate)} rotte ({pct(pS.pct)})</> : undefined}>
              <div className="text-sm print:hidden"><Link href={`/fatture-amazon/tagli?${qs}${tutteLeSettimane ? "" : "&settimane=tutte"}#settimane`} className="btn-secondary">{tutteLeSettimane ? "Solo le 12 peggiori" : `Tutte le settimane (${settimane.length})`}</Link></div>
              {tabella("Settimana", "Settimana Amazon, da domenica a sabato.", tutteLeSettimane ? [...settimane].reverse() : peggiori, tutteLeSettimane ? tot : null, d.fatturato)}
            </Esplodi></div>
          </section>

          {!solo && (
            <section id="station" className="scroll-mt-28 card p-4 md:p-5">
              <h2 className="text-[19px] font-semibold">Quale station subisce più tagli?<Guida cosa="Le rotte tagliate station per station." da={FONTE} come={COME} perche="Una station grande ha più tagli in assoluto: la percentuale dice dove pesano di più." /></h2>
              <div className="mt-3"><BarreClassifica descrizione={`Rotte tagliate station per station, ${periodo}`} formato="numero" righe={stationOrdinate.map((g) => ({ nome: g.nome, valore: g.tagliate, dopo: pct(g.pct) }))} /></div>
              <div className="mt-3"><Esplodi dentro titolo="I numeri, station per station" riassunto={pD ? <>La più tagliata: {pD.nome}, {num(pD.tagliate)} rotte ({pct(pD.pct)})</> : undefined}>{tabella("Station", "La DS della riga di fattura (DLZ3 in DLZ2, DVN5 e DVN6 in DVN1).", station, tot, d.fatturato)}</Esplodi></div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
