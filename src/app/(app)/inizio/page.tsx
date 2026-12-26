import Link from "next/link";
import { Guida } from "@/components/Guida";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Esplodi } from "@/components/Esplodi";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { datiInizio } from "@/lib/inizio";
import { puoGiro, rotteAdesso } from "@/lib/portale-sync/server";
import { FRASE_TIPO_ANDAMENTO, NOME_TIPO_ANDAMENTO, TIPI_ANDAMENTO, tipoPresente, visteWidget, type TipoAndamento } from "@/domain/inizioWidget";
import { numeroSettimana } from "@/domain/forecast/settimane";
import { ColonnePezzi, LineeSerie, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { fmt } from "@/components/panoramica/formati";
import { WidgetRotte } from "./WidgetRotte";
import { RiconsegneInEvidenza } from "@/components/RiconsegneInEvidenza";
import { puoAprire } from "@/components/navModel";
import { dsAmazon } from "@/domain/fatture/fatturato";
import { PEZZI_PERSONE, nonSo, type Confronto } from "@/domain/inizio";

export const dynamic = "force-dynamic";
// a freddo (dopo un caricamento) rifà i conti della panoramica e dello storico delle rotte: gli si dà tempo
export const maxDuration = 60;
export const metadata = { title: "Come va — FleetDSP" };

const num = (n: number | null | undefined) => (n === null || n === undefined ? "—" : Math.round(n).toLocaleString("it-IT", { useGrouping: "always" }));
const pct = (p: number | null) => (p === null ? "" : `${p > 0 ? "+" : p < 0 ? "−" : ""}${Math.abs(p).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })}%`);
const data = (d: string, come: Intl.DateTimeFormatOptions) => new Date(`${d}T12:00:00Z`).toLocaleDateString("it-IT", { ...come, timeZone: "UTC" });
const ggMese = (d: string) => data(d, { day: "numeric", month: "long" });
const meseAnno = (m: string) => data(`${m}-15`, { month: "long", year: "numeric" });
/** «dal 13 al 19 dicembre», «dall'8 al 14 novembre», «dal 28 dicembre al 3 gennaio»; un giorno solo: «il 20 dicembre». */
const dalAl = (da: string, a: string) => {
  const g = Number(da.slice(8, 10)), h = Number(a.slice(8, 10)), con = (n: number, x: string, y: string) => (n === 8 || n === 11 ? y : `${x} `);
  if (da === a) return `${con(g, "il", "l'")}${ggMese(a)}`;
  return `${con(g, "dal", "dall'")}${da.slice(0, 7) === a.slice(0, 7) ? g : ggMese(da)} ${con(h, "al", "all'")}${ggMese(a)}`;
};

/** «30 in più» in verde, «25 in meno» in rosso (o al contrario, se meno è meglio); «lo stesso numero» se è uguale. */
function Differenza({ n, buonoSe = "piu", inizio = false }: { n: number; buonoSe?: "piu" | "meno"; /** a inizio frase */ inizio?: boolean }) {
  if (n === 0) return <b>{inizio ? "Lo" : "lo"} stesso numero</b>;
  const bene = (n > 0) === (buonoSe === "piu");
  return <b className={bene ? "text-ok" : "text-danger"}>{num(Math.abs(n))} in {n > 0 ? "più" : "meno"}</b>;
}
const Frase = ({ children }: { children: React.ReactNode }) => <li className="border-t border-line py-2 text-[15px] leading-snug first:border-t-0">{children}</li>;
const Nota = ({ children }: { children: React.ReactNode }) => <span className="text-[13px] text-ink-muted"> {children}</span>;

/** Le rotte di adesso contro quelle di allora, come si dice a voce: «30 in più della settimana prima (ne avevamo fatte 382).» */
function RotteAllora({ c, di }: { c: Confronto; di: string }) {
  if (c.allora === null || c.differenza === null) return null;
  return <Frase><Differenza n={c.differenza} inizio /> {di}<Nota>(ne avevamo fatte {num(c.allora)}).</Nota>{c.coppie < c.attese && <Nota>Il confronto è su {c.coppie} giorni dei {c.attese}: per gli altri mi manca il dato di allora.</Nota>}</Frase>;
}

function Scheda({ id, domanda, guida, numero, unita, href, vai, risposta, children }: { id: string; domanda: string; guida: React.ReactNode; numero: string; unita: string; href: string; vai: string; risposta: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="card flex scroll-mt-28 flex-col p-5" aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className="text-base font-bold text-ink">{domanda}<span className="ml-1 align-middle">{guida}</span></h2>
      <Link href={href} className="group mt-2 block" title={vai}>
        <span className="text-[44px] font-bold leading-none tabular-nums tracking-[-0.02em] text-ink group-hover:text-brand md:text-[52px]">{numero}</span>
        <span className="ml-2 text-sm font-semibold text-ink-muted">{unita}</span>
      </Link>
      <p className="mt-3 text-[17px] leading-snug" data-risposta>{risposta}</p>
      <ul className="mt-3 flex flex-col">{children}</ul>
      <Link href={href} className="mt-auto pt-3 text-sm font-semibold text-brand hover:underline">{vai} <span aria-hidden>→</span></Link>
    </section>
  );
}

/**
 * «In breve»: la prima pagina, per chi entra e non conosce il sito (titolare 20/12/2026). Tre domande, tre numeri e le
 * risposte scritte come le direbbe una persona operativa («tutto deve essere scritto da una persona, non da un contabile
 * o da un robot»): frasi intere, un «Sì» o un «No» davanti, niente etichette da tabella, niente date in cui «arriverà»
 * un dato. Quello che il sito non sa lo dice in una frase, una volta. Conti in src/domain/inizio.ts e src/lib/inizio.ts.
 */
export default async function InizioPage({ searchParams }: { searchParams: Promise<{ ds?: string; tipo?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const vedeRotte = !!user.superAdmin || can(user, "forecast.view"), vedeFurgoni = can(user, "dashboard.station"), vedePersone = !!user.superAdmin;
  // il widget legge gli stessi numeri del connettore (rotte di oggi dal giro comprese): se non si leggono, il resto della pagina resta
  const [d, adesso, faGiro] = await Promise.all([datiInizio(), vedeRotte ? rotteAdesso().catch(() => null) : null, vedeRotte ? puoGiro(user).catch(() => false) : false]);
  // chi ha una station vede la sua; gli altri scelgono
  const tutte = user.role === "ADMIN" || !!user.superAdmin;
  const mia = !tutte && user.stationId ? dsAmazon((await db.station.findUnique({ where: { id: user.stationId }, select: { code: true } }))?.code ?? "") : null;
  const scelta = mia ?? (sp.ds && d.ds.includes(sp.ds.toUpperCase()) ? sp.ds.toUpperCase() : null);
  const dove = scelta ? ` a ${scelta}` : "";
  // «Vedi i furgoni» porta la station con sé: da «113 pronti a DER2» non si deve finire su «tutti i mezzi»
  const idScelta = scelta ? (await db.station.findUnique({ where: { code: scelta }, select: { id: true } }).catch(() => null))?.id ?? null : null;
  const hrefMezzi = idScelta ? `/vehicles?station=${idScelta}` : "/vehicles";
  const s = d.settimana, periodo = dalAl(s.domenica, s.finoAl ?? s.sabato);
  const rDs = scelta ? d.rotte.perDs.find((x) => x.ds === scelta)! : null;
  const r = rDs ?? d.rotte.totale;
  const tagli = rDs ? { adesso: rDs.tagli.adesso.tagliate, prima: rDs.tagli.settimanaPrima.tagliate, anno: rDs.tagli.annoPrima.tagliate }
    : { adesso: d.rotte.totale.tagli.adesso.tagliate, prima: d.rotte.totale.tagli.settimanaPrima.tagliate, anno: d.rotte.totale.tagli.annoPrima.tagliate };
  const f = scelta ? d.furgoni.perDs.find((x) => x.ds === scelta)! : d.furgoni.totale;
  const p = scelta ? d.persone.perDs.find((x) => x.ds === scelta)! : d.persone.totale;
  const furgoniCorti = d.furgoni.perDs.filter((x) => x.stato === "mancano"), personeCorte = d.persone.perDs.filter((x) => (x.mancano ?? 0) > 0), personeIgnote = d.persone.perDs.filter((x) => x.mancano === null).map((x) => x.ds);
  // la settimana in corso può avere le rotte di una parte delle station: finché è così il confronto parla solo di quelle, e lo dice
  const lette = d.rotte.perDs.filter((x) => x.giorni.length > 0).length, tutteLette = lette === d.ds.length;
  const nonLetti = vedePersone ? d.falliti : d.falliti.filter((x) => !PEZZI_PERSONE.includes(x));
  const viste = adesso ? visteWidget(adesso.widget, mia, adesso.daAssegnare) : null;
  // il grafico di andamento: le ultime dodici settimane complete, per tutte le station o per quella scelta
  // tipo per tipo (titolare 22/12/2026: next con next, same con same, SWA/Micro con SWA/Micro: ogni tipo ha la sua
  // tariffa). Si apre sulle Next; «Tutte insieme» resta. Un tipo che lì non esiste non si mostra.
  const diTipo = (t: TipoAndamento) => (scelta ? d.andamentoTipi[t].perDs[scelta] ?? [] : d.andamentoTipi[t].tutte);
  const tipiQui = TIPI_ANDAMENTO.filter((t) => tipoPresente(diTipo(t)));
  const chiesto = TIPI_ANDAMENTO.find((t) => t === sp.tipo);
  const tipo: TipoAndamento | null = sp.tipo === "tutte" ? null : chiesto && tipiQui.includes(chiesto) ? chiesto : tipiQui.includes("next") ? "next" : null;
  const andamento = tipo ? diTipo(tipo) : scelta ? d.andamento.perDs[scelta] ?? [] : d.andamento.tutte;
  const somma = (k: "rotte" | "previste" | "unAnnoFa", xs = andamento) => { const con = xs.filter((x) => x[k] !== null); return con.length === xs.length && con.length ? con.reduce((t, x) => t + x[k]!, 0) : null; };
  // il cargo bike si paga a blocchi (2 = 1 rotta): una settimana può valere mezza rotta, e si scrive
  const mezzi = andamento.some((x) => [x.rotte, x.unAnnoFa].some((v) => v !== null && !Number.isInteger(v)));
  const fNum = mezzi ? "numero1" as const : "numero" as const;
  const cheRotte = tipo ? FRASE_TIPO_ANDAMENTO[tipo] : "rotte";
  const COLORE_TIPO: Record<TipoAndamento, string> = { next: COLORI.blu, same: COLORI.arancio, swa: COLORI.acqua };
  const vai = (ds: string | null, t: TipoAndamento | "tutte" | null) => { const q = [ds ? `ds=${ds}` : null, t && t !== "next" ? `tipo=${t}` : null].filter(Boolean).join("&"); return `/inizio${q ? `?${q}` : ""}#andamento`; };
  const fine = (dom: string) => new Date(Date.parse(`${dom}T12:00:00Z`) + 6 * 86400000).toISOString().slice(0, 10);
  const rTipo = tipo ? (scelta ? d.rotteTipi[tipo].perDs.find((x) => x.ds === scelta) ?? null : d.rotteTipi[tipo].totale) : null;
  const pillole = tutte ? (
    <nav aria-label="Scegli la station" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 md:flex-wrap">
      {[null, ...d.ds].map((x) => (
        <Link key={x ?? "tutte"} href={vai(x, sp.tipo === "tutte" ? "tutte" : tipo)} aria-current={scelta === x ? "page" : undefined} scroll={false}
          className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold ${scelta === x ? "border-brand bg-brand-light text-brand" : "border-line bg-surface text-ink hover:border-brand"}`}>{x ?? "Tutte le station"}</Link>
      ))}
    </nav>
  ) : null;
  const pilloleTipo = tipiQui.length ? (
    <nav aria-label="Scegli il tipo di rotta" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 md:flex-wrap">
      {[...tipiQui, "tutte" as const].map((x) => { const acceso = x === "tutte" ? tipo === null : tipo === x; return (
        <Link key={x} href={vai(scelta, x)} aria-current={acceso ? "page" : undefined} scroll={false}
          className={`shrink-0 rounded-full border px-3 py-1 text-[13px] font-semibold ${acceso ? "border-brand bg-brand-light text-brand" : "border-line bg-surface text-ink hover:border-brand"}`}>{x === "tutte" ? "Tutte insieme" : NOME_TIPO_ANDAMENTO[x]}</Link>
      ); })}
    </nav>
  ) : null;
  const fotoDal = d.fotoDal ? data(d.fotoDal, { day: "numeric", month: "long", year: "numeric" }) : null;
  const allora = meseAnno(d.persone.meseAnnoPrima);
  const porte = [
    { href: "/home", titolo: "Cosa devo fare oggi?", descr: "le decisioni e le scadenze che aspettano" },
    { href: "/portale-amazon", titolo: "Le rotte, giorno per giorno", descr: "quante ne abbiamo fatte e quante ne aveva previste Amazon" },
    { href: "/fatture-amazon/tagli", titolo: "Quando tagliano la mattina", descr: "i giorni, le settimane e i mesi peggiori" },
    { href: "/vehicles", titolo: "I furgoni, uno per uno", descr: "elenco, scadenze, officina" },
    ...(user.role === "ADMIN" ? [{ href: "/vehicles/costi", titolo: "Devo mandare la stima costi dei mezzi", descr: "la tabella per noleggiatore, da copiare nella mail" }] : []),
    { href: "/panoramica/persone", titolo: "Le persone", descr: "chi c'è, chi manca, ferie e malattie" },
    { href: "/panoramica/soldi", titolo: "Quanto guadagniamo?", descr: "ricavi, costi e quanto resta, mese per mese" },
    { href: "/controlli", titolo: "Cosa non torna?", descr: "i controlli da sistemare e quelli da guardare" },
    { href: "/caricamenti", titolo: "Devo caricare un file", descr: "trascinalo: il sito dice dove va" },
    { href: "/panoramica", titolo: "Tutta l'azienda in una schermata", descr: "grafici e numeri, area per area" },
  ].filter((x) => puoAprire(user, x.href) && (!["/portale-amazon", "/caricamenti"].includes(x.href) || faGiro));

  return (
    <div>
      <header className="mb-5">
        <h1 className="text-[32px] font-bold leading-tight tracking-[-0.02em] md:text-[40px]">Come va?</h1>
        <p className="mt-1 max-w-3xl text-[15px] text-ink-muted" id="settimana">
          {vedeRotte ? `Quante rotte (i giri di consegna) facciamo, e se bastano i furgoni${vedePersone ? " e le persone" : ""}.` : "I furgoni che abbiamo oggi e quelli che servono."}
        </p>
        {nonLetti.length > 0 && <p className="mt-2 rounded-control border border-warn bg-warn-soft px-3 py-2 text-sm">Adesso non riesco a leggere: {nonLetti.join(", ")}. Ricarica la pagina. Dove vedi «—» il numero manca, non è zero.</p>}
      </header>
      {puoAprire(user, "/riunione") && <p className="mb-3 text-[15px]"><Link href="/riunione" className="font-semibold text-brand underline">Apri i numeri per la riunione</Link> <span className="text-ink-muted">com&apos;è andata, cosa ci aspetta, cosa decidiamo</span></p>}
      {can(user, "vehicle.manage") && <div className="mb-4"><RiconsegneInEvidenza station={scelta} riquadro /></div>}

      {vedeRotte && (
        <div className="grid gap-4 lg:grid-cols-2">
          {viste ? (
            <WidgetRotte oggi={viste.oggi} settimana={viste.settimana} vai={faGiro && puoAprire(user, "/portale-amazon") ? "/portale-amazon#forecast" : null} giro={faGiro ? "/portale-amazon" : null}
              guida={<Guida cosa="le rotte di oggi e della settimana, station per station. Next = rotte del giorno dopo a blocco pieno, contro quelle che Amazon aveva previsto. Same = same day. SWA/Micro = i ritiri SWA di DER1 e la micro cargo di DLO4 (cargo bike e Micro Oversize): hanno tariffe loro e stanno fuori dalle Next. Sono gli stessi numeri del widget del telefono" da="oggi: le rotte in programma lette dall'ultimo giro del portale, provvisorie: quelle che hanno già l'autista e quelle che devono ancora partire, anche se l'autista sul portale non c'è ancora. Settimana: i giorni chiusi, con le rotte pagate che Amazon mostra nel portale e, dove manca, quelle del giro. Le previste sono i file del forecast caricati nel sito" come="Diff. e % sono sulle sole Next, contro le Next previste negli stessi giorni. Il segno accanto alla station dice se lo scostamento è normale per quella station: verde se è nella norma, giallo se è tra i tre giorni peggiori su dieci dell'ultimo anno, rosso se è tra i peggiori uno su dieci. Senza storico o senza numero non c'è segno" perche="è la prima cosa che si chiede la mattina: Amazon ci sta dando le rotte che aveva promesso, e dove no?" />} />
          ) : (
            <section id="rotte" className="card min-w-0 p-5"><h2 className="text-base font-bold">Stanno tagliando le rotte?</h2><p className="mt-2 text-[15px]">Non riesco a leggere le rotte di oggi e della settimana adesso. Ricarica la pagina.</p></section>
          )}
          <section id="andamento" className="card flex min-w-0 scroll-mt-28 flex-col p-4 md:p-5" aria-labelledby="andamento-t">
            <h2 id="andamento-t" className="text-base font-bold text-ink">Le rotte salgono o scendono?<span className="ml-1 align-middle"><Guida cosa="le rotte fatte nelle ultime dodici settimane complete, contro quelle che Amazon aveva previsto e contro quelle di un anno fa, un tipo di rotta alla volta: Next, Same day e SWA/Micro hanno tariffe diverse, e sommarle nasconde cosa sta crescendo davvero" da="le fatture di Amazon; per le settimane non ancora fatturate, le rotte pagate che Amazon mostra nel portale. Le previste sono i file del forecast caricati nel sito" come="ogni punto è una settimana, da domenica a sabato. Le previste sono degli stessi giorni e delle stesse station delle rotte fatte: dove non coprono tutti i giorni la linea si interrompe. Un anno fa vuol dire la stessa settimana di 52 settimane prima, tutta intera, per le stesse station; se una station allora non c'era la linea si interrompe. Next sono le rotte a blocco pieno; SWA/Micro sono i ritiri SWA di DER1 e la micro cargo di DLO4 (il cargo bike, che vale una rotta ogni due blocchi, e il Micro Oversize); i tre tipi sommati danno «Tutte insieme». La settimana in corso non c'è: sta nel riquadro accanto, giorno per giorno" perche="per capire se un calo di oggi è un caso o una tendenza" /></span></h2>
            {pillole && <div className="mt-2">{pillole}</div>}
            {pilloleTipo && <div className="mt-1.5">{pilloleTipo}</div>}
            <p className="mt-2 text-[13px] text-ink-muted">Ultime 12 settimane complete{dove}, {tipo ? <b className="text-ink">{cheRotte}</b> : "tutti i tipi insieme"}. {tutte ? "La station che scegli vale anche per furgoni e persone." : ""}</p>
            <div className="mt-2">
              <LineeSerie altezza={220} descrizione={`${tipo ? NOME_TIPO_ANDAMENTO[tipo] : "Rotte"}: fatte, previste da Amazon e di un anno fa${dove}, settimana per settimana`}
                periodi={andamento.map((x, i) => ({ chiave: x.domenica, etichetta: String(numeroSettimana(x.domenica)), stretta: i % 2 === (andamento.length - 1) % 2 ? String(numeroSettimana(x.domenica)) : "", nome: `Settimana ${numeroSettimana(x.domenica)}, ${dalAl(x.domenica, fine(x.domenica))}`, nota: x.nota ?? undefined }))}
                serie={[{ nome: "Previste da Amazon", colore: "#8a95a5", valori: andamento.map((x) => x.previste) }, { nome: tipo ? `${NOME_TIPO_ANDAMENTO[tipo]} fatte` : "Rotte fatte", colore: COLORI.blu, valori: andamento.map((x) => x.rotte) }, { nome: "Un anno fa", colore: COLORI.arancio, valori: andamento.map((x) => x.unAnnoFa) }]} />
              {tipo === "swa" && <p className="mt-1 text-xs text-ink-muted">I ritiri SWA (oggi solo DER1) e la micro cargo (oggi solo DLO4). Nelle previste Amazon non scrive il Micro Oversize.</p>}
              {tipo ? (
                <VediNumeri file={`Andamento ${NOME_TIPO_ANDAMENTO[tipo]} ${scelta ?? "tutte le station"}`} colonne={["Settimana", `${NOME_TIPO_ANDAMENTO[tipo]} fatte`, "Previste da Amazon", "Un anno fa"]} formati={[null, fNum, "numero", fNum]}
                  righe={andamento.map((x) => [`${numeroSettimana(x.domenica)} (${dalAl(x.domenica, fine(x.domenica))})`, x.rotte, x.previste, x.unAnnoFa])}
                  totale={["Totale", somma("rotte"), somma("previste"), somma("unAnnoFa")]} nota="Settimane di Amazon, da domenica a sabato. «—» = manca il dato di qualche giorno, non è zero." />
              ) : (
                <>
                  {tipiQui.length > 1 && (
                    <div className="mt-4">
                      <h3 className="mb-1 text-[13px] font-semibold text-ink">Di cosa sono fatte, settimana per settimana</h3>
                      <ColonnePezzi altezza={180} formato={tipiQui.some((t) => diTipo(t).some((x) => x.rotte !== null && !Number.isInteger(x.rotte))) ? "numero1" : "numero"} descrizione={`Le rotte fatte${dove} divise per tipo, settimana per settimana`}
                        serie={tipiQui.map((t) => ({ nome: NOME_TIPO_ANDAMENTO[t], colore: COLORE_TIPO[t] }))}
                        periodi={andamento.map((x, i) => { const parti = tipiQui.map((t) => diTipo(t)[i]?.rotte ?? null), pieno = parti.every((v) => v !== null); return { chiave: x.domenica, etichetta: String(numeroSettimana(x.domenica)), nome: `Settimana ${numeroSettimana(x.domenica)}, ${dalAl(x.domenica, fine(x.domenica))}`, parti, pieno, nota: pieno ? undefined : "Per questa settimana non so dividere tutte le rotte per tipo." }; })} />
                    </div>
                  )}
                  <VediNumeri file={`Andamento rotte ${scelta ?? "tutte le station"}`} colonne={["Settimana", "Rotte fatte", "Previste da Amazon", "Un anno fa", ...tipiQui.map((t) => NOME_TIPO_ANDAMENTO[t])]} formati={[null, fNum, "numero", fNum, ...tipiQui.map(() => fNum)]}
                    righe={andamento.map((x, i) => [`${numeroSettimana(x.domenica)} (${dalAl(x.domenica, fine(x.domenica))})`, x.rotte, x.previste, x.unAnnoFa, ...tipiQui.map((t) => diTipo(t)[i]?.rotte ?? null)])}
                    totale={["Totale", somma("rotte"), somma("previste"), somma("unAnnoFa"), ...tipiQui.map((t) => somma("rotte", diTipo(t)))]} nota="Settimane di Amazon, da domenica a sabato. Le colonne dei tipi, sommate, danno «Rotte fatte». «—» = manca il dato di qualche giorno, non è zero." />
                </>
              )}
            </div>
            <p className="mt-3 text-[13px] font-semibold text-ink-muted">{s.inCorso ? "Questa settimana" : "L'ultima settimana completa"}, {periodo}{dove}{!scelta && lette > 0 && !tutteLette ? `, per ora solo in ${lette} station su ${d.ds.length}` : ""}{tipo ? <>, le {cheRotte}{rTipo && rTipo.giorni.length ? <> (<span className="tabular-nums">{fmt(rTipo.rotte, Number.isInteger(rTipo.rotte) ? "numero" : "numero1")}</span>)</> : null}</> : null}:</p>
            <ul className="flex flex-col">
              {/* settimana non finita: si confronta fino allo stesso giorno, e lo si dice */}
              {tipo && (!rTipo || !rTipo.giorni.length) && <Frase>Di questa settimana non so ancora dividere le rotte per tipo.</Frase>}
              <RotteAllora c={(rTipo ?? r).settimanaPrima} di={s.inCorso ? "della settimana prima, negli stessi giorni" : "della settimana prima"} />
              {(rTipo ?? r).annoPrima.allora === null ? <Frase>Di un anno fa non ho le {cheRotte}{dove}.</Frase> : <RotteAllora c={(rTipo ?? r).annoPrima} di={s.inCorso ? "di un anno fa, negli stessi giorni" : "di un anno fa, nella stessa settimana"} />}
              {tagli.adesso !== null && (tagli.prima !== null || tagli.anno !== null) && <Frase>La mattina Amazon ne ha tagliate <b className="tabular-nums">{num(tagli.adesso)}</b>.<Nota>({[tagli.prima !== null ? `la settimana prima ${num(tagli.prima)}` : null, tagli.anno !== null ? `un anno fa ${num(tagli.anno)}` : null].filter(Boolean).join(", ")}{s.inCorso ? ", negli stessi giorni" : ""}{tipo ? "; contano tutti i tipi insieme" : ""})</Nota></Frase>}
            </ul>
            {puoAprire(user, "/panoramica") && <Link href={`/panoramica${scelta ? `?rds=${scelta}` : ""}`} className="mt-auto pt-3 text-sm font-semibold text-brand hover:underline">Vedi anche la previsione delle prossime settimane <span aria-hidden>→</span></Link>}
          </section>
        </div>
      )}
      {!vedeRotte && pillole && <div className="mb-3">{pillole}</div>}

      <div className={`grid gap-4 lg:grid-cols-2 ${vedeRotte ? "mt-4" : ""}`}>
        {vedeFurgoni && (
          <Scheda id="furgoni" domanda="Abbiamo abbastanza furgoni?" numero={num(f.disponibili)} unita={`furgoni pronti a uscire oggi${dove}`} href={hrefMezzi} vai="Vedi i furgoni"
            guida={<Guida cosa="quanti furgoni possono uscire oggi, e quanti ne servono nel giorno più pieno, da oggi in avanti" da="l'elenco dei mezzi del sito: quelli attivi, più i sostitutivi che coprono quelli fermi in officina. Quanti ne servono viene dalle rotte previste da Amazon" come="il giorno più pieno è quello con più rotte insieme, da oggi in avanti, in questa settimana e nelle due dopo: i giorni già passati non contano. Il totale è la somma delle station, ognuna con il suo giorno più pieno, perché ognuna deve avere i suoi furgoni. Sono gli stessi numeri del Cruscotto" perche="per sapere se si può restituire un furgone o se ne va cercato uno" />}
            risposta={f.stato === "non-so" ? nonSo("i furgoni", f.disponibili, d.falliti)
              : f.stato === "bastano" ? <>{!scelta && furgoniCorti.length > 0 ? <><b>Non dappertutto:</b> <b className="text-danger">{furgoniCorti.map((x) => `a ${x.ds} ne mancano ${num(-(x.differenza ?? 0))}`).join(", ")}</b>. In tutto</> : <><b>Sì.</b> Da oggi</>}, nel giorno più pieno{!scelta ? " di ogni station" : ""}, ne servono <span className="tabular-nums">{num(f.servono)}</span>: {f.differenza === 0 ? "sono giusti giusti" : <>ne avanzano {num(f.differenza)}</>}.</>
              : <><b>No.</b> Da oggi, nel giorno più pieno{!scelta ? " di ogni station" : ""}, ne servono <span className="tabular-nums">{num(f.servono)}</span>: <b className="text-danger">ne mancano {num(-(f.differenza ?? 0))}</b>.</>}>
            {f.settimanaPrima !== null && f.disponibili !== null && <Frase><Differenza n={f.disponibili - f.settimanaPrima} inizio /> di una settimana fa<Nota>(ne avevamo {num(f.settimanaPrima)}).</Nota></Frase>}
            {f.annoPrima !== null && f.disponibili !== null ? <Frase><Differenza n={f.disponibili - f.annoPrima} inizio /> di un anno fa<Nota>(ne avevamo {num(f.annoPrima)}).</Nota></Frase>
              : <Frase>{f.usatiAnnoPrima !== null ? <>Un anno fa, in questa settimana, nel giorno più pieno ne sono usciti <b className="tabular-nums">{num(f.usatiAnnoPrima)}</b>.</> : <>Di un anno fa non ho i dati dei furgoni.</>}
                {f.usatiAnnoPrima !== null && fotoDal && <Nota>Quanti ne avevamo in tutto non lo so: li conto ogni giorno solo dal {fotoDal}.</Nota>}</Frase>}
          </Scheda>
        )}

        {vedePersone && (
          <Scheda id="persone" domanda="Abbiamo abbastanza persone?" numero={num(p.inForza)} unita={`persone oggi${dove}`} href="/personale-fabbisogno" vai="Vedi chi serve, settimana per settimana"
            guida={<Guida cosa="quante persone guidano per noi oggi, e quante ne servono per le rotte previste" da="il file dei dipendenti e il file dell'agenzia per i somministrati, gli ultimi caricati. Quante ne servono viene dalla pagina Autisti e contratti in scadenza" come="servono tante persone quante rotte sono previste, con lo stesso rapporto di oggi tra persone e rotte; si guarda la settimana più stretta delle prossime sei, e chi ha il contratto che finisce non si conta" perche="per decidere in tempo rinnovi, spostamenti e nuove persone" />}
            risposta={<>{!scelta && p.mancano === null && personeCorte.length > 0 ? <><b>No.</b> <b className="text-danger">Mancano persone</b>: {personeCorte.map((x) => `${x.ds} ${num(x.mancano)}`).join(", ")}. Di {personeIgnote.join(", ")} non so dirlo: mi mancano le rotte previste.</>
                : p.servono === null || p.mancano === null ? nonSo("le persone", p.inForza, d.falliti)
                : p.mancano > 0 ? <><b>No.</b> Per le rotte previste ne servono <span className="tabular-nums">{num(p.servono)}</span>: <b className="text-danger">ne mancano {num(p.mancano)}</b>{!scelta && personeCorte.length > 0 && <> ({personeCorte.map((x) => `${x.ds} ${num(x.mancano)}`).join(", ")})</>}.</>
                : p.rinnovi ? <><b>Sì, ma solo se rinnovi</b> almeno {p.rinnovi === 1 ? "un contratto" : `${num(p.rinnovi)} contratti`} di somministrati tra quelli in scadenza. Per le rotte previste ne servono <span className="tabular-nums">{num(p.servono)}</span>.</>
                : <><b>Sì.</b> Per le rotte previste ne servono <span className="tabular-nums">{num(p.servono)}</span>.</>}</>}>
            {p.sic !== null && p.std !== null ? <Frase>Sono <span className="tabular-nums">{num(p.sic)}</span> dipendenti e <span className="tabular-nums">{num(p.std)}</span> somministrati.</Frase>
              : p.sic !== null ? <Frase>I dipendenti sono <span className="tabular-nums">{num(p.sic)}</span>. I somministrati adesso non riesco a contarli.</Frase>
              : p.std !== null ? <Frase>I somministrati sono <span className="tabular-nums">{num(p.std)}</span>. I dipendenti adesso non riesco a contarli.</Frase> : null}
            {p.settimanaPrima !== null && p.inForza !== null && <Frase><Differenza n={p.inForza - p.settimanaPrima} inizio /> di una settimana fa<Nota>(eravamo in {num(p.settimanaPrima)}).</Nota></Frase>}
            {p.annoPrima !== null && p.inForza !== null ? <Frase><Differenza n={p.inForza - p.annoPrima} inizio /> di un anno fa<Nota>(eravamo in {num(p.annoPrima)}).</Nota></Frase>
              : p.sicAnnoPrima !== null && p.stdAnnoPrima !== null && p.inForza !== null ? <Frase><Differenza n={p.inForza - p.sicAnnoPrima - p.stdAnnoPrima} inizio /> di un anno fa<Nota>(a {allora} eravamo in {num(p.sicAnnoPrima + p.stdAnnoPrima)}: {num(p.sicAnnoPrima)} dipendenti e {num(p.stdAnnoPrima)} somministrati).</Nota></Frase>
              : p.sicAnnoPrima !== null && p.sic !== null ? <Frase>I dipendenti sono <Differenza n={p.sic - p.sicAnnoPrima} /> di un anno fa<Nota>(a {allora} erano {num(p.sicAnnoPrima)}). I somministrati di allora non li ho: nel sito partono da gennaio 2026.</Nota></Frase>
              : <Frase>Di un anno fa non ho i dati delle persone.</Frase>}
          </Scheda>
        )}
      </div>

      {tutte && (vedeRotte || vedeFurgoni) && (
        <div className="mt-4">
          <Esplodi id="station" titolo="Station per station" riassunto={`le ${d.ds.length} station una accanto all'altra, con il totale`}>
            <div className="overflow-x-auto px-4 pb-4 md:px-5">
              <table className="table-data w-full text-sm" data-tabella-intera>
                <thead><tr>
                  <ThSpiegato cosa="la station: toccala per vedere questa pagina solo per lei">Station</ThSpiegato>
                  {vedeRotte && <><ThSpiegato className="text-right" cosa={`rotte fatte ${periodo}`} da="fatture di Amazon o portale">Rotte fatte</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno di quelle previste da Amazon, negli stessi giorni" come="la percentuale è sul previsto">Rispetto al previsto</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno degli stessi giorni della settimana prima" come="la percentuale è sulla settimana prima">Rispetto alla settimana prima</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="quante in più o in meno della stessa settimana di un anno fa" come="la percentuale è su un anno fa">Rispetto a un anno fa</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="rotte che Amazon ha tagliato la mattina" da="fatture di Amazon o portale">Tagliate la mattina</ThSpiegato></>}
                  {vedeFurgoni && <><ThSpiegato className="text-right" cosa="furgoni che possono uscire oggi" da="elenco dei furgoni">Furgoni pronti</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="furgoni che servono nel giorno più pieno, da oggi e per le prossime settimane" da="rotte previste da Amazon">Ne servono</ThSpiegato></>}
                  {vedePersone && <><ThSpiegato className="text-right" cosa="persone che guidano per noi oggi, dipendenti e somministrati" da="file dei dipendenti e file dell'agenzia">Persone</ThSpiegato>
                    <ThSpiegato className="text-right" cosa="persone che servono per le rotte previste, nella settimana più stretta" da="pagina Autisti e contratti in scadenza">Ne servono</ThSpiegato></>}
                </tr></thead>
                <tbody>
                  {d.ds.map((x) => {
                    const rr = d.rotte.perDs.find((y) => y.ds === x)!, ff = d.furgoni.perDs.find((y) => y.ds === x)!, pp = d.persone.perDs.find((y) => y.ds === x)!;
                    return (
                      <tr key={x}>
                        <td><Link className="font-semibold text-brand hover:underline" href={`/inizio?ds=${x}`}>{x}</Link></td>
                        {vedeRotte && <><td className="text-right tabular-nums">{num(rr.rotte)}</td><Delta c={rr.forecast} /><Delta c={rr.settimanaPrima} /><Delta c={rr.annoPrima} /><td className="text-right tabular-nums">{num(rr.tagli.adesso.tagliate)}</td></>}
                        {vedeFurgoni && <><td className="text-right tabular-nums">{num(ff.disponibili)}</td><td className={`text-right tabular-nums ${ff.stato === "mancano" ? "font-semibold text-danger" : ""}`}>{num(ff.servono)}</td></>}
                        {vedePersone && <><td className="text-right tabular-nums">{num(pp.inForza)}</td><td className={`text-right tabular-nums ${(pp.mancano ?? 0) > 0 ? "font-semibold text-danger" : ""}`}>{num(pp.servono)}</td></>}
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot><tr className="font-semibold">
                  <td>Totale</td>
                  {vedeRotte && <><td className="text-right tabular-nums">{num(d.rotte.totale.rotte)}</td><Delta c={d.rotte.totale.forecast} senzaPct={!tutteLette} /><Delta c={d.rotte.totale.settimanaPrima} senzaPct={!tutteLette} /><Delta c={d.rotte.totale.annoPrima} senzaPct={!tutteLette} /><td className="text-right tabular-nums">{num(d.rotte.totale.tagli.adesso.tagliate)}</td></>}
                  {vedeFurgoni && <><td className="text-right tabular-nums">{num(d.furgoni.totale.disponibili)}</td><td className="text-right tabular-nums">{num(d.furgoni.totale.servono)}</td></>}
                  {vedePersone && <><td className="text-right tabular-nums">{num(d.persone.totale.inForza)}</td><td className="text-right tabular-nums">{num(d.persone.totale.servono)}</td></>}
                </tr></tfoot>
              </table>
              <p className="mt-2 text-xs text-ink-muted">«+30» vuol dire 30 in più. In rosso dove quelli che abbiamo non bastano.</p>
            </div>
          </Esplodi>
        </div>
      )}

      {porte.length > 0 && (
        <section className="mt-8" aria-labelledby="porte-t" id="porte">
          <h2 id="porte-t" className="text-base font-bold">Vuoi vedere altro?</h2>
          <p className="mb-3 text-sm text-ink-muted">Se non trovi una cosa, cercala con la lente in alto.</p>
          <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
            {porte.map((x) => (
              <li key={x.href}><Link href={x.href} className="card group flex h-full min-h-[56px] items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:border-brand sm:px-4 sm:py-3">
                <span className="min-w-0"><span className="block text-sm font-semibold leading-snug text-brand group-hover:underline sm:text-base">{x.titolo}</span><span className="hidden text-[13px] leading-snug text-ink-muted sm:block">{x.descr}</span></span>
                <span aria-hidden className="hidden shrink-0 text-ink-faint group-hover:text-brand sm:inline">→</span>
              </Link></li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Una cella della tabella «Station per station»: «+30» o «−25», con la percentuale in piccolo; «—» se il dato di allora manca. `senzaPct`: il totale è di una parte sola delle station. */
function Delta({ c, senzaPct = false }: { c: Confronto; senzaPct?: boolean }) {
  if (c.differenza === null) return <td className="text-right text-ink-faint">—</td>;
  return <td className="text-right tabular-nums">{c.differenza > 0 ? "+" : c.differenza < 0 ? "−" : ""}{num(Math.abs(c.differenza))}{!senzaPct && <> <span className="text-xs text-ink-muted" data-quota>{pct(c.pct)}</span></>}</td>;
}
