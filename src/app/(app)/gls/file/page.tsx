import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { SelettoreMese } from "@/components/SelettoreMese";
import { etichettaMese } from "@/lib/mesi";
import { requireFileGls, statoFileGls, type FileInArchivio } from "@/lib/gls/file";
import { CASELLE, NOME_TIPO, QUANDO_MANDATO, SIGLA_TIPO, fraseManca, lunga, periodoScritto, type TipoFile } from "@/domain/gls/fileGls";
import { CaricaFileGls } from "./CaricaFileGls";
import { Conferma } from "./Conferma";
import { NonCe } from "./NonCe";
import { PreferitoBettermile } from "./PreferitoBettermile";
import { statoBm } from "@/lib/gls/bettermile";
import { fraseLive } from "@/app/giro-bettermile/sintesi";
import { pulsantiGls } from "../../schedeGls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Carica i file GLS — FleetDSP" };

const oggiRoma = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
const quando = (d: Date) => d.toLocaleString("it-IT", { timeZone: "Europe/Rome", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
const giornoScritto = (d: string) => `${GIORNI[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8)}/${d.slice(5, 7)}`;
const STATO: Record<string, { testo: string; classe: string }> = {
  VALIDO: { testo: "in uso", classe: "text-ok" }, SOSTITUITO: { testo: "sostituito da uno più nuovo", classe: "text-ink-muted" },
  DA_VERIFICARE: { testo: "da guardare", classe: "text-warn" }, NON_ENTRATO: { testo: "non salvato", classe: "text-danger" },
};
const nomeTipo = (t: string) => NOME_TIPO[t as TipoFile] ?? (t === "ILLEGGIBILE" ? "Non si legge" : t);

export default async function FileGlsPage({ searchParams }: { searchParams: Promise<{ mese?: string }> }) {
  const user = await requireFileGls();
  const oggi = oggiRoma(), sp = await searchParams;
  const mese = /^\d{4}-\d{2}$/.test(sp.mese ?? "") ? sp.mese! : oggi.slice(0, 7);
  const [s, bm] = await Promise.all([statoFileGls(mese, oggi), statoBm(oggi).catch(() => null)]);
  const conBuchi = s.giorni.filter((g) => g.manca.length).reverse();
  const nomeMese = etichettaMese(mese).toLowerCase();
  const pulsanti = pulsantiGls(user, [...(user.superAdmin ? [{ href: "/costi/gls/mandati", nome: "Penali e mandati GLS" }] : []), { href: "/presenze/gls", nome: "Presenze GLS" }]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/file" title="Carica i file GLS"
        subtitle="I file di ogni giorno: quali mancano e dove trascinarli." />
      <div className="flex flex-wrap items-end gap-3">
        <SelettoreMese value={mese} href="/gls/file" da="2026-01" mesiAvanti={0} ricorda={false} />
        {pulsanti.length > 0 && <div className="flex flex-wrap gap-2 text-sm">{pulsanti.map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}</div>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <a href="#manca" className={`card flex flex-col gap-0.5 p-4 hover:border-brand ${s.mancanti ? "border-danger" : ""}`}><span className="text-sm font-semibold text-ink-muted">File che mancano</span><span className={`text-[26px] font-bold leading-tight ${s.mancanti ? "text-danger" : ""}`}>{n(s.mancanti)}</span><span className="text-xs text-ink-muted">a {nomeMese}, fino a ieri</span></a>
        <a href="#manca" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Giorni completi</span><span className="text-[26px] font-bold leading-tight">{n(s.completi)} <span className="text-base font-semibold text-ink-muted">su {n(s.giorni.length)}</span></span><span className="text-xs text-ink-muted">con tutti i file</span></a>
        <a href={s.daVerificare.length ? "#verificare" : "#archivio"} className={`card flex flex-col gap-0.5 p-4 hover:border-brand ${s.daVerificare.length ? "border-warn" : ""}`}><span className="text-sm font-semibold text-ink-muted">Da guardare</span><span className={`text-[26px] font-bold leading-tight ${s.daVerificare.length ? "text-warn" : ""}`}>{n(s.daVerificare.length)}</span><span className="text-xs text-ink-muted">{s.daVerificare.length ? "un controllo non torna: fuori dai numeri" : "nessun file da ricontrollare"}</span></a>
        <a href="#archivio" className="card flex flex-col gap-0.5 p-4 hover:border-brand"><span className="text-sm font-semibold text-ink-muted">Previsioni di GLS fino al</span><span className="text-[26px] font-bold leading-tight">{s.forecastFinoAl ? lunga(s.forecastFinoAl) : "—"}</span><span className={`text-xs ${s.forecastFinoAl && s.forecastFinoAl >= oggi ? "text-ink-muted" : "text-warn"}`}>{!s.forecastFinoAl ? "manca il file" : s.forecastFinoAl >= oggi ? "ci sono anche i prossimi giorni" : "serve il file nuovo, quando GLS lo manda"}</span></a>
      </div>

      <section id="carica" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-2 text-[19px] font-semibold">Carica i file<Guida cosa="La zona dove trascinare i file di GLS: uno, tanti insieme, o uno zip con le cartelle." da="Le stampe e i file Excel del deposito di Castel Maggiore, che stanno nelle cartelle di OneDrive." come="Il sito apre ogni file e capisce che cos'è da quello che c'è dentro, mai dal nome; la data è quella scritta dentro. Poi lo rilegge, rifà i controlli (per esempio: le righe lette devono essere quante il file dice nei suoi totali) e risponde file per file. Lo stesso file non si carica due volte; un file nuovo per lo stesso giorno prende il posto del vecchio, che resta in archivio." perche="Chi carica non deve sapere che tipo di file ha in mano né rinominarlo: basta trascinarlo." /></h2>
        <p className="mb-3 text-sm text-ink-muted">I file stanno nelle cartelle di OneDrive: trascinali da lì, anche tutti insieme in uno zip.</p>
        <CaricaFileGls />
      </section>

      <section id="oggi" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">I giri di oggi, da Bettermile<Guida cosa="Un preferito del browser che legge i giri in corso di GLS e ne porta qui i numeri provvisori." da="Bettermile, il portale dove GLS segue i giri, con il tuo accesso." come="Prima legge i giri di oggi: rotte, spedizioni affidate e consegnate finora. Li mostra il widget del telefono. Poi legge i giorni passati, uno alla volta, per disegnare le zone. I numeri ufficiali restano quelli del mandato: niente di qui li cambia." perche="Il mandato arriva il giorno dopo. Bettermile tiene un mese solo: un giorno non letto in tempo si perde." /></h2>
        <p className="mb-1 text-sm">{!bm ? "Non riesco a leggere l'ultima lettura: ricarica la pagina." : bm.live ? fraseLive(bm.live) : "Oggi nessuno li ha ancora letti."}</p>
        {bm && <p className="mb-3 text-sm text-ink-muted">{bm.daLeggere ? <>Giorni passati da leggere: <b className="text-ink">{n(bm.daLeggere)}</b>. Il {lunga(bm.primo!)} è il primo che sparisce dal portale.</> : "I giorni passati ci sono tutti."}</p>}
        <PreferitoBettermile />
        <p className="mt-3 text-xs text-ink-muted">Trascinalo nella barra dei preferiti, una volta sola. Poi entra in Bettermile e premilo lì.</p>
      </section>

      <section id="manca" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 text-[19px] font-semibold">Che cosa manca a {nomeMese}<Guida cosa="Per ogni giorno lavorato fino a ieri, quali dei sei file ci sono e quali no." da="I file caricati qui sopra." come={`Si guardano i giorni da lunedì a venerdì, senza i festivi, più i sabati in cui c'è almeno un file. Il sabato le stampe di consegne e ritiri non si aspettano. Il mandato: ${QUANDO_MANDATO}. Un file che per un giorno non esiste si segna «Non c'è» e non conta più tra i mancanti: nelle medie e nella giornata tipo quel giorno non entra. Si può rimettere, e se poi il file arriva vale il file. Mandato, consegne e ritiri: c'è il file di quel giorno. Log e report sono un file solo che cresce: la casella è verde se l'ultimo caricato ha la riga di quel giorno compilata.`} perche="Con un giorno incompleto i numeri di GLS hanno dei buchi." /></h2>
        {s.giorni.length === 0 ? <p className="text-sm text-ink-muted">{etichettaMese(mese)}: nessun giorno di lavoro fino a ieri.</p> : conBuchi.length === 0 ? (
          <p className="rounded-control bg-ok-soft px-4 py-3 text-sm text-ok">✓ A {nomeMese} non manca niente, fino a ieri.</p>
        ) : (
          <>
            <p className="mb-3 text-sm text-ink-muted">{conBuchi.length === 1 ? "Manca qualcosa in un giorno" : `Manca qualcosa in ${n(conBuchi.length)} giorni`}. Tocca un giorno per sapere quali file cercare. Se un file di quel giorno non esiste, premi «Non c'è».</p>
            <ul className="flex flex-col gap-2">
              {conBuchi.slice(0, 31).map((g, i) => (
                <li key={g.giorno}>
                  {/* i due giorni più recenti aperti; gli altri mostrano le caselle e si aprono per sapere che file cercare */}
                  <details open={i < 2} className="rounded-control border border-line p-3">
                    <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1.5">
                      <b className="w-20">{giornoScritto(g.giorno)}</b>
                      {CASELLE.map((c) => { const grigio = g.nonCe.includes(c) || g.nonPrevisti.includes(c); return <span key={c} title={g.nonCe.includes(c) ? "segnato «non c'è»" : g.nonPrevisti.includes(c) ? "il sabato non è previsto" : undefined} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${g.ha[c] ? "bg-ok-soft text-ok" : grigio ? "bg-surface-sunken text-ink-muted" : "bg-danger-soft text-danger"}`}>{g.ha[c] ? "✓" : grigio ? "–" : "✗"} {SIGLA_TIPO[c]}</span>; })}
                    </summary>
                    <ul className="mt-2 flex flex-col gap-1 text-sm">
                      {g.manca.map((c) => { const f = fraseManca(c, g.giorno); return <li key={c} className="flex flex-wrap items-center gap-x-2 gap-y-1"><span>Manca <b className="break-all">{f.nome}</b>: {f.cosa}.</span><NonCe giorno={g.giorno} tipi={[c]} assente piccolo>Non c&apos;è</NonCe></li>; })}
                      {g.nonPrevisti.length > 0 && <li className="text-ink-muted">Il sabato non si aspettano: {g.nonPrevisti.map((c) => SIGLA_TIPO[c].toLowerCase()).join(", ")}.</li>}
                      {g.nonCe.map((c) => <li key={c} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted"><span>{SIGLA_TIPO[c]}: segnato «non c&apos;è».</span><NonCe giorno={g.giorno} tipi={[c]} assente={false} piccolo>Rimetti tra i mancanti</NonCe></li>)}
                    </ul>
                    {g.manca.length > 1 && <div className="mt-2"><NonCe giorno={g.giorno} tipi={g.manca} assente piccolo>Di questo giorno non ho nessuno di questi {g.manca.length} file</NonCe></div>}
                  </details>
                </li>
              ))}
            </ul>
          </>
        )}
        {s.segnati.length > 0 && (
          <details className="mt-3 rounded-control border border-line p-3 text-sm">
            <summary className="cursor-pointer font-semibold">File segnati «non c&apos;è» a {nomeMese}: {n(s.segnati.length)}</summary>
            <p className="mt-2 text-ink-muted">Non contano tra i mancanti. Se il file poi arriva, caricalo: vale il file.</p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {s.segnati.map((x) => <li key={`${x.giorno}|${x.tipo}`} className="flex flex-wrap items-center gap-x-2 gap-y-1"><span><b>{giornoScritto(x.giorno)}</b> · {SIGLA_TIPO[x.tipo]}{x.da ? ` · segnato da ${x.da}` : ""}</span><NonCe giorno={x.giorno} tipi={[x.tipo]} assente={false} piccolo>Rimetti tra i mancanti</NonCe></li>)}
            </ul>
          </details>
        )}
      </section>

      {s.daVerificare.length > 0 && (
        <section id="verificare" className="card scroll-mt-28 border-warn p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Da guardare<Guida cosa="I file che il sito ha letto ma che non passano uno dei loro controlli." da="I file caricati qui sopra." come="Ogni tipo di file ha i suoi controlli: per esempio, nelle consegne le righe lette per autista devono essere quante il file scrive in «Totale Sped. in Consegna». Se un controllo non torna il file resta in archivio, ma non entra nei numeri." perche="Meglio un giorno senza dato che un giorno con un dato sbagliato. Si rimedia caricando il file giusto; oppure il titolare lo conferma così com'è." /></h2>
          <ul className="flex flex-col gap-3">
            {s.daVerificare.map((f) => (
              <li key={f.id} className="rounded-control bg-warn-soft p-3 text-sm">
                <p><b>{nomeTipo(f.tipo)}</b> {periodoScritto(f.dal, f.al)} · <span className="break-all">{f.nome}</span> · caricato da {f.caricatoDa ?? "—"} il {quando(f.caricatoIl)}</p>
                {f.frasi.map((x, i) => <p key={i}>{x}</p>)}
                <p className="mt-1 text-ink-muted">Carica il file giusto di quel giorno: prende il posto di questo.{user.superAdmin ? "" : " Oppure può confermarlo il titolare."}</p>
                {user.superAdmin && f.dal && <div className="mt-2"><Conferma id={f.id} /></div>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <Esplodi id="archivio" titolo="Gli ultimi file caricati" riassunto={<>{n(s.inArchivio)} file in archivio, più i mandati. Mandati fino al <b className="text-ink">{s.mandatiFinoAl ? lunga(s.mandatiFinoAl) : "—"}</b>.</>}>
        <p className="mb-3 flex items-center text-sm text-ink-muted">Gli ultimi 40, dal più recente. Gli originali restano sempre in archivio.<Guida cosa="Gli ultimi file arrivati, con il tipo, il giorno o il periodo e lo stato." da="I file caricati qui e i mandati." come="«In uso» = è il file che vale per i suoi giorni. «Sostituito» = ne è arrivato uno più nuovo per lo stesso giorno: resta in archivio. «Da guardare» = letto, ma fuori dai numeri." perche="Serve a sapere chi ha caricato che cosa, e a ritrovare l'originale se un numero non torna." /></p>
        <div className="overflow-x-auto">
          <table className="table" data-tabella-intera>
            <thead><tr><th>Caricato</th><th>Tipo</th><th>Giorno o periodo</th><th>File</th><th className="text-right">Righe</th><th>Stato</th>{user.superAdmin && <th>Originale</th>}</tr></thead>
            <tbody>
              {s.recenti.map((f: FileInArchivio) => (
                <tr key={`${f.mandato ? "m" : "g"}${f.id}`}>
                  <td className="whitespace-nowrap">{quando(f.caricatoIl)}<br /><span className="text-xs text-ink-muted">{f.caricatoDa ?? "—"}</span></td>
                  <td>{nomeTipo(f.tipo)}</td>
                  <td className="whitespace-nowrap">{f.dal ? (f.al && f.al !== f.dal ? `${lunga(f.dal)} – ${lunga(f.al)}` : lunga(f.dal)) : "—"}</td>
                  <td className="break-all">{f.nome}</td>
                  <td className="text-right font-mono">{f.righe === null ? "—" : n(f.righe)}</td>
                  <td className={STATO[f.stato]?.classe ?? ""}>{STATO[f.stato]?.testo ?? f.stato}</td>
                  {user.superAdmin && <td>{f.mandato ? <span className="text-ink-muted">nei mandati</span> : <a className="underline" href={`/api/gls/file/${f.id}`}>Scarica</a>}</td>}
                </tr>
              ))}
              {s.recenti.length === 0 && <tr><td colSpan={user.superAdmin ? 7 : 6} className="text-ink-muted">Ancora nessun file.</td></tr>}
            </tbody>
          </table>
        </div>
      </Esplodi>
    </div>
  );
}
