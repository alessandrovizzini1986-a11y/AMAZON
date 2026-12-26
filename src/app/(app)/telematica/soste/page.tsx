import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { percorsoMenu } from "@/components/navModel";
import { Esplodi } from "@/components/Esplodi";
import { Guida } from "@/components/Guida";
import { SelettoreMese } from "@/components/SelettoreMese";
import { ThSpiegato } from "@/components/ThSpiegato";
import { giornoRoma } from "@/domain/telematica";
import { festiviGls } from "@/lib/gls/file";
import { isMese, meseScritto, meseSpostato } from "@/lib/mesi";
import { datiSoste } from "@/lib/telematica/soste";
import { quante } from "@/domain/righeTotale";
import { SosteClient, type RigaSosta } from "./SosteClient";
import { fraseCopertura, fraseSoste, giornoPrima } from "./sintesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Soste del giro — FleetDSP" };

const DA_LOG = `il log di GLS caricato in ${percorsoMenu("/gls/file")}`;

/** Furgoni che durante il giro si fermano vicino a casa di chi guida, o a lungo altrove (richiesta n. 13 del sito). Solo il super admin. */
export default async function SosteGiroPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams, oggi = giornoRoma(new Date()), ieri = giornoPrima(oggi);
  // di base il mese di ieri: il primo del mese si guarda ancora quello appena finito
  const mese = isMese(sp.mese) ? sp.mese : ieri.slice(0, 7);
  const d = await datiSoste(mese);
  const ieriLavorativo = new Date(ieri + "T12:00:00Z").getUTCDay() !== 0 && !festiviGls(Number(ieri.slice(0, 4))).has(ieri);
  const righe: RigaSosta[] = d.soste.map(({ creatoIl: _c, aggiornatoDa: _a, ...s }) => s);
  const ignoti = [...new Set(d.ignoti.map((x) => x.targa ?? ""))].map((targa) => { const sue = d.ignoti.filter((x) => (x.targa ?? "") === targa); return { targa, giorni: [...new Set(sue.map((x) => x.data))], uscite: sue.length }; }).sort((a, b) => b.uscite - a.uscite || a.targa.localeCompare(b.targa));
  const amazon = d.stations.filter((s) => s !== "GLS");
  const frase = fraseSoste({ mese, oggi, soste: d.soste, giorni: d.giorni, scaricati: d.scaricati, ieriLavorativo });
  // se di questo mese non lo so dire, un tocco porta al mese prima
  const prima = meseSpostato(mese, -1), offriPrima = frase.startsWith("Non so dirlo") && !!d.primoMese && prima >= d.primoMese;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/telematica/soste" title="Soste del giro" subtitle={`${amazon.length ? "Furgoni" : "Solo furgoni di GLS"}: chi nel giro si ferma vicino a casa, o a lungo altrove.`} />
      <SelettoreMese value={mese} href="/telematica/soste" da={d.primoMese ?? "2026-08"} mesiAvanti={0} ricorda={false} />
      <div className="flex flex-col gap-1.5">
        <p className="text-[19px] font-bold leading-snug md:text-[22px]">{frase}</p>
        {offriPrima && <p className="text-sm"><Link href={`/telematica/soste?mese=${prima}`} className="font-semibold text-brand underline">Guarda {meseScritto(prima)} →</Link></p>}
        <div className="text-sm">{fraseCopertura(d.giorni)}<Guida cosa="Di quante uscite dei furgoni di GLS il sito ha anche il percorso del GPS." da={`${DA_LOG} (una riga per palmare e giro) e la telematica dei furgoni.`} come="Un'uscita è vista se quel giorno la targa scritta nel log ha un percorso di almeno un chilometro." perche="Le soste si trovano solo dove il GPS c'è. Un autista che non compare in questa pagina può semplicemente guidare un furgone senza GPS." /></div>
        <p className="text-sm text-ink-muted">È un segnale, non una colpa: a metà giornata può essere la pausa. Guarda l&apos;ora prima di parlarne.</p>
      </div>
      <SosteClient key={mese} righe={righe} mese={mese} conCasa={d.conCasa} sa={{ casa: d.giorni.some((g) => g.conCasa > 0), lunghe: d.cercate }} />
      <Esplodi id="ignoti" titolo="Autisti che non riconosco" riassunto={d.ignoti.length ? `${quante(d.ignoti.length, "uscita", "uscite")} del mese: nel log c'è un nome che non è di nessuno che conosco` : d.giorni.some((g) => g.note > 0) ? "nessuno: ho riconosciuto tutti i nomi del log" : "di questo mese non ho ancora riconosciuto nessuno"}>
        <div className="mb-2 text-sm text-ink-muted">Il nome scritto nel log non lo salvo: per vedere chi era, apri il log di quel giorno alla riga di quella targa.<Guida cosa="Le uscite in cui il nome scritto nel log non è di nessun dipendente e di nessun somministrato di GLS che il sito conosce, o è di due persone." da={`${DA_LOG}, confrontato con le buste e con i contratti dei somministrati di GLS.`} come="Il nome deve avere le stesse parole, in qualunque ordine e senza badare agli accenti. Se è scritto sbagliato nel log, correggilo lì e ricarica il file: rifaccio anche i giorni vecchi, finché ho i loro percorsi (120 giorni)." perche="Di queste uscite non so chi guidava, quindi non posso dire se si è fermato vicino a casa." /></div>
        {ignoti.length > 0 && (
          <div className="overflow-x-auto"><table className="table-base text-sm">
            <thead><tr>
              <ThSpiegato cosa="La targa scritta nel log." da={DA_LOG}>Targa</ThSpiegato>
              <ThSpiegato cosa="I giorni del mese con un nome che non riconosco." da={DA_LOG}>Giorni</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Quante uscite sono (un palmare e un giro)." da={DA_LOG}>Uscite</ThSpiegato>
            </tr></thead>
            <tbody>{ignoti.map((x) => <tr key={x.targa}><td className="font-mono">{x.targa || "senza targa"}</td><td>{x.giorni.map((g) => Number(g.slice(8))).join(", ")}</td><td className="text-right tabular-nums">{x.uscite}</td></tr>)}</tbody>
            <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(ignoti.length, "targa", "targhe")}</td><td className="text-right tabular-nums">{d.ignoti.length}</td></tr></tfoot>
          </table></div>
        )}
      </Esplodi>
      <Esplodi id="come" titolo="Come le trovo" riassunto={`vicino a casa da ${d.soglie.casaMinuti} minuti, soste lunghe da ${d.soglie.lungaMinuti}`}>
        <ul className="list-disc space-y-1.5 pl-5 text-sm">
          <li>Guardo le soste tra la prima partenza e l&apos;ultimo rientro. Il deposito, i parcheggi e le officine non contano.</li>
          <li><strong>Vicino a casa</strong>: almeno {d.soglie.casaMinuti} minuti nella via di casa di chi guidava quel furgone quel giorno{d.soglie.casaMetri > 0 ? `, o in una via entro ${d.soglie.casaMetri} metri` : ""}. La casa degli altri autisti non conta: lì si passa per consegnare.</li>
          <li><strong>Sosta lunga</strong>: almeno {d.soglie.lungaMinuti} minuti in un altro posto.</li>
          <li>La casa la conosco solo per i dipendenti, dalle buste: via e comune, senza numero civico. Dei somministrati vedo solo le soste lunghe.</li>
          <li>Chi guidava lo dice il log di GLS, non il GPS. Se quel giorno il furgone ha avuto due autisti, vale quello del giro in corso a quell&apos;ora; se non si capisce, la sosta resta senza nome.</li>
          {amazon.length > 0 && <li>Per {amazon.join(", ")} non so chi guidava: lì trovo solo le soste lunghe.</li>}
          <li>Le cerco ogni notte negli ultimi 7 giorni, e ogni volta che arriva il log di GLS. Se il log arriva tardi rifaccio anche i giorni vecchi, fino a 120. Le soste restano qui 24 mesi.</li>
          <li>Di quelle che hai già guardato non cambio niente, tranne gli orari, nemmeno se poi il log viene corretto.</li>
          <li>Minuti e metri si cambiano in Configurazione, «Soste del giro».</li>
        </ul>
      </Esplodi>
    </div>
  );
}
