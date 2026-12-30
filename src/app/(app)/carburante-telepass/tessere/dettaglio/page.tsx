import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { assertTessere } from "@/domain/carburante/accesso";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { GIRI_DAL } from "@/domain/carburante/giornale";
import { deiSuoi, esitoRifornimento, fraseDettaglio, giriStrani, kmDelGiro, kmNonScritti, type Esito } from "@/domain/carburante/furgone";
import { REGOLE_GIRI as G } from "@/domain/carburante/tessere";
import { datiDettaglio } from "@/lib/carburante/tessere";
import { isMese, meseScritto, meseSpostato } from "@/lib/mesi";

export const dynamic = "force-dynamic";
export const metadata = { title: "Gasolio di un furgone o di una tessera — FleetDSP" };

const INDIRIZZO = "/carburante-telepass/tessere/dettaglio";
const Q8 = "il file di Q8 del mese", GIRI = "il foglio dei giri della station";
const num = (x: number, d = 2) => x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" });
const gg = (g: string) => `${g.slice(8)}/${g.slice(5, 7)}`;
const COLORE: Record<Esito, string> = { si: "text-emerald-700", no: "text-danger", nonso: "text-ink-muted" };
const PAROLA: Record<Esito, string> = { si: "✓ Sì", no: "✗ No", nonso: "? Non so" };

/** I rifornimenti di un furgone (o di una tessera) in un mese, accanto al giornale di bordo (titolare 30/12/2026). */
export default async function DettaglioPage({ searchParams }: { searchParams: Promise<{ targa?: string; carta?: string; mese?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser();
  assertTessere(user);
  const targa = /^[A-Z]{2}\d{3}[A-Z]{2}$/.test(sp.targa ?? "") ? sp.targa! : undefined, carta = !targa && /^[A-Z]{2,4}\d{1,5}$/.test(sp.carta ?? "") ? sp.carta! : undefined;
  if (!isMese(sp.mese) || (!targa && !carta)) redirect("/carburante-telepass/tessere");
  const mese = sp.mese, { rifornimenti, giri } = await datiDettaglio({ mese, targa, carta });
  // chi guidava lo vede solo il titolare (deciso da lui); il foglio ha solo l'ID del portale, il nome viene dal giro di Amazon
  const ids = user.superAdmin ? [...new Set(giri.map((g) => g.autista).filter(Boolean))] : [];
  const nomi = new Map((ids.length ? await db.transporterAmazon.findMany({ where: { transporterId: { in: ids } }, select: { transporterId: true, nomeAmazon: true, nomePersona: true } }) : []).map((t) => [t.transporterId, t.nomePersona || t.nomeAmazon]));
  const suoi = deiSuoi(rifornimenti, targa), litri = suoi.reduce((a, r) => a + r.litri, 0), euro = suoi.reduce((a, r) => a + r.importo, 0), km = giri.reduce((a, g) => a + (kmDelGiro(g) ?? 0), 0), fuoriFoglio = targa ? kmNonScritti(giri) : 0;
  const altrui = rifornimenti.length - suoi.length, strani = targa ? giriStrani(giri) : [];
  const chi = targa ?? carta!, pan = carta ? [...new Set(rifornimenti.map((r) => r.pan))] : [], station = [...new Set([...giri, ...rifornimenti].map((x) => x.station))].join(", ");
  const verso = (m: string) => `${INDIRIZZO}?${new URLSearchParams({ ...(targa ? { targa } : { carta: carta! }), mese: m })}`;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/carburante-telepass/tessere/dettaglio" poi={chi} title={`${targa ? "Furgone" : "Tessera"} ${chi}, ${meseScritto(mese)}`} subtitle="I rifornimenti del mese accanto al giornale di bordo: i km tornano o no?" />
      <div className="flex flex-col gap-1.5">
        <p className="text-[19px] font-bold leading-snug md:text-[22px]">{fraseDettaglio(rifornimenti, targa)}</p>
        <p className="text-sm">{[station, pan.length ? `PAN ${pan.join(" e ")}` : "", `${num(litri, 0)} litri`, `${num(euro)} €`, giri.length ? `${num(km, 0)} km nei giri${fuoriFoglio ? ` più ${num(fuoriFoglio, 0)} non scritti` : ""}` : "nessun giro nel foglio", targa && km && litri ? `${num((km + fuoriFoglio) / litri, 1)} km con un litro` : ""].filter(Boolean).join(" · ")}</p>
        <div className="text-sm">La prova sono i km scritti alla pompa.<Guida cosa="Se ogni rifornimento l'ha fatto un furgone uscito quel giorno." da={`${Q8} e ${GIRI}`} come={`I km scritti alla pompa devono stare tra la partenza e l'arrivo del furgone, con ${G.kmMargine} km di margine, o in fila tra il giro prima e quello dopo del furgone della tessera. Sotto i ${num(G.kmMinimi, 0)} km non li considero scritti.`} perche="La tessera scritta nel foglio non basta: la mette una formula che parte dalla targa, non chi guida." /> {fuoriFoglio > 0 ? `I km non scritti sono quelli fatti tra un giro e l'altro: quei giri mancano dal foglio. ` : ""}I km li scrive chi fa gasolio: possono essere sbagliati. Prima di parlarne, chiedi alla station.</div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <Link className="btn-secondary" href="/carburante-telepass/tessere">← Tutte le tessere</Link>
          {meseSpostato(mese, -1) >= GIRI_DAL.slice(0, 7) && <Link className="btn-secondary" href={verso(meseSpostato(mese, -1))}>← {meseScritto(meseSpostato(mese, -1))}</Link>}
          <Link className="btn-secondary" href={verso(meseSpostato(mese, 1))}>{meseScritto(meseSpostato(mese, 1))} →</Link>
        </div>
      </div>
      {strani.length > 0 && <p className="rounded-control border border-warn bg-surface px-3 py-2 text-sm">Prima guarda il foglio dei giri: {strani.slice(0, 6).join("; ")}{strani.length > 6 ? `; e altri ${strani.length - 6}` : ""}. Quei km non li ho contati, quindi il furgone può sembrare che beva più del vero.</p>}

      <section id="rifornimenti" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-2 text-[17px] font-semibold">Rifornimenti</h2>
        {rifornimenti.length ? <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Quando è stata usata la tessera." da={Q8}>Giorno e ora</ThSpiegato>
            <ThSpiegato cosa="La tessera, con il suo PAN." da={Q8}>Tessera</ThSpiegato>
            <ThSpiegato cosa="Dove sta il distributore." da={Q8}>Distributore</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I chilometri scritti alla pompa da chi ha fatto gasolio." da={Q8}>Km alla pompa</ThSpiegato>
            <ThSpiegato cosa={targa ? "Se quel rifornimento l'ha fatto questo furgone." : "Se quel rifornimento l'ha fatto un furgone uscito quel giorno."} da={`${Q8} e ${GIRI}`} come="I km scritti alla pompa stanno tra partenza e arrivo del giro.">Torna?</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Litri messi." da={Q8}>Litri</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto è stato pagato, IVA compresa." da={Q8}>Euro</ThSpiegato>
          </tr></thead>
          <tbody>{rifornimenti.map((r) => {
            const e = esitoRifornimento(r, targa), suo = !targa || r.targa === targa;
            return (
              <tr key={r.carta + r.giorno + r.ora} className={suo ? "" : "text-ink-muted"}>
                <td className="whitespace-nowrap">{gg(r.giorno)} alle <b>{r.ora.slice(0, 5)}</b></td>
                <td>{r.carta} <span className="whitespace-nowrap text-xs">PAN {r.pan}</span></td>
                <td>{[r.citta, r.indirizzo].filter(Boolean).join(", ") || "—"}</td>
                <td className="text-right tabular-nums">{r.km ? num(r.km, 0) : "—"}</td>
                <td><b className={COLORE[e.esito]}>{PAROLA[e.esito]}</b>: {e.perche}{suo ? "" : " (litri non contati qui)"}</td>
                <td className="text-right tabular-nums">{num(r.litri)}</td>
                <td className="text-right tabular-nums">{num(r.importo)}</td>
              </tr>);
          })}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td>{suoi.length === 1 ? "un rifornimento" : `${suoi.length} rifornimenti`}</td><td>{altrui ? `più ${altrui} con i km di un altro furgone` : ""}</td><td /><td /><td className="text-right tabular-nums">{num(litri)}</td><td className="text-right tabular-nums">{num(euro)}</td></tr></tfoot>
        </table></div> : <p className="text-sm">Nel file di Q8 di {meseScritto(mese)} non c&apos;è niente.</p>}
      </section>

      <section id="giornale" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-2 text-[17px] font-semibold">Giornale di bordo</h2>
        {giri.length ? <div className="overflow-x-auto"><table className="table-base text-sm">
          <thead><tr>
            <ThSpiegato cosa="Il giorno del giro." da={GIRI}>Giorno</ThSpiegato>
            <ThSpiegato cosa="Il furgone uscito." da={GIRI}>Furgone</ThSpiegato>
            {user.superAdmin && <ThSpiegato cosa="Chi guidava. Lo vedi solo tu." da={GIRI} come="Il foglio ha l'ID di Amazon; il nome viene dai dati del portale. Senza ID, o con un ID che il sito non conosce, c'è un trattino.">Autista</ThSpiegato>}
            <ThSpiegato className="text-right" cosa="I km alla partenza." da={GIRI}>Partenza</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I km all'arrivo." da={GIRI}>Arrivo</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanti km ha fatto." da={GIRI} come={`Arrivo meno partenza. Oltre ${G.kmGiroMax} km, o con l'arrivo prima della partenza, è scritto male e non si conta.`}>Km</ThSpiegato>
            <ThSpiegato cosa="La tessera assegnata a quel furgone." da={GIRI} come="La mette una formula che parte dalla targa: dice quale tessera doveva esserci, non quale è stata usata.">Tessera assegnata</ThSpiegato>
            <ThSpiegato className="text-right" cosa="I litri messi quel giorno." da={Q8} come="Solo i rifornimenti contati qui sopra.">Litri del giorno</ThSpiegato>
          </tr></thead>
          <tbody>{giri.map((g, i) => {
            const delGiorno = i === 0 || giri[i - 1].giorno !== g.giorno ? suoi.filter((r) => r.giorno === g.giorno).reduce((a, r) => a + r.litri, 0) : 0, k = kmDelGiro(g);
            return (
              <tr key={i}>
                <td className="whitespace-nowrap">{gg(g.giorno)}</td><td className="font-semibold">{g.targa}</td>
                {user.superAdmin && <td>{nomi.get(g.autista) ?? "—"}</td>}
                <td className="text-right tabular-nums">{g.kmDa === null ? "—" : num(g.kmDa, 0)}</td><td className="text-right tabular-nums">{g.kmA === null ? "—" : num(g.kmA, 0)}</td>
                <td className="text-right tabular-nums">{k === null ? "—" : num(k, 0)}</td>
                <td>{g.pan ? <>{g.carta ?? ""} <span className="whitespace-nowrap text-xs">PAN {g.pan}</span></> : "non scritta"}</td>
                <td className="text-right tabular-nums">{delGiorno ? num(delGiorno) : "—"}</td>
              </tr>);
          })}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale</td><td>{giri.length === 1 ? "un giro" : `${giri.length} giri`}</td>{user.superAdmin && <td />}<td /><td /><td className="text-right tabular-nums">{num(km, 0)}</td><td /><td className="text-right tabular-nums">{num(suoi.filter((r) => giri.some((g) => g.giorno === r.giorno)).reduce((a, r) => a + r.litri, 0))}</td></tr></tfoot>
        </table></div> : <p className="text-sm">Nei fogli dei giri di {meseScritto(mese)} {targa ? "questo furgone" : "questa tessera"} non c&apos;è.</p>}
      </section>
    </div>
  );
}
