import Link from "next/link";
import { requireSuperAdmin } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { Tabs } from "../../fatture-amazon/Tabs";
import { percorsoMenu } from "@/components/navModel";
import { DS_FATTURATO } from "@/domain/fatture/fatturato";
/** Station con buste in archivio: le DS Amazon e GLS (autisti e coordinatori; gli addetti movimentazione non si caricano). */
const STATION_BUSTE = [...DS_FATTURATO, "GLS"];
import { ASSENZE_NON_RETRIBUITE, TIPI_TRATTENUTA, type TipoTrattenuta } from "@/domain/personale/controlliBuste";
import { datiAnomalie, datiAssenze, datiCarenza, datiCarenzaStation, datiForfait, datiRottaStd, datiTrattenute, type Anomalia } from "@/lib/personale/controlliBuste";
import { datiMalattiaPagata } from "@/lib/personale/malattiaPagata";
import { giorniInParole, type MalattiaPagata } from "@/domain/personale/malattiaPagata";
import { ExportControlli } from "./ExportControlli";
import { SegnaCaso } from "@/components/SegnaCaso";
import { chiaveCaso, statoPerChiave, type ControlloCaso } from "@/domain/casi";
import { statiCasi } from "@/lib/casi";
import { db } from "@/lib/db";
import { diversi, quante, sommaDi, totaliPerAppalto } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Controlli sulle buste — FleetDSP" };

const MESI = ["", "gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
const mm = (m: string) => `${MESI[Number(m.slice(5, 7))]} ${m.slice(2, 4)}`;
/** Quanti casi ha la tabella: quelli già gestiti restano in elenco, ma i numeri in alto non li contano. */
const casi = (n: number, gestiti: number) => `${quante(n, "caso", "casi")}${gestiti ? `, di cui ${gestiti} già ${gestiti === 1 ? "gestito" : "gestiti"}` : ""}`;
const num = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: "always" }));
const data = (s: string | null) => (s ? s.split("-").reverse().join("/") : "—");
const ARCHIVIO = "l'archivio dei cedolini: le voci e il calendario di ogni cedolino letto dai PDF dei LUL";
/** Righe mostrate subito nelle tabelle lunghe. */
const RIGHE_SUBITO = 60;
const VISTE = [
  ["forfait", "Straordinario a forfait", "chi ha il forfait non deve avere anche straordinari pagati"],
  ["assenze", "Assenze non retribuite", "sospensioni e permessi non retribuiti: sono stati tolti dalla paga?"],
  ["anomalie", "Buste da guardare", "netto a zero, buste dopo l'uscita, troppe trasferte"],
  ["malattia", "Malattia pagata come lavoro", "malattia nel tracking, ma in busta quel giorno risulta lavorato"],
  ["carenza", "Carenza di malattia", "dalla quarta malattia breve accanto a un riposo, dove l'ufficio paghe la riduce"],
  ["std", "Somministrati: costo per rotta", "quanto costa ognuno, per ogni giorno lavorato"],
  ["trattenute", "Multe, danni e trattenute", "persona per persona, tutto l'anno"],
] as const;

type G = { cosa: string; da: string; come?: string; perche?: string };
/** Tessera di sintesi; con `href` (l'ancora della tabella sotto) il numero porta alle righe che lo compongono. */
function Tessera({ l, v, rosso, g, href }: { l: string; v: string; rosso?: boolean; g: G; href?: string }) {
  const n = <div className={`mt-1 text-xl font-bold tabular-nums md:text-2xl ${rosso ? "text-danger" : ""}`}>{v}{href && <span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span>}</div>;
  return <div className="card relative p-4 hover:border-brand"><div className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l}<span className="relative z-10 focus-within:z-20 hover:z-20"><Guida {...g} /></span></div>{href ? <a href={href} className="block after:absolute after:inset-0 after:content-[''] hover:underline" aria-label={`${l}: ${v}. Apri le righe`}>{n}</a> : n}</div>;
}
function Sezione({ titolo, g, nota, children, id }: { titolo: string; g: G; nota?: React.ReactNode; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-4 card p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">{titolo}<Guida {...g} /></h2>
      {nota && <p className="mt-1 text-xs text-ink-muted">{nota}</p>}
      <div className="mt-2 max-h-[40rem] overflow-auto">{children}</div>
    </section>
  );
}
const cedolino = (id: string, nome: string) => <Link className="font-semibold text-brand underline" href={`/personale-buste/archivio?id=${id}`}>{nome || "(senza nome)"}</Link>;
/** Il cedolino di una persona in un mese (codice + mese della busta): l'Archivio lo apre da sé. */
const hrefBusta = (codice: string, mese: string, gruppo?: string) => `/personale-buste/archivio?${new URLSearchParams({ codice, mese, ...(gruppo ? { gruppo } : {}) })}`;
const cedolinoDi = (codice: string, mese: string, nome: string, gruppo?: string) => <Link className="font-semibold text-brand underline" href={hrefBusta(codice, mese, gruppo)}>{nome || "(senza nome)"}</Link>;
/** Righe sull'anno: il nome apre l'Archivio con tutti i cedolini della persona (ricerca per codice). */
const persona = (codice: string, nome: string, gruppo?: string) => <Link className="font-semibold text-brand underline" href={`/personale-buste/archivio?${new URLSearchParams({ codice, ...(gruppo ? { gruppo } : {}) })}`}>{nome || "(senza nome)"}</Link>;

/** La riga dei totali: Amazon e GLS su due righe quando ci sono tutti e due, mai insieme. */
function Piede<T extends { station: string }>({ righe, celle }: { righe: T[]; celle: (g: T[]) => React.ReactNode }) {
  if (!righe.length) return null;
  return <tfoot>{totaliPerAppalto(righe, (r) => r.station === "GLS").map(({ nome, righe: g }) => <tr key={nome} className="font-semibold"><td>{nome}</td>{celle(g)}</tr>)}</tfoot>;
}

export default async function ControlliBustePage({ searchParams }: { searchParams: Promise<{ vista?: string; station?: string; gruppo?: string; anno?: string; tutte?: string }> }) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const vista = VISTE.some(([v]) => v === sp.vista) ? sp.vista! : "forfait";
  const station = STATION_BUSTE.includes(sp.station ?? "") ? sp.station! : "";
  // anno predefinito: quello dell'ultima busta in archivio (a gennaio restano visibili le buste dell'anno appena chiuso)
  const ultima = await db.bustaCedolino.findFirst({ orderBy: { meseBusta: "desc" }, select: { meseBusta: true } }).catch(() => null);
  const annoUltimo = ultima ? Number(ultima.meseBusta.slice(0, 4)) : new Date().getFullYear();
  const anno = /^20\d\d$/.test(sp.anno ?? "") ? Number(sp.anno) : annoUltimo;
  const url = (p: Record<string, string>) => `/personale-buste/controlli?${new URLSearchParams({ vista, station: station || "tutte", anno: String(anno), ...p })}`;
  const pill = (attivo: boolean) => `inline-flex min-h-10 items-center rounded-full border px-4 py-1 text-sm font-semibold ${attivo ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const diQui = <T extends { station: string }>(xs: T[]) => (station ? xs.filter((x) => x.station === station) : xs);
  const dove = station || "tutte le station";
  // cosa è già stato gestito: i casi gestiti restano in elenco, in fondo e in chiaro, ma non contano tra gli aperti
  const salvati = await statiCasi();
  const stato = (c: ControlloCaso) => { const m = statoPerChiave(salvati, c); return { di: (k: string) => m[k], gestito: (k: string) => m[k]?.stato === "GESTITO" }; };
  const primaAperti = <T,>(xs: T[], gestito: (x: T) => boolean) => [...xs.filter((x) => !gestito(x)), ...xs.filter(gestito)];
  const GESTITI = " Un caso segnato come gestito resta in fondo, più chiaro, e non conta più.";

  // tabelle lunghe: a video le prime righe, il resto con "Mostra tutte" (?tutte=1), scritto sopra la tabella perché il riquadro scorre. Tessere, totali ed Excel contano sempre tutte le righe.
  const mostraTutte = sp.tutte === "1";
  const prime = <T,>(xs: T[]) => (mostraTutte ? xs : xs.slice(0, RIGHE_SUBITO));
  const altre = (n: number, p: Record<string, string> = {}) => !mostraTutte && n > RIGHE_SUBITO && (
    <p className="mb-2 flex flex-wrap items-center gap-3 text-sm text-ink-muted">Vedi le prime {RIGHE_SUBITO} di {n}. I numeri in alto e l&apos;Excel le contano tutte. <Link className="btn-secondary" href={url({ ...p, tutte: "1" })} scroll={false}>Mostra tutte le {n} righe</Link></p>
  );
  let corpo: React.ReactNode, nExcel = 0; // nExcel = quante righe avrà l'Excel (le righe si leggono al clic: vedi actions.ts)
  if (vista === "forfait") {
    const f = await datiForfait(anno);
    const sf = stato("FORFAIT"), kf = (x: { codice: string; mese: string }) => chiaveCaso.forfait(x);
    const errTutti = primaAperti(diQui(f.conErrore), (x) => sf.gestito(kf(x))), err = errTutti.filter((x) => !sf.gestito(kf(x))), pers = diQui(f.persone), tutte = diQui(f.righe);
    const pagati = err.reduce((s, x) => s + x.straordinari + x.supplementari, 0);
    const come = "Si prendono le persone che hanno almeno una volta la voce \"Straordinario a forfait\" pagata. Per ogni loro busta si sommano le voci con \"straordinario\", \"supplementare\" e \"maggiorazione\" nella descrizione.";
    nExcel = tutte.length;
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Persone con il forfait" href="#chi-forfait" v={num(pers.length, 0)} g={{ cosa: `Quante persone di ${dove} hanno avuto il forfait almeno in una busta del ${anno}.`, da: ARCHIVIO, come: "Conta chi ha la voce \"Straordinario a forfait\" con un importo." }} />
          <Tessera l="Buste con forfait" href="#chi-forfait" v={num(tutte.length, 0)} g={{ cosa: "Quante buste dell'anno contengono il forfait.", da: ARCHIVIO, come: "Una busta per persona e mese con la voce di forfait pagata. Tocca il numero per il riepilogo per persona («Chi ha il forfait»): il nome apre i suoi cedolini." }} />
          <Tessera l="Buste da contestare" href="#da-contestare" v={num(err.length, 0)} rosso={err.length > 0} g={{ cosa: "Buste in cui c'è il forfait e, insieme, straordinari o supplementari pagati.", da: ARCHIVIO, come, perche: "Il forfait copre già gli straordinari: se vengono pagati anche a ore, l'azienda paga due volte." }} />
          <Tessera l="Straordinari pagati in più" href="#da-contestare" v={`${num(pagati)} €`} rosso={pagati > 0} g={{ cosa: "La somma di straordinari e supplementari pagati nelle buste da contestare.", da: ARCHIVIO, come: "Somma delle competenze di quelle voci; le maggiorazioni non sono comprese.", perche: "È la cifra da far correggere all'ufficio paghe." }} />
        </div>
        <Sezione id="da-contestare" titolo="Buste da contestare" g={{ cosa: "Una riga per ogni busta con forfait e straordinari o supplementari pagati nello stesso mese. Il nome apre il cedolino.", da: ARCHIVIO, come, perche: "Sono i casi da segnalare all'ufficio paghe." }}
          nota={"Festivi e notti (maggiorazioni) sono a parte: valuta tu se spettano." + GESTITI}>
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th>Busta</th><th className="text-right">Forfait €</th><th className="text-right">Straordinari €</th><th className="text-right">Ore</th><th className="text-right">Supplementari €</th><th className="text-right">Maggiorazioni €</th><th>Voci pagate</th><th /></tr></thead>
            <tbody>
              {errTutti.map((x) => <tr key={`${x.codice}|${x.mese}`} className={sf.gestito(kf(x)) ? "opacity-60" : ""}><td>{cedolinoDi(x.codice, x.mese, x.nome)}</td><td>{x.station}</td><td>{mm(x.mese)}</td><td className="text-right font-mono">{num(x.forfait)}</td><td className="text-right font-mono font-semibold text-danger">{num(x.straordinari)}</td><td className="text-right font-mono">{num(x.oreStraordinari + x.oreSupplementari, 1)}</td><td className="text-right font-mono">{x.supplementari ? num(x.supplementari) : ""}</td><td className="text-right font-mono">{x.maggiorazioni ? num(x.maggiorazioni) : ""}</td><td className="text-xs">{x.voci.join(", ")}</td><td><SegnaCaso controllo="FORFAIT" chiave={kf(x)} titolo={`${x.nome} (${x.station}), busta ${x.mese.split("-").reverse().join("/")}`} stato={sf.di(kf(x))} /></td></tr>)}
              {!errTutti.length && <tr><td colSpan={10} className="text-ok">✓ Nessuna busta con forfait e straordinari pagati insieme, tra quelle in archivio.</td></tr>}
            </tbody>
            <Piede righe={errTutti} celle={(g) => <><td>{casi(g.length, g.filter((x) => sf.gestito(kf(x))).length)}</td><td></td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.forfait))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.straordinari))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.oreStraordinari + x.oreSupplementari), 1)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.supplementari))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.maggiorazioni))}</td><td></td><td></td></>} />
          </table>
        </Sezione>
        <Sezione id="chi-forfait" titolo={`Chi ha il forfait, ${anno}`} g={{ cosa: "Il riepilogo dell'anno per ogni persona con il forfait. Il nome apre tutti i suoi cedolini.", da: ARCHIVIO, come: "Somma mese per mese di forfait, straordinari, supplementari e maggiorazioni; \"mesi con errore\" conta le buste da contestare.", perche: "Per vedere se il problema è di una persona o di tutti." }}
          nota="Chi dovrebbe avere il forfait ma non ha la voce in busta qui non c'è.">
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Mesi con forfait</th><th className="text-right">Forfait pagato €</th><th className="text-right">Straordinari pagati €</th><th className="text-right">Supplementari €</th><th className="text-right">Maggiorazioni €</th><th className="text-right">Mesi con errore</th></tr></thead>
            <tbody>{pers.map((p) => <tr key={p.codice}><td>{persona(p.codice, p.nome)}</td><td>{p.station}</td><td className="text-right font-mono">{p.mesiForfait}</td><td className="text-right font-mono">{num(p.forfait)}</td><td className={`text-right font-mono ${p.straordinari ? "font-semibold text-danger" : ""}`}>{num(p.straordinari)}</td><td className="text-right font-mono">{num(p.supplementari)}</td><td className="text-right font-mono">{num(p.maggiorazioni)}</td><td className="text-right font-mono">{p.mesiConErrore || ""}</td></tr>)}</tbody>
            <Piede righe={pers} celle={(g) => <><td>{quante(g.length, "persona", "persone")}</td><td className="text-right font-mono">{sommaDi(g, (p) => p.mesiForfait)}</td><td className="text-right font-mono">{num(sommaDi(g, (p) => p.forfait))}</td><td className="text-right font-mono">{num(sommaDi(g, (p) => p.straordinari))}</td><td className="text-right font-mono">{num(sommaDi(g, (p) => p.supplementari))}</td><td className="text-right font-mono">{num(sommaDi(g, (p) => p.maggiorazioni))}</td><td className="text-right font-mono">{sommaDi(g, (p) => p.mesiConErrore)}</td></>} />
          </table>
        </Sezione>
      </>
    );
  } else if (vista === "assenze") {
    const a = diQui(await datiAssenze(anno));
    const sa = stato("ASSENZE"), ka = (x: { codice: string; famiglia: string }) => chiaveCaso.assenza(x, anno);
    const segTutti = primaAperti(a.filter((x) => x.segnale), (x) => sa.gestito(ka(x))), seg = segTutti.filter((x) => !sa.gestito(ka(x))), mai = seg.filter((x) => x.segnale === "mai trattenuta");
    const da = "l'archivio dei cedolini: il calendario del LUL per le ore di assenza e le voci del cedolino per le trattenute";
    const come = "Per persona e tipo di assenza si sommano, su tutto l'anno, le ore segnate in calendario e gli euro trattenuti in busta. Si guarda l'anno intero perché la trattenuta a volte arriva nella busta del mese dopo. \"Stima da recuperare\" = ore × valore di un'ora della persona (la voce \"Retribuzione\" più alta delle sue buste dell'anno ÷ 176, cioè 22 giorni da 8 ore, come fa la busta) meno quanto trattenuto. Se in busta non c'è la voce Retribuzione si usa il valore mediano di un'ora trattenuta negli altri casi dello stesso tipo.";
    const codici = Object.values(ASSENZE_NON_RETRIBUITE).map((f) => `${f.nome} (${f.codici.join(", ")})`).join("; ");
    const mesi = (codice: string, xs: string[]) => xs.map((m, i) => <span key={m}>{i > 0 && ", "}<Link className="underline hover:text-brand" href={hrefBusta(codice, m, "SIC")}>{mm(m)}</Link></span>);
    nExcel = a.length;
    const tab = (xs: typeof a, vuoto: string, conCaso = false) => (
      <table className="table-base text-sm">
        <thead><tr><th>Nome</th><th>Station</th><th>Assenza</th><th className="text-right">Giorni</th><th className="text-right">Ore</th><th className="text-right">Trattenuto €</th><th className="text-right">€ per ora</th><th className="text-right">Stima da recuperare €</th><th>Buste con l&apos;assenza</th><th>Buste con la trattenuta</th><th />{conCaso && <th />}</tr></thead>
        <tbody>
          {xs.map((x) => <tr key={`${x.codice}|${x.famiglia}`} className={conCaso && sa.gestito(ka(x)) ? "opacity-60" : ""}><td>{persona(x.codice, x.nome, "SIC")}</td><td>{x.station}</td><td>{ASSENZE_NON_RETRIBUITE[x.famiglia].nome}</td><td className="text-right font-mono">{x.giorni}</td><td className="text-right font-mono">{num(x.ore, 0)}</td><td className="text-right font-mono">{num(x.trattenuto)}</td><td className="text-right font-mono">{x.euroOra === null ? "—" : num(x.euroOra)}</td><td className={`text-right font-mono ${x.mancante ? "font-semibold text-danger" : ""}`}>{x.mancante ? num(x.mancante, 0) : ""}</td><td className="text-xs">{mesi(x.codice, x.mesiCalendario)}</td><td className="text-xs">{x.mesiTrattenuta.length ? mesi(x.codice, x.mesiTrattenuta) : "nessuna"}</td><td>{x.segnale && <span className="badge-warn">{x.segnale}</span>}</td>{conCaso && <td><SegnaCaso controllo="ASSENZE" chiave={ka(x)} titolo={`${x.nome} (${x.station}): ${ASSENZE_NON_RETRIBUITE[x.famiglia].nome.toLowerCase()}, ${x.segnale}`} stato={sa.di(ka(x))} /></td>}</tr>)}
          {!xs.length && <tr><td colSpan={12} className="text-ok">{vuoto}</td></tr>}
        </tbody>
        <Piede righe={xs} celle={(g) => <><td>{conCaso ? casi(g.length, g.filter((x) => sa.gestito(ka(x))).length) : quante(g.length, "caso", "casi")}</td><td>{quante(diversi(g, (x) => x.codice), "persona", "persone")}</td><td className="text-right font-mono">{sommaDi(g, (x) => x.giorni)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.ore), 0)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.trattenuto))}</td><td></td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.mancante), 0)}</td><td></td><td></td><td></td>{conCaso && <td></td>}</>} />
      </table>
    );
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Persone con assenze senza paga" href="#tutte-assenze" v={num(new Set(a.map((x) => x.codice)).size, 0)} g={{ cosa: `Dipendenti di ${dove} che nel ${anno} hanno in calendario sospensioni, permessi non retribuiti, assenze ingiustificate, aspettativa o sciopero.`, da, come: `Codici del calendario contati: ${codici}.` }} />
          <Tessera l="Mai trattenute" href="#assenze-pagate" v={num(mai.length, 0)} rosso={mai.length > 0} g={{ cosa: "Casi in cui l'assenza è in calendario ma in nessuna busta dell'anno c'è la trattenuta.", da, come, perche: "Sono giorni senza diritto alla paga che risultano pagati: è il caso da guardare per primo." }} />
          <Tessera l="Trattenute basse" href="#assenze-pagate" v={num(seg.length - mai.length, 0)} rosso={seg.length > mai.length} g={{ cosa: "Casi in cui la trattenuta c'è, ma vale molto meno delle ore di assenza.", da, come: come + " Bassa = sotto il 70% del valore delle ore.", perche: "Una parte dell'assenza può essere stata pagata." }} />
          <Tessera l="Stima da recuperare" href="#assenze-pagate" v={`${num(seg.reduce((s, x) => s + x.mancante, 0), 0)} €`} rosso={seg.length > 0} g={{ cosa: "Quanto, a stima, è stato pagato per ore che non andavano pagate.", da, come, perche: "È una stima per dare un ordine di grandezza: il conto preciso lo fa l'ufficio paghe." }} />
        </div>
        <Sezione id="assenze-pagate" titolo="Assenze pagate, da guardare" g={{ cosa: "Una riga per persona e tipo di assenza con un segnale. Le due ultime colonne dicono in quali buste c'è l'assenza in calendario e in quali la trattenuta: ogni mese apre quel cedolino. Il nome apre tutti i cedolini della persona.", da, come, perche: "Sono i casi da girare all'ufficio paghe: assenze senza diritto alla paga che non risultano tolte." }}
          nota={"Un'assenza dell'ultima busta può essere tolta in quella dopo, che non è ancora qui. La sospensione cautelare non è contata: si paga." + GESTITI}>
          {tab(segTutti, "✓ Tutte le assenze senza paga trovate nelle buste risultano tolte.", true)}
        </Sezione>
        <Sezione id="tutte-assenze" titolo={`Tutte le assenze senza paga, ${anno}`} g={{ cosa: "Tutte le persone con assenze senza paga, anche quelle trattenute correttamente. Il nome e i mesi aprono i cedolini.", da, come, perche: "Per controllare un caso che non ha il segnale e vedere quanto vale un'ora trattenuta." }}>
          {tab(a, "Nessuna assenza senza paga nei calendari delle buste in archivio.")}
        </Sezione>
      </>
    );
  } else if (vista === "anomalie") {
    const a = await datiAnomalie(anno);
    const sn = stato("NETTO"), sc = stato("CESSATI"), st = stato("TRASFERTE"), kb = (x: Anomalia) => chiaveCaso.busta(x);
    const neT = primaAperti(diQui(a.netto), (x) => sn.gestito(kb(x))), ceT = primaAperti(diQui(a.cessati), (x) => sc.gestito(kb(x))), trT = primaAperti(diQui(a.trasferte), (x) => st.gestito(kb(x)));
    const ne = neT.filter((x) => !sn.gestito(kb(x))), ce = ceT.filter((x) => !sc.gestito(kb(x))), tr = trT.filter((x) => !st.gestito(kb(x)));
    const caso = (c: ControlloCaso, s: ReturnType<typeof stato>, x: Anomalia) => <td><SegnaCaso controllo={c} chiave={kb(x)} titolo={`${x.nome} (${x.station}), busta ${x.mese.split("-").reverse().join("/")}`} stato={s.di(kb(x))} /></td>;
    const nota = "Sono segnali, non errori certi: tocca il nome e guarda il cedolino." + GESTITI;
    nExcel = ne.length + ce.length + tr.length;
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Tessera l="Netto zero o negativo" href="#netto" v={num(ne.length, 0)} rosso={ne.length > 0} g={{ cosa: "Buste con competenze ma con netto a zero o sotto zero.", da: ARCHIVIO, come: "Netto in busta ≤ 0 e totale competenze > 0.", perche: "Può essere normale (assenza lunga, pignoramenti) oppure esserci un importo da recuperare." }} />
          <Tessera l="Buste dopo l'uscita" href="#cessati" v={num(ce.length, 0)} rosso={ce.length > 0} g={{ cosa: "Buste con importi emesse oltre un mese dopo la data di uscita scritta in busta.", da: ARCHIVIO, come: "Mese della busta successivo al mese dopo la cessazione.", perche: "Spesso sono conguagli o TFR, ma una busta piena a chi non c'è più sarebbe un errore." }} />
          <Tessera l="Più trasferte che giorni" href="#trasferte" v={num(tr.length, 0)} rosso={tr.length > 0} g={{ cosa: "Buste dei dipendenti con più giorni di trasferta pagati dei giorni lavorati nel calendario.", da: ARCHIVIO, come: "Somma dei giorni delle voci di trasferta contro i giorni con ore nel calendario del mese di lavoro.", perche: "La trasferta spetta solo nei giorni lavorati." }} />
        </div>
        <Sezione id="netto" titolo="Netto zero o negativo" nota={nota} g={{ cosa: "Buste con competenze e netto a zero o negativo.", da: ARCHIVIO, come: "Netto ≤ 0 e competenze > 0.", perche: "Per capire se c'è un importo da recuperare dal lavoratore." }}>
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Gruppo</th><th>Station</th><th>Busta</th><th className="text-right">Competenze €</th><th className="text-right">Trattenute €</th><th className="text-right">Netto €</th><th /></tr></thead>
            <tbody>{neT.map((x) => <tr key={x.id} className={sn.gestito(kb(x)) ? "opacity-60" : ""}><td>{cedolino(x.id, x.nome)}</td><td>{x.gruppo}</td><td>{x.station}</td><td>{mm(x.mese)}</td><td className="text-right font-mono">{num(x.competenze)}</td><td className="text-right font-mono">{num(x.trattenute)}</td><td className="text-right font-mono font-semibold text-danger">{num(x.netto)}</td>{caso("NETTO", sn, x)}</tr>)}{!neT.length && <tr><td colSpan={8} className="text-ok">✓ Nessuna busta a zero o sotto, tra quelle in archivio.</td></tr>}</tbody>
            <Piede righe={neT} celle={(g) => <><td></td><td></td><td>{casi(g.length, g.filter((x) => sn.gestito(kb(x))).length)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.competenze))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.trattenute))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.netto))}</td><td></td></>} />
          </table>
        </Sezione>
        <Sezione id="cessati" titolo="Buste dopo l'uscita" nota={nota} g={{ cosa: "Buste con importi a persone uscite da più di un mese.", da: ARCHIVIO, come: "Mese della busta oltre il mese successivo alla data di cessazione.", perche: "Per distinguere i conguagli dovuti da pagamenti non dovuti." }}>
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Gruppo</th><th>Station</th><th>Uscito il</th><th>Busta</th><th className="text-right">Competenze €</th><th className="text-right">Netto €</th><th /></tr></thead>
            <tbody>{ceT.map((x) => <tr key={x.id} className={sc.gestito(kb(x)) ? "opacity-60" : ""}><td>{cedolino(x.id, x.nome)}</td><td>{x.gruppo}</td><td>{x.station}</td><td>{data(x.cessatoIl)}</td><td>{mm(x.mese)}</td><td className="text-right font-mono">{num(x.competenze)}</td><td className="text-right font-mono">{num(x.netto)}</td>{caso("CESSATI", sc, x)}</tr>)}{!ceT.length && <tr><td colSpan={8} className="text-ok">✓ Nessuna busta dopo l'uscita, tra quelle in archivio.</td></tr>}</tbody>
            <Piede righe={ceT} celle={(g) => <><td></td><td></td><td></td><td>{casi(g.length, g.filter((x) => sc.gestito(kb(x))).length)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.competenze))}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.netto))}</td><td></td></>} />
          </table>
        </Sezione>
        <Sezione id="trasferte" titolo="Trasferte pagate per più giorni di quelli lavorati" nota={nota} g={{ cosa: "Buste dei dipendenti con più giorni di trasferta che giorni lavorati.", da: ARCHIVIO, come: "Giorni delle voci di trasferta contro i giorni con ore nel calendario.", perche: "La differenza è trasferta pagata senza un giorno di lavoro corrispondente." }}>
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th>Busta</th><th className="text-right">Giorni di trasferta</th><th className="text-right">Giorni lavorati</th><th className="text-right">Trasferte pagate €</th><th /></tr></thead>
            <tbody>{trT.map((x) => <tr key={x.id} className={st.gestito(kb(x)) ? "opacity-60" : ""}><td>{cedolino(x.id, x.nome)}</td><td>{x.station}</td><td>{mm(x.mese)}</td><td className="text-right font-mono font-semibold text-danger">{x.giorniA}</td><td className="text-right font-mono">{x.giorniB}</td><td className="text-right font-mono">{num(x.importo)}</td>{caso("TRASFERTE", st, x)}</tr>)}{!trT.length && <tr><td colSpan={7} className="text-ok">✓ Nessuno ha più trasferte che giorni lavorati, tra le buste in archivio.</td></tr>}</tbody>
            <Piede righe={trT} celle={(g) => <><td></td><td>{casi(g.length, g.filter((x) => st.gestito(kb(x))).length)}</td><td className="text-right font-mono">{sommaDi(g, (x) => x.giorniA)}</td><td className="text-right font-mono">{sommaDi(g, (x) => x.giorniB)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.importo))}</td><td></td></>} />
          </table>
        </Sezione>
      </>
    );
  } else if (vista === "malattia") {
    const d = await datiMalattiaPagata(anno).catch(() => undefined);
    const sm = stato("MALATTIA_LAVORATA"), km = (x: MalattiaPagata) => chiaveCaso.busta({ ...x, gruppo: "SIC" });
    const tutti = primaAperti(diQui(d?.casi ?? []), (x) => sm.gestito(km(x))), ap = tutti.filter((x) => !sm.gestito(km(x)));
    const giorni = sommaDi(ap, (x) => x.giorni.length), conEuro = ap.filter((x) => x.euro !== null);
    const da = "i giorni del tracking salvati dai controlli delle presenze e il calendario dei cedolini in archivio (dipendenti delle 7 station Amazon)";
    const come = "Si confrontano giorno per giorno, per codice fiscale: nel tracking quel giorno c'è solo malattia, in busta ci sono ore di lavoro. Se quel giorno ha lavorato in un'altra station non è un caso.";
    const fin = d?.mesi.length ? `Confrontate ${num(d.confrontate, 0)} buste di tutte le station, lavoro di ${d.mesi.map(mm).join(", ")}.` : "";
    nExcel = ap.length;
    corpo = d === undefined ? <p className="card p-4" role="alert">In questo momento non riesco a leggere i dati. Ricarica la pagina.</p>
      : station === "GLS" ? <p className="card p-4">Per GLS non lo so: qui si confronta solo il tracking delle station Amazon.</p>
      : !d ? <p className="card p-4">Per il {anno} non lo so: manca un mese con i giorni del tracking e la busta insieme. I giorni del tracking ci sono da novembre 2026.</p> : (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Tessera l="Persone" href="#malattia" v={num(ap.length, 0)} rosso={ap.length > 0} g={{ cosa: "Persone in malattia nel tracking e al lavoro in busta, negli stessi giorni.", da, come }} />
          <Tessera l="Giorni" href="#malattia" v={num(giorni, 0)} rosso={giorni > 0} g={{ cosa: "Quanti giorni di malattia risultano lavorati in busta.", da, come }} />
          <Tessera l="Paga di quei giorni" href="#malattia" v={ap.length && !conEuro.length ? "—" : `${num(sommaDi(conEuro, (x) => x.euro ?? 0), 0)} €`} rosso={ap.length > 0} g={{ cosa: "Quanto valgono, circa, quei giorni pagati come lavoro.", da, come: "Paga di un giorno scritta in busta × giorni. Le trasferte non ci sono.", perche: "Non è tutto da recuperare: se la malattia vale, una parte della paga spetta lo stesso." }} />
        </div>
        <Sezione id="malattia" titolo="Malattia nel tracking, lavoro in busta" nota={`${fin} Il nome apre il cedolino.${GESTITI}`} g={{ cosa: "Una riga per persona e busta, con i giorni che non tornano.", da, come, perche: "Un giorno di malattia non è un giorno di lavoro: la trasferta non spetta e la busta segna una presenza che non c'è stata. Può anche essere sbagliato il tracking: guarda se quel giorno ha consegnato su Amazon." }}>
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th>Mese di lavoro</th><th>Busta</th><th>Giorni</th><th className="text-right">Quanti</th><th className="text-right">Ore in busta</th><th>Consegne su Amazon</th><th className="text-right">Paga €</th><th /></tr></thead>
            <tbody>{tutti.map((x) => <tr key={x.id} className={sm.gestito(km(x)) ? "opacity-60" : ""}><td>{cedolino(x.id, x.nome)}</td><td>{x.station}</td><td>{mm(x.meseLavoro)}</td><td>{mm(x.mese)}</td><td>{giorniInParole(x.giorni)}</td><td className="text-right font-mono font-semibold text-danger">{x.giorni.length}</td><td className="text-right font-mono">{num(x.ore, 1)}</td><td>{x.consegne === null ? "non lo so" : x.consegne === 0 ? "nessuna" : `in ${quante(x.consegne, "giorno", "giorni")}: controlla il tracking`}</td><td className="text-right font-mono">{num(x.euro)}</td><td><SegnaCaso controllo="MALATTIA_LAVORATA" chiave={km(x)} titolo={`${x.nome} (${x.station}), busta ${x.mese.split("-").reverse().join("/")}`} stato={sm.di(km(x))} /></td></tr>)}{!tutti.length && <tr><td colSpan={10} className="text-ok">✓ Nessuno, tra le buste confrontate.</td></tr>}</tbody>
            <Piede righe={tutti} celle={(g) => <><td></td><td></td><td></td><td>{casi(g.length, g.filter((x) => sm.gestito(km(x))).length)}</td><td className="text-right font-mono">{sommaDi(g, (x) => x.giorni.length)}</td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.ore), 1)}</td><td></td><td className="text-right font-mono">{num(sommaDi(g, (x) => x.euro ?? 0))}</td><td></td></>} />
          </table>
        </Sezione>
      </>
    );
  } else if (vista === "carenza") {
    const sk = stato("CARENZA"), kc = (x: { codice: string }) => chiaveCaso.carenza(x, anno);
    const [tutti, riep] = await Promise.all([datiCarenza(anno), datiCarenzaStation(anno)]);
    const c = diQui(tutti), stz = riep.station.filter((x) => !station || x.station === station);
    const segTutti = primaAperti(c.filter((x) => x.segnale), (x) => sk.gestito(kc(x))), seg = segTutti.filter((x) => !sk.gestito(kc(x)));
    const pot = c.filter((x) => x.potenziale > 0.5), potTot = pot.reduce((a, x) => a + x.potenziale, 0);
    const attive = riep.attive.join(", ") || "nessuna";
    const da = "l'archivio dei cedolini: le voci di carenza dei cedolini, che portano le date del certificato nella nota; i calendari dei LUL per i giorni di riposo; dove c'è, il registro dei certificati di malattia";
    const regola = "Regola del contratto (CCNL Logistica, art. 54 bis): per le malattie che iniziano il giorno prima o il giorno dopo una giornata non lavorativa, i primi tre giorni si pagano al 75% al quarto evento dell'anno, al 50% al quinto, al 25% al sesto e niente dal settimo. Non vale per ricoveri e patologie gravi né per le malattie con prognosi iniziale di almeno 7 giorni.";
    const nonDaSola = "La riduzione non scatta da sola: l'articolo la lega a una verifica fatta in azienda con i sindacati del territorio (commi 3 e 4), e i soldi trattenuti vanno redistribuiti con gli accordi dell'art. 38. Dove non è applicata, pagare al 100% è corretto; dove è applicata, quello che si trattiene non è un risparmio dell'azienda.";
    const come = "Un evento è una voce di carenza della busta, con le date del certificato scritte nella nota (voci con date attaccate = un evento). La regola lo conta se comincia accanto a un giorno di riposo del calendario, dura meno di 7 giorni e non è una continuazione o una ricaduta; dove c'è il certificato valgono il suo tipo e la sua prognosi. Dal quarto evento contato si confronta la percentuale dovuta con quella pagata. " + regola;
    const gg = (d: string) => d.slice(5).split("-").reverse().join("/");
    const passi = (x: (typeof c)[number], soloAttive: boolean) => x.daRidurre.filter((e) => e.attiva === soloAttive && e.inPiu > 0.5).map((e) => `${gg(e.inizio)}: ${e.percentuale}% dovuto, ${e.pagata}% pagato`).join("; ");
    nExcel = c.length;
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Persone con carenza" href="#carenza-tutti" v={num(c.length, 0)} g={{ cosa: `Dipendenti di ${dove} con almeno una carenza di malattia pagata nel ${anno}.`, da, come: "Conta le persone con una voce di carenza di malattia nelle buste dell'anno." }} />
          <Tessera l="Carenza piena pagata" href="#carenza-tutti" v={`${num(c.reduce((s, x) => s + x.pagatoPieno, 0), 0)} €`} g={{ cosa: "Quanto è stato pagato di carenza al 100%.", da: ARCHIVIO, come: "Somma delle voci di carenza di malattia pagate al 100% nelle buste dell'anno.", perche: "I primi tre giorni di ogni malattia sono a carico dell'azienda." }} />
          <Tessera l={`Da chiedere (${attive})`} href="#carenza-da-verificare" v={num(seg.length, 0)} rosso={seg.length > 0} g={{ cosa: `Persone delle station dove la riduzione è applicata (${attive}) con un evento dal quarto in poi pagato più della regola.`, da, come, perche: "Sono domande per l'ufficio paghe: di solito è un evento che loro non contano (una continuazione, una ricaduta, una prognosi di 7 giorni) e che dalle buste non si vede." }} />
          <Tessera l="Varrebbe nelle altre station" href="#carenza-station" v={`${num(potTot, 0)} €`} g={{ cosa: "Quanto si sarebbe trattenuto, a stima, applicando la regola anche nelle station dove oggi non è applicata.", da, come: "Per ogni evento dal quarto in poi: importo pagato × la parte che la regola non paga.", perche: "Non è un errore dell'ufficio paghe e non è un risparmio: serve a decidere se attivare la misura, e quei soldi vanno redistribuiti (art. 38)." }} />
        </div>
        <p role="note" className="rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">Oggi la riduzione è applicata a: <b>{attive}</b>. <b>Dove non è applicata, pagare al 100% è corretto.</b></p>
        <Esplodi titolo="Come funziona la riduzione (art. 54 bis)">
          <p className="text-sm">{regola}</p><p className="mt-2 text-sm">{nonDaSola}</p>
          <p className="mt-2 text-sm">Dove è applicata si cambia in {percorsoMenu("/config")}. Ho il certificato di {riep.conCertificato} malattie su {riep.eventi}; per le altre la durata è ricostruita dalle buste.</p>
        </Esplodi>
        <Sezione id="carenza-station" titolo="Dove si riduce e dove no, station per station" g={{ cosa: "Per ogni station: quante persone hanno almeno 4 eventi contati dalla regola, quanti eventi dal quarto in poi, quanti l'ufficio paghe ne ha ridotti e quanti ne ha pagati al 100%.", da, come: come + " «Ridotti» conta le voci al 75%, 25%, 37,5% e non retribuite; il 50% da solo è quasi sempre la metà paga dopo i mesi a paga intera, un'altra regola.", perche: "Si vede subito dove la misura è applicata e dove no: non è un errore di calcolo, è una misura accesa in una sede e non nelle altre." }}>
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr><th>Station</th><th>Riduzione applicata</th><th className="text-right">Persone con almeno 4 eventi</th><th className="text-right">Eventi dal quarto in poi</th><th className="text-right">Ridotti dall&apos;ufficio paghe</th><th className="text-right">Dal quarto, pagati al 100%</th><th className="text-right">Oltre la regola (stima) €</th></tr></thead>
            <tbody>{stz.map((x) => <tr key={x.station}><td className="font-semibold">{x.station}</td><td>{x.attiva ? <span className="badge-ok">sì</span> : "no"}</td><td className="text-right font-mono">{x.persone4}</td><td className="text-right font-mono">{x.eventiDal4}</td><td className="text-right font-mono">{x.ridotti}</td><td className="text-right font-mono">{x.pieni}</td><td className="text-right font-mono">{num(x.importo, 0)}</td></tr>)}</tbody>
            <tfoot><tr className="font-bold"><td>Totale</td><td></td><td className="text-right font-mono">{stz.reduce((a, x) => a + x.persone4, 0)}</td><td className="text-right font-mono">{stz.reduce((a, x) => a + x.eventiDal4, 0)}</td><td className="text-right font-mono">{stz.reduce((a, x) => a + x.ridotti, 0)}</td><td className="text-right font-mono">{stz.reduce((a, x) => a + x.pieni, 0)}</td><td className="text-right font-mono">{num(stz.reduce((a, x) => a + x.importo, 0), 0)}</td></tr></tfoot>
          </table>
        </Sezione>
        <Sezione id="carenza-da-verificare" titolo={`Da chiedere all'ufficio paghe (${attive})`} g={{ cosa: "Una riga per persona con almeno un evento dal quarto in poi pagato più della regola, in una station dove la riduzione è applicata. Per ogni evento: la data d'inizio, la percentuale dovuta e quella pagata. Il nome apre tutti i cedolini della persona.", da, come, perche: "Di solito l'ufficio paghe conta un evento in meno: il primo della lista è quello da chiedere, gli altri ne sono la conseguenza." }} nota="Dove ho i certificati, continuazioni, ricadute e prognosi di 7 giorni non ci sono già più.">
          {altre(segTutti.length)}
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Eventi</th><th className="text-right">Contati dalla regola</th><th>Eventi pagati più della regola</th><th className="text-right">Oltre la regola (stima) €</th><th /></tr></thead>
            <tbody>
              {prime(segTutti).map((x) => <tr key={x.codice} className={sk.gestito(kc(x)) ? "opacity-60" : ""}><td>{persona(x.codice, x.nome, "SIC")}</td><td>{x.station}</td><td className="text-right font-mono">{x.eventi}</td><td className="text-right font-mono">{x.aRidosso}</td><td className="text-xs">{passi(x, true)}</td><td className="text-right font-mono font-semibold text-danger">{num(x.inPiu)}</td><td><SegnaCaso controllo="CARENZA" chiave={kc(x)} titolo={`${x.nome} (${x.station}): carenza ${anno}`} stato={sk.di(kc(x))} /></td></tr>)}
              {!segTutti.length && <tr><td colSpan={7} className="text-ok">{stz.some((x) => x.attiva) ? "✓ Dove la riduzione è applicata risulta fatta." : "Qui la riduzione non è applicata: non c'è niente da chiedere."}</td></tr>}
            </tbody>
            {segTutti.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{segTutti.length} persone</td><td></td><td></td><td></td><td className="text-right font-mono">{num(segTutti.reduce((a, x) => a + x.inPiu, 0))}</td><td /></tr></tfoot>}
          </table>
        </Sezione>
        <Sezione id="carenza-potenziale" titolo="Nelle altre station: quanto varrebbe la riduzione" g={{ cosa: "Le persone delle station dove la riduzione non è applicata che hanno eventi dal quarto in poi: quanto si sarebbe trattenuto applicandola.", da, come, perche: "Non sono errori e non sono soldi da recuperare: è il peso della misura se si decide di attivarla, con la verifica sindacale che l'articolo chiede." }}>
          {altre(pot.length)}
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Eventi</th><th className="text-right">Contati dalla regola</th><th className="text-right">Dal quarto in poi</th><th className="text-right">Varrebbe (stima) €</th></tr></thead>
            <tbody>
              {prime(pot).map((x) => <tr key={x.codice}><td>{persona(x.codice, x.nome, "SIC")}</td><td>{x.station}</td><td className="text-right font-mono">{x.eventi}</td><td className={`text-right font-mono ${x.aRidosso >= 7 ? "font-semibold" : ""}`}>{x.aRidosso}</td><td className="text-right font-mono">{x.daRidurre.filter((e) => !e.attiva).length}</td><td className="text-right font-mono">{num(x.potenziale)}</td></tr>)}
              {!pot.length && <tr><td colSpan={6} className="text-ok">Nessuno, nelle buste in archivio.</td></tr>}
            </tbody>
            {pot.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{pot.length} persone</td><td className="text-right font-mono">{pot.reduce((a, x) => a + x.eventi, 0)}</td><td className="text-right font-mono">{pot.reduce((a, x) => a + x.aRidosso, 0)}</td><td className="text-right font-mono">{pot.reduce((a, x) => a + x.daRidurre.filter((e) => !e.attiva).length, 0)}</td><td className="text-right font-mono">{num(potTot)}</td></tr></tfoot>}
          </table>
        </Sezione>
        <Sezione id="carenza-tutti" titolo={`Carenza per persona, ${anno}`} g={{ cosa: "Tutte le persone con una carenza di malattia nell'anno: eventi, quanti contati dalla regola, giorni e importi pagati pieni e ridotti.", da, come, perche: "Per vedere chi si avvicina al quarto evento e quanto costa la carenza." }}>
          {altre(c.length)}
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Eventi</th><th className="text-right">Contati dalla regola</th><th className="text-right">Giorni pieni</th><th className="text-right">Giorni ridotti</th><th className="text-right">Carenza piena €</th><th className="text-right">Carenza ridotta €</th></tr></thead>
            <tbody>
              {prime(c).map((x) => <tr key={x.codice}><td>{persona(x.codice, x.nome, "SIC")}</td><td>{x.station}</td><td className="text-right font-mono">{x.eventi}</td><td className={`text-right font-mono ${x.aRidosso >= 4 ? "font-semibold" : ""}`}>{x.aRidosso}</td><td className="text-right font-mono">{x.giorniPieni || ""}</td><td className="text-right font-mono">{x.giorniRidotti || ""}</td><td className="text-right font-mono">{num(x.pagatoPieno)}</td><td className="text-right font-mono">{x.pagatoRidotto ? num(x.pagatoRidotto) : ""}</td></tr>)}
              {!c.length && <tr><td colSpan={8} className="text-ok">Nessuna carenza nelle buste dell&apos;anno.</td></tr>}
            </tbody>
            {c.length > 0 && <tfoot><tr className="font-bold"><td>Totale</td><td>{c.length} persone</td><td className="text-right font-mono">{c.reduce((a, x) => a + x.eventi, 0)}</td><td className="text-right font-mono">{c.reduce((a, x) => a + x.aRidosso, 0)}</td><td className="text-right font-mono">{num(c.reduce((a, x) => a + x.giorniPieni, 0), 0)}</td><td className="text-right font-mono">{num(c.reduce((a, x) => a + x.giorniRidotti, 0), 0)}</td><td className="text-right font-mono">{num(c.reduce((a, x) => a + x.pagatoPieno, 0), 0)}</td><td className="text-right font-mono">{num(c.reduce((a, x) => a + x.pagatoRidotto, 0), 0)}</td></tr></tfoot>}
          </table>
        </Sezione>
        <p className="text-sm">I certificati (tipo, prognosi, chi è assente oggi) sono in <Link className="font-semibold text-brand underline" href="/personale-assenze/certificati">Certificati di malattia</Link>.</p>
      </>
    );
  } else if (vista === "std") {
    const s = await datiRottaStd(anno);
    const righe = diQui(s.righe), sm = diQui(s.stationMese);
    const tot = sm.reduce((a, x) => ({ c: a.c + x.costo, l: a.l + x.competenze, g: a.g + x.giorni }), { c: 0, l: 0, g: 0 });
    const perSt = (station ? [station] : STATION_BUSTE).map((d) => { const xs = s.stationMese.filter((x) => x.station === d); return { d, c: xs.reduce((a, x) => a + x.costo, 0), l: xs.reduce((a, x) => a + x.competenze, 0), g: xs.reduce((a, x) => a + x.giorni, 0), n: s.righe.filter((x) => x.station === d).length }; });
    const da = "i dati della contabilità (fatture dell'agenzia per station e mese) e i cedolini dei somministrati";
    const come = "Il costo dell'agenzia di ogni station e mese si divide tra i somministrati in proporzione al lordo della loro busta; poi si divide per i giorni lavorati del calendario.";
    nExcel = righe.length;
    corpo = (
      <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tessera l="Somministrati" href="#std-persone" v={num(righe.length, 0)} g={{ cosa: `Quanti somministrati di ${dove} entrano nel calcolo.`, da, come: "Chi ha almeno una busta in un mese contato." }} />
          <Tessera l="Costo dell'agenzia" href="#std-station" v={`${num(tot.c, 0)} €`} g={{ cosa: "Quanto l'agenzia ha fatturato per i somministrati nei mesi contati.", da: "i dati della contabilità, voce INTERNAL TEMPS", come: "Somma per station e mese (accantonato + effettivo)." }} />
          <Tessera l="Giorni lavorati" href="#std-station" v={num(tot.g, 0)} g={{ cosa: "Le rotte: i giorni con più di 4 ore nel calendario delle buste dei somministrati.", da: "i calendari dei LUL dell'agenzia", come: "Un giorno lavorato = una rotta." }} />
          <Tessera l="Costo medio per rotta" href="#std-station" v={tot.g ? `${num(tot.c / tot.g)} €` : "—"} g={{ cosa: "Quanto costa in media una rotta fatta da un somministrato.", da, come: "Costo dell'agenzia ÷ giorni lavorati.", perche: "Da confrontare con il costo per rotta dei dipendenti e con il ricavo per rotta." }} />
        </div>
        <p role="note" className="rounded-lg border border-brand/30 bg-brand/5 p-3 text-sm">Mesi contati: {s.mesi.map(mm).join(", ") || "nessuno"}.{s.senzaCalendario.length ? ` Senza ${s.senzaCalendario.map(mm).join(", ")}: le buste non hanno il calendario.` : ""} Gli altri mesi aspettano i dati della contabilità, che si caricano in {percorsoMenu("/fatture-amazon/rimborsi")}.</p>
        <Sezione id="std-station" titolo="Station per station" g={{ cosa: "Il costo dei somministrati di ogni station e il costo per rotta.", da, come: "\"Costo ÷ lordo\" dice quante volte il costo dell'agenzia vale il lordo delle buste.", perche: "Per vedere quale station ha i somministrati più cari per rotta." }}>
          <table className="table-base text-sm">
            <thead><tr><th>Station</th><th className="text-right">Persone</th><th className="text-right">Costo agenzia €</th><th className="text-right">Lordo delle buste €</th><th className="text-right">Costo ÷ lordo</th><th className="text-right">Giorni lavorati</th><th className="text-right">Costo per rotta €</th></tr></thead>
            <tbody>{perSt.map((x) => <tr key={x.d}><td>{x.d}</td><td className="text-right font-mono">{x.n}</td><td className="text-right font-mono">{num(x.c, 0)}</td><td className="text-right font-mono">{num(x.l, 0)}</td><td className="text-right font-mono">{x.l ? num(x.c / x.l) : "—"}</td><td className="text-right font-mono">{num(x.g, 0)}</td><td className="text-right font-mono font-semibold">{x.g ? num(x.c / x.g) : "—"}</td></tr>)}</tbody>
            {perSt.length > 0 && (() => { const [n, c, l, g] = [sommaDi(perSt, (x) => x.n), sommaDi(perSt, (x) => x.c), sommaDi(perSt, (x) => x.l), sommaDi(perSt, (x) => x.g)]; return <tfoot><tr className="font-semibold"><td>Totale</td><td className="text-right font-mono">{n}</td><td className="text-right font-mono">{num(c, 0)}</td><td className="text-right font-mono">{num(l, 0)}</td><td className="text-right font-mono">{l ? num(c / l) : "—"}</td><td className="text-right font-mono">{num(g, 0)}</td><td className="text-right font-mono">{g ? num(c / g) : "—"}</td></tr></tfoot>; })()}
          </table>
        </Sezione>
        <Sezione id="std-persone" titolo="Persona per persona, dal costo per rotta più alto" g={{ cosa: "Ogni somministrato con il costo attribuito, i giorni lavorati e il costo per rotta. Il nome apre i suoi cedolini.", da, come, perche: "Chi lavora pochi giorni rispetto a quanto è pagato costa di più per rotta: assenze, ferie liquidate, pochi turni." }}>
          {altre(righe.length)}
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Station</th><th className="text-right">Mesi</th><th className="text-right">Lordo buste €</th><th className="text-right">Costo attribuito €</th><th className="text-right">Giorni lavorati</th><th className="text-right">Costo per rotta €</th></tr></thead>
            <tbody>{prime(righe).map((x) => <tr key={x.codice}><td>{persona(x.codice, x.nome, "STD")}</td><td>{x.station}</td><td className="text-right font-mono">{x.mesi}</td><td className="text-right font-mono">{num(x.competenze, 0)}</td><td className="text-right font-mono">{num(x.costo, 0)}</td><td className="text-right font-mono">{x.giorni}</td><td className="text-right font-mono font-semibold">{num(x.costoRotta)}</td></tr>)}</tbody>
            {/* di tutte le persone, anche di quelle non ancora mostrate */}
            {righe.length > 0 && (() => { const c = sommaDi(righe, (x) => x.costo), g = sommaDi(righe, (x) => x.giorni); return <tfoot><tr className="font-semibold"><td>Totale</td><td>{quante(righe.length, "persona", "persone")}</td><td className="text-right font-mono">{sommaDi(righe, (x) => x.mesi)}</td><td className="text-right font-mono">{num(sommaDi(righe, (x) => x.competenze), 0)}</td><td className="text-right font-mono">{num(c, 0)}</td><td className="text-right font-mono">{num(g, 0)}</td><td className="text-right font-mono">{g ? num(c / g) : "—"}</td></tr></tfoot>; })()}
          </table>
        </Sezione>
      </>
    );
  } else {
    const gruppo = sp.gruppo === "STD" ? "STD" : sp.gruppo === "SIC" ? "SIC" : "";
    const t = diQui(await datiTrattenute(anno)).filter((x) => !gruppo || x.gruppo === gruppo);
    const tipi = Object.keys(TIPI_TRATTENUTA) as TipoTrattenuta[];
    const come = "Si sommano le voci di sola trattenuta di tutte le buste dell'anno, divise per tipo dalla descrizione. Restano fuori assenze non pagate, imposte e contributi.";
    nExcel = t.length;
    const perche: Record<TipoTrattenuta, string> = { T_MULTE: "Multe addebitate al lavoratore: recupero per l'azienda.", T_DANNI_DISCIPLINARI: "Danni ai mezzi e provvedimenti disciplinari addebitati.", T_TERZI: "Soldi girati a terzi (finanziarie, creditori): non restano all'azienda.", T_SINDACALI: "Quote girate ai sindacati.", T_ANTICIPI_ALTRE: "Recupero di anticipi e altre trattenute." };
    corpo = (
      <>
        <div className="flex flex-wrap gap-1.5 print:hidden" role="group" aria-label="Gruppo">{[["", "Tutti"], ["SIC", "Dipendenti"], ["STD", "Somministrati"]].map(([g, l]) => <Link key={g} href={url({ gruppo: g || "tutti" })} className={pill(gruppo === g)}>{l}</Link>)}</div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          <Tessera l="Persone" href="#trattenute" v={num(t.length, 0)} g={{ cosa: `Quante persone di ${dove} hanno avuto almeno una trattenuta nel ${anno}.`, da: ARCHIVIO, come }} />
          {tipi.map((k) => <Tessera key={k} href="#trattenute" l={TIPI_TRATTENUTA[k]} v={`${num(t.reduce((a, x) => a + x[k], 0), 0)} €`} g={{ cosa: `Totale dell'anno: ${TIPI_TRATTENUTA[k].toLowerCase()}.`, da: ARCHIVIO, come, perche: perche[k] }} />)}
        </div>
        <Sezione id="trattenute" titolo={`Trattenute in busta per persona, ${anno}`} g={{ cosa: "Per ogni persona il totale dell'anno, diviso per tipo, con le voci da cui viene. Il nome apre i suoi cedolini.", da: ARCHIVIO, come, perche: "Per vedere a chi si è tolto di più e quanto è stato davvero recuperato." }}
          nota="Cessioni e pignoramenti sono soldi girati a terzi, non un recupero per l'azienda.">
          {altre(t.length, { gruppo: gruppo || "tutti" })}
          <table className="table-base text-sm">
            <thead><tr><th>Nome</th><th>Gruppo</th><th>Station</th>{tipi.map((k) => <th key={k} className="text-right">{TIPI_TRATTENUTA[k]} €</th>)}<th className="text-right">Totale €</th><th>Voci</th></tr></thead>
            <tbody>{prime(t).map((x) => <tr key={`${x.gruppo}|${x.codice}`}><td>{persona(x.codice, x.nome, x.gruppo)}</td><td>{x.gruppo}</td><td>{x.station}</td>{tipi.map((k) => <td key={k} className="text-right font-mono">{x[k] ? num(x[k]) : ""}</td>)}<td className="text-right font-mono font-semibold">{num(x.totale)}</td><td className="text-xs">{x.voci.join(", ")}</td></tr>)}</tbody>
            <Piede righe={t} celle={(g) => <><td></td><td>{quante(g.length, "persona", "persone")}</td>{tipi.map((k) => <td key={k} className="text-right font-mono">{num(sommaDi(g, (x) => x[k]))}</td>)}<td className="text-right font-mono">{num(sommaDi(g, (x) => x.totale))}</td><td></td></>} />
          </table>
        </Sezione>
      </>
    );
  }

  const attiva = VISTE.find(([v]) => v === vista)!;
  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/personale-buste/controlli" title="Controlli sulle buste" subtitle="Sette controlli sui cedolini: scegli quale." />
      <nav aria-label="Controlli" className="flex flex-col gap-2 print:hidden">
        <div className="[&>nav]:!mb-0"><Tabs etichetta="I sette controlli" posto="sotto" attiva={url({ vista })} schede={VISTE.map(([v, l]) => ({ href: url({ vista: v }), label: l }))} /></div>
        {/* sul telefono una riga che scorre: prima i controlli e le station andavano a capo e il primo numero era in fondo allo schermo */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden [&>*]:shrink-0" role="group" aria-label="Station e anno">
          <span className="mr-1 text-xs font-semibold text-ink-muted">Station</span>
          <Link href={url({ station: "tutte" })} className={pill(!station)}>Tutte</Link>
          {STATION_BUSTE.map((d) => <Link key={d} href={url({ station: d })} className={pill(station === d)}>{d}</Link>)}
          <span className="ml-2 mr-1 text-xs font-semibold text-ink-muted">Anno</span>
          {[annoUltimo - 1, annoUltimo].map((a) => <Link key={a} href={url({ anno: String(a) })} className={pill(anno === a)}>{a}</Link>)}
        </div>
      </nav>
      <div><h2 className="text-[22px] font-bold">{attiva[1]} <span className="text-base font-normal text-ink-muted">· {dove}, {anno}</span></h2><p className="text-sm text-ink-muted">{attiva[2][0].toUpperCase()}{attiva[2].slice(1)}.</p></div>
      {corpo}
      <div className="print:hidden"><ExportControlli nome={`${vista}_${anno}${station ? `_${station}` : ""}`} filtro={{ vista, station, anno, gruppo: sp.gruppo ?? "" }} righe={nExcel} /></div>
    </div>
  );
}
