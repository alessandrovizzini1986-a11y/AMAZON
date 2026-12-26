import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO, bloccoCorto, codiciDs, dsAmazon, indicatoriDs, meseClasse, meseDs, settimanaDs, type Griglia, type RigaFatturato } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../dati";
import { nomeClasse } from "../classi";
import { Export } from "./Export";
import { testaFatturato } from "./sintesi";
import { BadgeDato } from "@/components/BadgeDato";
import { Esplodi } from "@/components/Esplodi";
import { NumeroDettaglio } from "@/components/NumeroDettaglio";
import { LineeMese, VediNumeri } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { etichettaMese } from "@/lib/mesi";
import { quante, sommaDi } from "@/domain/righeTotale";

export const dynamic = "force-dynamic";
export const metadata = { title: "Fatturato Amazon — FleetDSP" };

const MESI = ["", "Gen", "Feb", "Mar", "Apr", "Mag", "Giu", "Lug", "Ago", "Set", "Ott", "Nov", "Dic"];
const eur = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }));
const eur0 = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const pillola = (accesa: boolean) => `inline-flex min-h-[40px] items-center rounded-full border px-4 text-sm font-semibold ${accesa ? "border-brand bg-brand-light text-brand" : "border-line bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
/** Il nome del foglio nell'Excel resta quello di sempre: chi ha formule che lo leggono non se le trova rotte. */
const FOGLIO = { ds: "Mese × DS", classe: "Mese × classe", settimana: "Settimana × DS", indicatori: "" } as const;
const VISTE = { ds: "Per station", classe: "Per voce di fattura", settimana: "Settimana per settimana", indicatori: "Rotte e € per rotta" } as const;

/** Le righe intere: servono solo alla vista «Rotte e € per rotta», che conta le rotte giorno per giorno e riconosce i blocchi corti. */
async function righe(anno: number, ds: string | null): Promise<RigaFatturato[]> {
  const r = await db.amazonInvoiceLine.findMany({
    where: { anno, ...(ds ? { ds: { in: codiciDs(ds) } } : {}) },
    select: { ds: true, anno: true, mese: true, week: true, classe: true, avere: true, quantita: true, data: true, descrizione: true },
  });
  // DVN5 e DVN6 (rotte extra di DVN1) dentro DVN1; la descrizione serve solo a riconoscere i blocchi corti
  return r.map(({ descrizione, ...x }) => ({ ...x, ds: dsAmazon(x.ds), avere: Number(x.avere), data: x.data.toISOString().slice(0, 10), corto: bloccoCorto(x.classe, descrizione) }));
}

/**
 * Le somme mese × DS di un anno, fatte dal database (`per`: divise anche per classe o per settimana, per la vista che le
 * mostra). `data` = l'ultimo giorno in fattura del gruppo: basta a sapere fin dove arrivano le fatture.
 */
async function somme(anno: number, ds: string | null, per?: "classe" | "week"): Promise<RigaFatturato[]> {
  const r = await db.amazonInvoiceLine.groupBy({ by: ["ds", "mese", ...(per ? [per] : [])] as ("ds" | "mese" | "classe" | "week")[], where: { anno, ...(ds ? { ds: { in: codiciDs(ds) } } : {}) }, _sum: { avere: true }, _max: { data: true } });
  return r.map((x) => ({ ds: dsAmazon(x.ds), anno, mese: x.mese, week: x.week ?? 0, classe: x.classe ?? "", avere: Number(x._sum.avere ?? 0), quantita: 0, data: x._max.data?.toISOString().slice(0, 10) }));
}

export default async function FatturatoPage({ searchParams }: { searchParams: Promise<{ anno?: string; vista?: string; mese?: string; ds?: string; sett?: string; classe?: string }> }) {
  const user = await utenteCon("fatturato.view");
  const p = await searchParams;
  const solo = await stationUtente(user); // RESP_MEZZI: solo la propria station
  const anniDb = await db.amazonInvoiceLine.findMany({ distinct: ["anno"], select: { anno: true }, orderBy: { anno: "desc" }, ...(solo ? { where: { ds: { in: codiciDs(solo) } } } : {}) });
  const anni = anniDb.map((a) => a.anno);
  const anno = Number(p.anno) || anni[0] || new Date().getFullYear();
  const vista = (p.vista && p.vista in VISTE ? p.vista : "ds") as keyof typeof VISTE;
  // l'anno prima serve sempre: ai numeri in testa, al grafico e alla vista Mese × DS
  const [att, prec] = await Promise.all([vista === "indicatori" ? righe(anno, solo) : somme(anno, solo, vista === "classe" ? "classe" : vista === "settimana" ? "week" : undefined), somme(anno - 1, solo)]);
  const colDs = solo ? [solo] : DS_FATTURATO;
  const g: Griglia = vista === "classe" ? meseClasse(att, anno) : vista === "settimana" ? settimanaDs(att, anno, colDs) : meseDs(att, anno, colDs);
  const gPrec = prec.length ? meseDs(prec, anno - 1, colDs) : null;
  // la testa della pagina guarda sempre Mese × DS, qualunque vista sia aperta sotto
  const gMesi = vista === "ds" ? g : meseDs(att, anno, colDs);
  const mese = Number(p.mese) || null;
  // chi arriva con una vista, un mese, una settimana, una station o una classe nell'indirizzo cerca la tabella: si apre da sola
  const aperta = !!(p.vista || p.mese || p.sett || p.ds || p.classe);
  const indicatori = vista === "indicatori" ? indicatoriDs(att, (r) => !mese || r.mese === mese, colDs) : [];
  const totaleIndicatori = (() => {
    const s = (f: (x: (typeof indicatori)[number]) => number) => indicatori.reduce((a, x) => a + f(x), 0);
    const div = (a: number, b: number) => (b ? Math.round((a / b) * 100) / 100 : null);
    const t = { rotteND: s((x) => x.rotteND), avereND: s((x) => x.avereND), rotteSC: s((x) => x.rotteSC), avereSC: s((x) => x.avereSC), rotteSD: s((x) => x.rotteSD), avereSD: s((x) => x.avereSD), avereExtra: s((x) => x.avereExtra), avere: s((x) => x.avere) };
    const rotte = t.rotteND + t.rotteSC + t.rotteSD;
    return { ds: "Totale", ...t, rotte, avereRotte: t.avereND + t.avereSC + t.avereSD, euroND: div(t.avereND, t.rotteND), euroSC: div(t.avereSC, t.rotteSC), euroSD: div(t.avereSD, t.rotteSD), euroPerRotta: div(t.avereND + t.avereSC + t.avereSD, rotte), extraPerRotta: div(t.avereExtra, rotte), euroTotalePerRotta: div(t.avere, rotte) };
  })();
  const link = (q: Record<string, string | number | null>) => `/fatture-amazon/fatturato?${new URLSearchParams(Object.entries({ anno, vista, ...q }).filter(([, v]) => v !== null && String(v) !== "").map(([k, v]) => [k, String(v)])).toString()}`;
  /** Un importo porta all'elenco delle sue fatture, sotto la tabella. */
  const versoFatture = (q: Record<string, string | number | null>) => `${link(q)}#fatture`;
  // dettaglio delle fatture dietro una cella o un totale: mese o settimana, station, classe (almeno uno)
  const sett = Number(p.sett) || null;
  const dsDett = solo ?? (p.ds || null);
  const classeDett = p.classe || null;
  const filtroDett = { anno, ...(mese ? { mese } : {}), ...(sett ? { week: sett } : {}), ...(dsDett ? { ds: { in: codiciDs(dsDett) } } : {}), ...(classeDett ? { classe: classeDett } : {}) };
  // nella vista Rotte e € per rotta il mese è solo il filtro della tabella, non un clic su un importo
  const dett = vista !== "indicatori" && (mese || sett || p.ds || classeDett) && (!solo || !p.ds || p.ds === solo)
    ? await db.amazonInvoice.findMany({ where: { righe: { some: filtroDett } }, orderBy: { numero: "asc" }, include: { righe: { where: filtroDett, select: { avere: true } } } })
    : null;
  const titoloDett = [dsDett, classeDett && nomeClasse(classeDett), sett ? `settimana ${sett} del ${anno}` : mese ? etichettaMese(`${anno}-${String(mese).padStart(2, "0")}`).toLowerCase() : String(anno)].filter(Boolean).join(" · ");
  // un mese è parziale se non è ancora finito da 2 settimane o se le fatture non arrivano alla sua fine: lì il confronto con l'anno prima non dice nulla
  const ultimoGiorno = att.reduce<string>((m, r) => (r.data && r.data > m ? r.data : m), "");
  const limite = (() => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 14); const o = d.toISOString().slice(0, 10); return ultimoGiorno && ultimoGiorno < o ? ultimoGiorno : o; })();
  const parziale = (m: number, a = anno) => new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10) > limite;
  const cella = (k: string, c: string): Record<string, string> => (vista === "classe" ? { mese: k, classe: c } : vista === "settimana" ? { sett: k, ds: c } : { mese: k, ds: c });
  const puoRegistro = can(user, "fatture.registro");
  const etichetta = vista === "settimana" ? "Settimana" : "Mese";
  // stato dei numeri (review 15/12/2026): l'anno fino all'ultimo giorno fatturato, i mesi non chiusi «parziali»
  const gmA = (d: string) => d.split("-").reverse().join("/");
  const annoChiuso = !!ultimoGiorno && !parziale(12);
  const badgeAnno = ultimoGiorno ? { stato: annoChiuso ? "definitivo" as const : "parziale" as const, periodo: `01/01–${gmA(ultimoGiorno)}`, fonte: "fatture Amazon", nota: annoChiuso ? undefined : "Rettifiche e incentivi arrivano circa 2 settimane dopo." } : null;
  const badgeMese = (m: number) => (parziale(m) ? <BadgeDato className="ml-1" info={{ stato: "parziale", fonte: "fatture Amazon", nota: `${ultimoGiorno && ultimoGiorno.startsWith(`${anno}-${String(m).padStart(2, "0")}`) ? `Fatture fino al ${gmA(ultimoGiorno)}.` : "Rettifiche e incentivi possono ancora arrivare."} Non confrontarlo con un mese intero.` }} /> : null);

  const testa = testaFatturato({ anno, g: gMesi, prec: gPrec, parziale, annoChiuso, ultimoGiorno, station: solo });
  const nomeMese = (m: number, a = anno) => etichettaMese(`${a}-${String(m).padStart(2, "0")}`);
  const versoMese = (m: number, a = anno) => `/fatture-amazon/fatturato?anno=${a}&vista=ds&mese=${m}#fatture`;
  const guidaTesta = (cosa: string, come: string) => ({ cosa, da: "le fatture Amazon", come, perche: "Per sapere subito quanto si è fatturato. Le ultime 2 settimane possono essere incomplete: rettifiche e incentivi arrivano dopo." });
  const ultimoMese = Math.max(0, ...gMesi.righe.map(Number));
  const mesiGrafico = Array.from({ length: gPrec ? 12 : ultimoMese }, (_, i) => i + 1);
  const diMese = (x: Griglia | null, m: number) => x?.totRiga[String(m)] || null; // zero = niente in fattura: nel grafico manca
  const grafico = (
    <section id="andamento" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="mb-3 text-[19px] font-semibold">Quanto abbiamo fatturato ogni mese?<Guida {...guidaTesta(`Il fatturato Amazon senza IVA mese per mese${gPrec ? `, nel ${anno} e nel ${anno - 1}` : ""}. Tocca un mese per le sue fatture.`, "Somma delle righe di fattura senza IVA, messe nel giorno in cui è stato fatto il servizio.")} /></h2>
      <LineeMese descrizione={`Fatturato Amazon mese per mese, ${anno}${gPrec ? ` e ${anno - 1}` : ""}`} formato="euro" vaiA={versoMese(0).replace("mese=0", "mese={mese}")} scelto={mese ? String(mese) : null}
        mesi={mesiGrafico.map((m) => ({ chiave: String(m), etichetta: MESI[m], nome: nomeMese(m).split(" ")[0], pieno: m > ultimoMese || !parziale(m), nota: m <= ultimoMese && parziale(m) ? `${nomeMese(m)} non è chiuso: non confrontarlo con un mese intero.` : undefined }))}
        serie={[{ nome: String(anno), colore: COLORI.blu, valori: mesiGrafico.map((m) => diMese(gMesi, m)) }, ...(gPrec ? [{ nome: String(anno - 1), colore: COLORI.arancio, valori: mesiGrafico.map((m) => diMese(gPrec, m)), pieni: mesiGrafico.map((m) => !parziale(m, anno - 1)) }] : [])]} />
      <VediNumeri file={`fatturato_amazon_${anno}${solo ? `_${solo}` : ""}`} colonne={["Mese", String(anno), ...(gPrec ? [String(anno - 1), "Differenza"] : [])]} formati={[null, "euro", ...(gPrec ? ["euro" as const, "pct" as const] : [])]}
        righe={mesiGrafico.map((m) => { const a = diMese(gMesi, m), b = diMese(gPrec, m); return [`${nomeMese(m).split(" ")[0]}${m <= ultimoMese && parziale(m) ? " *" : ""}`, a, ...(gPrec ? [b, a && b && !parziale(m) ? ((a - b) / b) * 100 : null] : [])]; })}
        totale={["Totale", gMesi.totale, ...(gPrec ? [gPrec.totale, null] : [])]} nota={annoChiuso ? undefined : `* mese non ancora chiuso: non si confronta con l'anno prima.${gPrec ? ` Il totale del ${anno - 1} è di tutto l'anno.` : ""}`} />
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/fatturato" poi={solo || undefined} title={`Fatturato Amazon ${anno}${solo ? ` · ${solo}` : ""}`}
        subtitle="Quanto abbiamo fatturato ad Amazon, senza IVA, contato nel giorno in cui abbiamo lavorato." />
      {att.length > 0 && (
        <>
          <p className="text-[17px] font-semibold">{testa.frase}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumeroDettaglio etichetta={`Tutto il ${anno}`} valore={eur0(gMesi.totale)} href="#tabella" sotto={badgeAnno ? <BadgeDato info={badgeAnno} /> : undefined}
              guida={guidaTesta(`Il fatturato Amazon del ${anno}, senza IVA${annoChiuso ? "" : ", fino all'ultimo giorno in fattura"}.`, "Somma di tutte le righe di fattura dell'anno, senza IVA.")} />
            {testa.mese
              ? <NumeroDettaglio etichetta={`Ultimo mese chiuso: ${nomeMese(testa.mese.numero)}`} valore={eur0(testa.mese.valore)} href={versoMese(testa.mese.numero)} sotto={<Quota valore={testa.mese.valore} base={gMesi.totale} su="dell'anno" />}
                  guida={guidaTesta("Il fatturato dell'ultimo mese che si può leggere intero.", "Un mese è chiuso quando è finito da almeno 2 settimane e le fatture arrivano alla sua fine.")} />
              : <NumeroDettaglio etichetta="Ultimo mese chiuso" valore="—" href={`/fatture-amazon/fatturato?anno=${anno - 1}`} sotto={`Nel ${anno} non c'è ancora un mese chiuso: guarda il ${anno - 1}.`} />}
            <NumeroDettaglio etichetta={testa.mese ? nomeMese(testa.mese.numero, anno - 1) : "Stesso mese un anno prima"} valore={testa.annoPrima ? eur0(testa.annoPrima.valore) : "—"} href={testa.annoPrima ? versoMese(testa.mese!.numero, anno - 1) : "#andamento"}
              sotto={testa.annoPrima ? `nel ${anno}: ${Math.abs(testa.annoPrima.delta).toLocaleString("it-IT", { maximumFractionDigits: 1, useGrouping: "always" })} % in ${testa.annoPrima.delta >= 0 ? "più" : "meno"}` : testa.mese ? "Di quel mese non ci sono fatture nel sito." : undefined}
              guida={guidaTesta("Lo stesso mese dell'anno prima, per capire se si cresce.", "Differenza = (ultimo mese chiuso − stesso mese dell'anno prima) ÷ anno prima.")} />
          </div>
          {/* il Conto economico conta anche gli incentivi maturati e non pagati: senza dirlo i due ricavi sembrano sbagliati */}
          {!annoChiuso && <p className="text-sm text-ink-muted">I premi di Natale non ancora pagati qui non ci sono.{puoAprire(user, "/conto-economico") && <> In <Link className="underline" href="/conto-economico">Quanto ci resta</Link> sì, come stima: per questo lì i ricavi possono essere più alti.</>}</p>}
        </>
      )}
      {anni.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-muted">Anno:</span>
          {anni.map((a) => <Link key={a} href={`/fatture-amazon/fatturato?anno=${a}${p.vista ? `&vista=${vista}` : ""}`} aria-current={a === anno ? "true" : undefined} className={pillola(a === anno)}>{a}</Link>)}
        </div>
      )}
      {att.length > 0 && vista !== "indicatori" && grafico}

      {att.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(VISTE).map(([k, l]) => <Link key={k} href={link({ vista: k })} aria-current={vista === k ? "true" : undefined} className={pillola(vista === k)}>{l}</Link>)}
          {vista !== "indicatori" && <span className="sm:ml-auto"><Export titolo={`${FOGLIO[vista]} ${anno}`} etichetta={etichetta} g={g} nome={`fatturato_${vista}_${anno}${solo ? "_" + solo : ""}.xlsx`} /></span>}
        </div>
      )}

      {att.length === 0 ? (
        <p className="card p-5 text-sm text-ink-muted">Del {anno} non c&apos;è ancora nessuna fattura nel sito.{puoAprire(user, "/fatture-amazon/allinea") && <> <Link className="underline" href="/fatture-amazon/allinea#storico">Carica lo storico</Link></>}</p>
      ) : vista === "indicatori" ? (
        <Esplodi id="tabella" key={vista} aperto={aperta} titolo={`Quanto rende una rotta? ${mese ? `${nomeMese(mese)}` : anno}`} riassunto={<>{totaleIndicatori.rotte.toLocaleString("it-IT", { useGrouping: "always" })} rotte, {eur(totaleIndicatori.euroTotalePerRotta)} € a rotta con gli extra</>}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-ink-muted">Quale periodo?<Guida cosa={"Per ogni station le rotte fatte, il fatturato e quanto rende una rotta: next day, same day, extra e totale."} da={"le fatture Amazon"} come={"€ per rotta = importo delle rotte ÷ numero di rotte. Le rotte più corte di 7h48 (SWA di DER1, cargo bike e Micro Oversize di DLO4, blocchi da 3h54 a 6h48) sono pagate meno: stanno a parte, così il next day mostra la rotta normale; nel totale contano. Cargo bike: 2 blocchi = 1 rotta. Same day: ogni giorno il giro del mattino più il maggiore dei due del pomeriggio, che li fa lo stesso furgone. Gli extra (carburante, bonus, tagliate la mattina, formazione, incentivi) si dividono per tutte le rotte. In piccolo, il peso sul fatturato della station; nell'ultimo totale, il peso della station su tutte."} perche={"Per confrontare le station a parità di rotte."} /></span>
            {mese ? badgeMese(mese) : badgeAnno && <BadgeDato info={badgeAnno} />}
            <Link href={link({ vista: "indicatori" })} aria-current={!mese ? "true" : undefined} className={pillola(!mese)}>Tutto l&apos;anno</Link>
            {[...new Set(att.map((r) => r.mese))].sort((a, b) => a - b).map((m) => <Link key={m} href={link({ vista: "indicatori", mese: m })} aria-current={mese === m ? "true" : undefined} className={pillola(mese === m)}>{MESI[m]}</Link>)}
          </div>
          <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead>
              <tr><th rowSpan={2}>Station</th><th colSpan={3} className="border-l border-line text-center">Next day</th><th colSpan={3} className="border-l border-line text-center">Rotte corte (sotto 7h48)</th><th colSpan={3} className="border-l border-line text-center">Same day</th><th colSpan={2} className="border-l border-line text-center">Extra</th><th colSpan={3} className="border-l border-line text-center">Totale</th></tr>
              <tr>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€ per rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€ per rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€ per rotta</th>
                <th className="border-l border-line text-right">Fatturato</th><th className="text-right">per rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€ per rotta con extra</th>
              </tr>
            </thead>
            <tbody>{[...indicatori, totaleIndicatori].map((x) => (
              <tr key={x.ds} className={x.ds === "Totale" ? "font-semibold" : ""}>
                <td className="font-mono font-semibold">{x.ds}</td>
                <td className="border-l border-line text-right">{x.rotteND.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(x.avereND)}<Quota valore={x.avereND} base={x.avere} su="" className="block" /></td><td className="text-right font-mono font-semibold">{eur(x.euroND)}</td>
                <td className="border-l border-line text-right">{x.rotteSC ? x.rotteSC.toLocaleString("it-IT", { useGrouping: "always" }) : "—"}</td><td className="text-right font-mono">{x.rotteSC ? <>{eur(x.avereSC)}<Quota valore={x.avereSC} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSC)}</td>
                <td className="border-l border-line text-right">{x.rotteSD ? x.rotteSD.toLocaleString("it-IT", { useGrouping: "always" }) : "—"}</td><td className="text-right font-mono">{x.rotteSD ? <>{eur(x.avereSD)}<Quota valore={x.avereSD} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSD)}</td>
                <td className="border-l border-line text-right font-mono">{eur(x.avereExtra)}<Quota valore={x.avereExtra} base={x.avere} su="" className="block" /></td><td className="text-right font-mono">{eur(x.extraPerRotta)}</td>
                <td className="border-l border-line text-right">{x.rotte.toLocaleString("it-IT", { useGrouping: "always" })}</td><td className="text-right font-mono">{eur(x.avere)}{x.ds !== "Totale" && <Quota valore={x.avere} base={totaleIndicatori.avere} su="" className="block" />}</td><td className="text-right font-mono font-semibold">{eur(x.euroTotalePerRotta)}</td>
              </tr>
            ))}</tbody>
          </table>
          </div>
          <p className="mt-2 text-xs text-ink-muted">Extra = carburante, bonus, tagliate la mattina, formazione e incentivi, divisi per tutte le rotte.</p>
        </Esplodi>
      ) : (
        <Esplodi id="tabella" key={vista} aperto={aperta} titolo={`Fatturato ${VISTE[vista].toLowerCase()}, ${anno}`} riassunto={<>{g.righe.length} {vista === "settimana" ? "settimane" : g.righe.length === 1 ? "mese" : "mesi"}, {eur0(g.totale)} in tutto</>}>
          <p className="mb-3 text-xs text-ink-muted">Tocca un importo o un totale per vedere le fatture che lo compongono.<Guida cosa={"Il fatturato Amazon dell'anno senza IVA, per mese o settimana e per station o voce di fattura."} da={"le fatture Amazon"} come={"Somma delle righe di fattura, messe nel giorno in cui è stato fatto il servizio e non alla data della fattura. La differenza con l'anno prima è grigia finché il mese non è finito da almeno 2 settimane e in fattura fino all'ultimo giorno."} perche={"È il ricavo vero di ogni mese. Le ultime 2 settimane possono essere incomplete: rettifiche e incentivi arrivano dopo."} /></p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>{etichetta}</th>{g.colonne.map((c) => <th key={c} className="text-right">{vista === "classe" ? nomeClasse(c) : c}</th>)}<th className="text-right">Totale</th>{vista === "ds" && gPrec && <><th className="text-right">{anno - 1}</th><th className="text-right">Differenza</th></>}</tr></thead>
              <tbody>
                {g.righe.map((r) => {
                  const k = String(r);
                  const pr = gPrec?.totRiga[k];
                  return (
                    <tr key={k}>
                      <td className="font-semibold">{vista === "settimana" ? `Settimana ${r}` : <>{MESI[Number(r)]}{badgeMese(Number(r))}</>}</td>
                      {g.colonne.map((c) => (
                        <td key={c} className="text-right font-mono">
                          {g.valori[k][c] ? <><Link className="hover:text-brand hover:underline" href={versoFatture(cella(k, c))}>{eur(g.valori[k][c])}</Link><Quota valore={g.valori[k][c]} base={g.totRiga[k]} su={vista === "settimana" ? "della settimana" : "del mese"} className="block" /></> : ""}
                        </td>
                      ))}
                      <td className="text-right font-mono font-semibold"><Link className="hover:text-brand hover:underline" href={versoFatture(vista === "settimana" ? { sett: k } : { mese: k })}>{eur(g.totRiga[k])}</Link><Quota valore={g.totRiga[k]} base={g.totale} su="dell'anno" className="block" /></td>
                      {vista === "ds" && gPrec && <><td className="text-right font-mono text-ink-muted">{pr ? eur(pr) : "—"}</td><td className={`text-right font-mono ${pr && !parziale(Number(k)) ? (g.totRiga[k] >= pr ? "text-ok" : "text-danger") : "text-ink-muted"}`}>{pr ? `${(((g.totRiga[k] - pr) / pr) * 100).toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: "always" })}%${parziale(Number(k)) ? " parziale" : ""}` : "—"}</td></>}
                    </tr>
                  );
                })}
                <tr className="border-t-2 font-bold"><td>Totale</td>{g.colonne.map((c) => <td key={c} className="text-right font-mono">{g.totCol[c] ? <><Link className="hover:text-brand hover:underline" href={versoFatture(vista === "classe" ? { classe: c } : { ds: c })}>{eur(g.totCol[c])}</Link><Quota valore={g.totCol[c]} base={g.totale} su="dell'anno" className="block font-normal" /></> : eur(g.totCol[c])}</td>)}<td className="text-right font-mono">{eur(g.totale)}</td>{vista === "ds" && gPrec && <><td className="text-right font-mono">{eur(gPrec.totale)}</td><td /></>}</tr>
              </tbody>
            </table>
          </div>
        </Esplodi>
      )}

      {dett && (
        <section id="fatture" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Le fatture: {titoloDett}<Guida cosa={"Le fatture che compongono l'importo che hai toccato."} da={"le fatture Amazon"} come={"«Dentro questo importo» = solo le righe di quel mese, station o voce. «Totale fattura» = la fattura intera."} perche={"Per risalire dall'importo del mese alle fatture che lo compongono."} /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Numero</th><th>Tipo</th><th>Periodo</th><th>Fonte</th><th className="text-right">Dentro questo importo</th><th className="text-right">Totale fattura</th></tr></thead>
            <tbody>
              {dett.map((f) => (
                <tr key={f.id}>
                  <td className="font-mono text-xs">{puoRegistro ? <Link className="text-brand hover:underline" href={`/fatture-amazon/registro/${encodeURIComponent(f.numero)}`}>{f.numero}</Link> : f.numero}</td>
                  <td>{f.tipo}</td><td>{f.periodoDa.toLocaleDateString("it-IT", { timeZone: "UTC" })} – {f.periodoA.toLocaleDateString("it-IT", { timeZone: "UTC" })}</td><td>{f.fonte}</td>
                  <td className="text-right font-mono">{eur(f.righe.reduce((s, x) => s + Number(x.avere), 0))}<Quota valore={f.righe.reduce((s, x) => s + Number(x.avere), 0)} base={Number(f.sommaAvere)} su="della fattura" className="block" /></td><td className="text-right font-mono">{eur(Number(f.sommaAvere))}</td>
                </tr>
              ))}
            </tbody>
            {dett.length > 0 && <tfoot><tr className="font-semibold"><td>Totale</td><td></td><td>{quante(dett.length, "fattura", "fatture")}</td><td></td><td className="text-right font-mono">{eur(sommaDi(dett, (f) => sommaDi(f.righe, (x) => Number(x.avere))))}</td><td className="text-right font-mono">{eur(sommaDi(dett, (f) => Number(f.sommaAvere)))}</td></tr></tfoot>}
          </table>
        </section>
      )}
      {att.length > 0 && vista === "indicatori" && grafico}
    </div>
  );
}
