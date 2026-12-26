/**
 * I numeri del sito dentro le fermate (titolare 17/12/2026: «con i dati che abbiamo lo puoi customizzare su Amazon e GLS?»).
 * Li vede solo chi può: il titolare, chi coordina il giro del portale e chi ha una station (la sua). Totali di station
 * sull'anno, mai persone né mesi singoli; quello che manca è «—», non zero.
 */
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import type { DatoSito } from "@/domain/corsi/percorso";
import type { DatiSito } from "@/lib/corsi/sicurezza";

const it = (n: number | null) => (n === null ? "—" : n.toLocaleString("it-IT", { useGrouping: "always" }));
const mese = (m: string | null) => (m ? new Date(`${m}-15T12:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric", timeZone: "Europe/Rome" }) : "—");
const giorno = (g: string | null) => (g ? g.split("-").reverse().join("/") : "—");
const somma = (v: (number | null)[]) => (v.some((x) => x === null) ? null : v.reduce<number>((a, b) => a + (b ?? 0), 0));
const Riquadro = ({ titolo, guida, sotto, children }: { titolo: string; guida: React.ReactNode; sotto: string; children: React.ReactNode }) => (
  <figure className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
    <figcaption className="flex items-center gap-1 text-sm font-semibold"><span className="rounded bg-surface-sunken px-1.5 py-0.5 text-xs font-bold uppercase tracking-wide">Da noi</span> {titolo} {guida}</figcaption>
    <div className="overflow-x-auto">{children}</div>
    <p className="text-xs text-ink-muted">{sotto}</p>
  </figure>
);

export function DatiDelSito({ dato, d }: { dato: DatoSito; d: DatiSito }) {
  if (dato === "infortuni" && d.infortuni) {
    const r = d.infortuni.righe, nascoste = r.some((x) => x.giorni === null);
    return (
      <Riquadro titolo={`Giorni di infortunio nel ${d.anno}`} sotto={`Dalle buste paga, fino a ${mese(d.infortuni.finoAl)}. ${nascoste ? "«—» = meno di 3 persone o dato che manca: non si mostra. " : ""}Sono giorni di calendario in busta: non si confrontano uno a uno con i giorni persi di HSE.`}
        guida={<Guida cosa="Per ogni station i giorni di infortunio dell'anno e quante persone li hanno avuti." da="Buste paga del sito: assenze e infortuni per persona e mese." come="Somma dei giorni di infortunio di dipendenti e somministrati della station, da gennaio all'ultima busta caricata. Sotto le 3 persone il numero non si mostra." perche="Per vedere i numeri di HSE con i nostri accanto. Li vedono solo il titolare, chi segue il giro del portale e chi coordina la station." fonte={{ href: "/personale-assenze", nome: "Malattie e infortuni" }} />}>
        <table className="table-base text-sm" data-tabella="larga">
          <thead><tr><th>Station</th><ThSpiegato className="text-right" cosa="Giorni di infortunio dell'anno." come="Somma dei giorni in busta." da="Buste paga.">Giorni</ThSpiegato><ThSpiegato className="text-right" cosa="Persone con almeno un giorno di infortunio nell'anno." da="Buste paga.">Persone</ThSpiegato></tr></thead>
          <tbody>{r.map((x) => <tr key={x.station}><td className="font-medium">{x.station}</td><td className="text-right font-mono">{it(x.giorni)}</td><td className="text-right font-mono">{it(x.persone)}</td></tr>)}</tbody>
          {r.length > 1 && <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{it(somma(r.map((x) => x.giorni)))}</td><td className="text-right font-mono">{it(somma(r.map((x) => x.persone)))}</td></tr></tfoot>}
        </table>
      </Riquadro>
    );
  }
  if (dato === "nuovi" && d.nuovi) {
    const r = d.nuovi.righe;
    return (
      <Riquadro titolo={`Arrivati dal 1° settembre ${d.anno}`} sotto={`Dipendenti dal file HR di ${mese(d.nuovi.organico)}${d.nuovi.std ? `; somministrati dal file dell'agenzia del ${giorno(d.nuovi.std)}` : "; il file dei somministrati manca"}. Sono le persone a cui serve l'affiancamento.`}
        guida={<Guida cosa="Per ogni station quante persone sono entrate da settembre: dipendenti assunti e somministrati al primo contratto." da="Organico HR dell'ultimo mese caricato e file dei somministrati dell'agenzia." come="Dipendenti con data di assunzione dal 1° settembre; somministrati il cui primo contratto parte dal 1° settembre." perche="Chi è arrivato nel peak è quello che HSE chiede di affiancare." fonte={{ href: "/personale-buste", nome: "Buste paga" }} />}>
        <table className="table-base text-sm [&_td]:max-sm:px-2 [&_th]:max-sm:px-2" data-tabella="larga">
          <thead><tr><th>Station</th><ThSpiegato className="text-right" cosa="Dipendenti (SIC) assunti dal 1° settembre." da="File HR dell'organico.">SIC</ThSpiegato><ThSpiegato className="text-right" cosa="Somministrati (STD) al primo contratto dal 1° settembre." da="File dell'agenzia.">STD</ThSpiegato><ThSpiegato className="text-right" cosa="Dipendenti più somministrati." come="Somma delle due colonne.">Totale</ThSpiegato></tr></thead>
          <tbody>{r.map((x) => <tr key={x.station}><td className="font-medium">{x.station}</td><td className="text-right font-mono">{it(x.sic)}</td><td className="text-right font-mono">{it(x.std)}</td><td className="text-right font-mono">{it(x.std === null ? null : x.sic + x.std)}</td></tr>)}</tbody>
          {r.length > 1 && <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{it(somma(r.map((x) => x.sic)))}</td><td className="text-right font-mono">{it(somma(r.map((x) => x.std)))}</td><td className="text-right font-mono">{it(somma(r.map((x) => (x.std === null ? null : x.sic + x.std))))}</td></tr></tfoot>}
        </table>
      </Riquadro>
    );
  }
  if (dato === "dvic" && d.dvic) {
    const r = d.dvic.righe, valori = r.map((x) => x.valore).filter((v): v is number => v !== null);
    const pct = (v: number | null) => (v === null ? "—" : `${(v <= 1 ? v * 100 : v).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })}%`);
    return (
      <Riquadro titolo="Controllo giornaliero del furgone, secondo Amazon" sotto={`Settimana ${d.dvic.settimana}. Valore e giudizio sono quelli di Amazon: il sito non li ricalcola.`}
        guida={<Guida cosa="Per ogni station quanti controlli giornalieri del furgone sono stati fatti bene, su quelli dovuti, nell'ultima settimana misurata." da="Scorecard di Amazon, letta dal giro del portale." come="È la percentuale che dà Amazon, con il suo giudizio. Nell'ultima riga la station più bassa: una media tra station non avrebbe senso." perche="È la nostra «checklist mezzi»: la fermata dice che dove si controlla di più ci si fa meno male." fonte={{ href: "/qualita-amazon", nome: "Come ci giudica Amazon" }} />}>
        <table className="table-base text-sm" data-tabella="larga">
          <thead><tr><th>Station</th><ThSpiegato className="text-right" cosa="Controlli giornalieri fatti bene, su quelli dovuti." da="Scorecard di Amazon.">Controlli fatti</ThSpiegato><ThSpiegato cosa="Il giudizio che Amazon dà a quel valore." da="Scorecard di Amazon.">Giudizio</ThSpiegato></tr></thead>
          <tbody>{r.map((x) => <tr key={x.station}><td className="font-medium">{x.station}</td><td className="text-right font-mono">{pct(x.valore)}</td><td>{x.giudizio ?? "—"}</td></tr>)}</tbody>
          {r.length > 1 && <tfoot><tr className="font-semibold"><td>La più bassa</td><td className="text-right font-mono">{valori.length ? pct(Math.min(...valori)) : "—"}</td><td /></tr></tfoot>}
        </table>
      </Riquadro>
    );
  }
  return null;
}
