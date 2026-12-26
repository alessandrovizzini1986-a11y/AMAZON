import Link from "next/link";
import { Guida } from "@/components/Guida";
import { PageHeader } from "@/components/ui";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { Quota } from "@/components/Quota";
import { ThSpiegato } from "@/components/ThSpiegato";
import { requireSuperAdmin } from "@/lib/auth";
import { debitoFerie } from "@/lib/personale/debitoFerie";
import { totaleFerie } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ferie e permessi — FleetDSP" };

const eur = (x: number | null) => (x === null ? "—" : `${x.toLocaleString("it-IT", { useGrouping: "always" })} €`);
const n1 = (x: number) => x.toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" });
const gg = (d: string) => d.split("-").reverse().join("/");
const MESI = ["", "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const nomeMese = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(0, 4)}`;
const DA = "le buste paga in archivio (saldi di ferie, ROL ed ex festività), con le ferie già segnate nel tracking e non ancora in busta; il valore dal file dei costi delle persone (CDL)";

/** Ferie, ROL ed ex festività come debito: quanto valgono oggi, al 31/12 e cosa va smaltito entro il 31 marzo. Solo il titolare. */
export default async function FeriePage() {
  await requireSuperAdmin();
  const { stazioni, marzo } = await debitoFerie();
  const somma = (f: (s: (typeof stazioni)[number]) => number | null) => stazioni.reduce((a, s) => a + (f(s) ?? 0), 0);
  const totOggi = somma((s) => s.oggi.valore), totAnno = somma((s) => s.fineAnno.valore), totMarzo = marzo?.totali.valore ?? 0;
  const amazon = stazioni.filter((s) => s.station !== "GLS"), tot = totaleFerie(amazon);
  const busta = stazioni.reduce((a, s) => (s.busta > a ? s.busta : a), "");
  const BUSTE = "/personale-buste?scheda=ferie";
  const giorniMarzo = marzo ? Math.ceil((Date.parse(marzo.scadenza + "T23:59:59Z") - Date.now()) / 864e5) : null;
  const unita = (s: (typeof stazioni)[number]) => (s.unita === "GG" ? "gg" : "h");

  return (
    <div className="space-y-6">
      <PageHeader pagina="/costi/ferie" title="Ferie e permessi" subtitle="Le ferie e i permessi non ancora fatti: quante ore, quanto valgono, cosa scade a marzo." />
      <p className="text-sm"><Link className="font-semibold text-brand underline" href={BUSTE}>Quante ne ha ogni persona →</Link></p>

      <section className="space-y-3">
        <h2 className="text-[19px] font-semibold">In sintesi<Guida cosa="Quanto valgono le ferie, i ROL e le ex festività che i dipendenti non hanno ancora fatto: oggi, a fine anno e quelli in scadenza a marzo." da={DA} come="Per ogni persona: saldo positivo × valore di un giorno di ferie o di un'ora di ROL ed ex festività (file CDL; chi non c'è vale la media della station). Al 31/12 = saldo di oggi + quanto matura al mese × mesi che mancano. GLS senza valore: nel file dei costi non c'è." perche="Le ferie e i permessi non fatti sono soldi che l'azienda deve: o si fanno fare o si pagano." /></h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <NumeroDettaglio etichetta="Quanto valgono oggi" valore={eur(Math.round(totOggi))} href="#station" anteprima={stazioni.filter((s) => s.oggi.valore !== null).map((s) => [s.station, eur(s.oggi.valore)])}
            sotto={busta ? `buste fino a ${nomeMese(busta)}, più il tracking` : "non c'è ancora nessuna busta"}
            guida={{ cosa: "Il valore dei saldi positivi di ferie, ROL ed ex festività di oggi.", da: DA, come: "Saldo × valore di un giorno o di un'ora nel file CDL, persona per persona.", perche: "È il debito di oggi." }} />
          <NumeroDettaglio etichetta="Quanto varranno al 31/12" valore={eur(Math.round(totAnno))} href="#station" anteprima={stazioni.filter((s) => s.fineAnno.valore !== null).map((s) => [s.station, eur(s.fineAnno.valore)])}
            sotto={totOggi ? <Quota valore={totAnno - totOggi} base={totOggi} su="in più rispetto a oggi" /> : undefined}
            guida={{ cosa: "Il valore previsto a fine anno se nessuno fa altre ferie.", da: DA, come: "Saldo di oggi + maturato al mese × mesi che mancano al 31/12.", perche: "Per programmare le ferie prima che il debito cresca." }} />
          <NumeroDettaglio etichetta={marzo ? `ROL ed ex festività da fare entro il ${gg(marzo.scadenza)}` : "ROL ed ex festività in scadenza"} valore={marzo ? `${n1(marzo.totali.rol + marzo.totali.exfest)} h` : "—"} href={`${BUSTE}#rol-exf`} tono={marzo?.totali.persone ? (giorniMarzo !== null && giorniMarzo <= 31 ? "danger" : "warn") : undefined}
            anteprima={stazioni.filter((s) => s.marzo.persone).map((s) => [s.station, `${n1(s.marzo.rol + s.marzo.exfest)} h`])}
            sotto={marzo ? `${marzo.totali.persone} persone, ${eur(totMarzo)}${giorniMarzo !== null ? `. Mancano ${giorniMarzo} giorni` : ""}` : "si guarda da dicembre a marzo"}
            guida={{ cosa: `ROL ed ex festività ${marzo ? `del ${marzo.anno} ` : ""}ancora da fare: entro il 31 marzo, altrimenti si pagano nella busta di aprile.`, da: DA, come: "Fino alla busta di dicembre: residuo previsto al 31/12. Da gennaio: saldo in busta meno il maturato del nuovo anno.", perche: "Quelli non fatti diventano soldi in busta ad aprile." }} />
        </div>
      </section>

      <section id="station" className="space-y-3">
        <h2 className="text-[19px] font-semibold">Station per station<Guida cosa="Per ogni station: persone, saldi di oggi e al 31/12, valore e ROL ed ex festività da fare entro marzo." da={DA} come="Solo saldi positivi (chi è sotto zero è contato a parte). Accanto al numero c'è l'unità delle ferie: giorni (gg) o ore (h). Percentuale in piccolo: la station sul valore totale. Il totale in fondo è solo di Amazon: i due appalti non si sommano." perche="Per vedere dove si accumulano le ferie." /></h2>
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <ThSpiegato cosa="La station (GLS = autisti GLS)." da="le buste">Station</ThSpiegato>
                <ThSpiegato className="text-right" cosa="I dipendenti nell'ultima busta." da="le buste">Persone</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ferie residue oggi (giorni o ore)." come="Saldo in busta meno quelle già segnate nel tracking e non ancora in busta." da="buste e tracking">Ferie oggi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="ROL residui oggi, in ore." da="buste e tracking">ROL oggi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ex festività residue oggi, in ore." da="buste e tracking">Ex fest. oggi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Quanto valgono i saldi di oggi." come="Saldo × valore di un giorno o di un'ora." da="file dei costi delle persone (CDL)">Valore oggi</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ferie, ROL ed ex festività previsti al 31/12." come="Oggi + maturato al mese × mesi che mancano." da="buste">Al 31/12</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Valore previsto al 31/12." da="file dei costi delle persone (CDL)">Valore al 31/12</ThSpiegato>
                <ThSpiegato className="text-right" cosa="ROL ed ex festività da fare entro il 31 marzo, altrimenti pagati ad aprile." come="Ore e persone, con il valore." da="buste">Entro il 31/03</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Persone con almeno un saldo sotto zero (ferie o permessi fatti in anticipo)." da="le buste">Sotto zero</ThSpiegato>
              </tr>
            </thead>
            <tbody>
              {stazioni.map((s) => (
                <tr key={s.station}>
                  <td className="font-semibold"><Link className="text-brand hover:underline" href={`${BUSTE}&station=${s.station}#ferie-persone`}>{s.station}</Link></td>
                  <td className="text-right font-mono">{s.persone}</td>
                  <td className="text-right font-mono">{n1(s.oggi.ferie)} {unita(s)}</td>
                  <td className="text-right font-mono">{n1(s.oggi.rol)} h</td>
                  <td className="text-right font-mono">{n1(s.oggi.exfest)} h</td>
                  <td className="text-right font-mono">{eur(s.oggi.valore)}<Quota className="block" valore={s.oggi.valore} base={totOggi} su="del totale" /></td>
                  <td className="text-right font-mono text-sm">{n1(s.fineAnno.ferie)} {unita(s)}<span className="block">{n1(s.fineAnno.rol)} h ROL · {n1(s.fineAnno.exfest)} h ex f.</span></td>
                  <td className="text-right font-mono">{eur(s.fineAnno.valore)}<Quota className="block" valore={s.fineAnno.valore} base={totAnno} su="del totale" /></td>
                  <td className="text-right font-mono">{s.marzo.persone ? <>{n1(s.marzo.rol + s.marzo.exfest)} h<span className="block text-xs text-ink-muted">{s.marzo.persone} persone · {eur(s.marzo.valore)}</span></> : "—"}</td>
                  <td className={`text-right font-mono ${s.negativi ? "text-warn" : ""}`}>{s.negativi || "—"}</td>
                </tr>
              ))}
            </tbody>
            {/* solo Amazon: i due appalti non si sommano, e la riga di GLS è già il suo totale */}
            {tot && <tfoot><tr className="font-semibold">
              <td>Totale Amazon</td><td className="text-right font-mono">{tot.persone}</td>
              <td className="text-right font-mono">{n1(tot.oggi.ferie)} {unita(amazon[0])}</td><td className="text-right font-mono">{n1(tot.oggi.rol)} h</td><td className="text-right font-mono">{n1(tot.oggi.exfest)} h</td>
              <td className="text-right font-mono">{eur(tot.oggi.valore)}</td>
              <td className="text-right font-mono text-sm">{n1(tot.fineAnno.ferie)} {unita(amazon[0])}<span className="block">{n1(tot.fineAnno.rol)} h ROL · {n1(tot.fineAnno.exfest)} h ex f.</span></td>
              <td className="text-right font-mono">{eur(tot.fineAnno.valore)}</td>
              <td className="text-right font-mono">{tot.marzo.persone ? <>{n1(tot.marzo.rol + tot.marzo.exfest)} h<span className="block text-xs text-ink-muted">{tot.marzo.persone} persone · {eur(tot.marzo.valore)}</span></> : "—"}</td>
              <td className="text-right font-mono">{tot.negativi || "—"}</td>
            </tr></tfoot>}
          </table>
        </div>
        <p className="text-sm text-ink-muted">I somministrati non ci sono: ferie e permessi li paga l&apos;agenzia ogni mese.</p>
      </section>
    </div>
  );
}
