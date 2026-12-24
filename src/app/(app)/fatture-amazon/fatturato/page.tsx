import { Guida } from "@/components/Guida";
import Link from "next/link";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { puoAprire } from "@/components/navModel";
import { Quota } from "@/components/Quota";
import { DS_FATTURATO, bloccoCorto, codiciDs, dsAmazon, indicatoriDs, meseClasse, meseDs, settimanaDs, type Griglia, type RigaFatturato } from "@/domain/fatture/fatturato";
import { stationUtente, utenteCon } from "../dati";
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
const eur = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const eur0 = (x: number) => `${Math.round(x).toLocaleString("it-IT", { useGrouping: "always" } as Intl.NumberFormatOptions)} €`;
const VISTE = { ds: "Mese × DS", classe: "Mese × classe", settimana: "Settimana × DS", indicatori: "Rotte e € per rotta" } as const;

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
  const titoloDett = [dsDett, classeDett, sett ? `Sett. ${sett}` : mese ? MESI[mese] : null].filter(Boolean).join(" · ");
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
  const badgeAnno = ultimoGiorno ? { stato: annoChiuso ? "definitivo" as const : "parziale" as const, periodo: `01/01–${gmA(ultimoGiorno)}`, fonte: "fatture Amazon (PDF importati e storico del file AGGREGATO)", nota: annoChiuso ? undefined : "Anno in corso: rettifiche e incentivi arrivano con circa 2 settimane di ritardo." } : null;
  const badgeMese = (m: number) => (parziale(m) ? <BadgeDato className="ml-1" info={{ stato: "parziale", fonte: "fatture Amazon", nota: `${ultimoGiorno && ultimoGiorno.startsWith(`${anno}-${String(m).padStart(2, "0")}`) ? `Fatture fino al ${gmA(ultimoGiorno)}.` : "Mese nelle ultime 2 settimane: rettifiche e incentivi possono ancora arrivare."} Non confrontarlo con un mese intero.` }} /> : null);

  const testa = testaFatturato({ anno, g: gMesi, prec: gPrec, parziale, annoChiuso, ultimoGiorno, station: solo });
  const nomeMese = (m: number, a = anno) => etichettaMese(`${a}-${String(m).padStart(2, "0")}`);
  const versoMese = (m: number, a = anno) => `/fatture-amazon/fatturato?anno=${a}&vista=ds&mese=${m}#fatture`;
  const guidaTesta = (cosa: string, come: string) => ({ cosa, da: "le fatture Amazon (PDF importati e storico del file AGGREGATO)", come, perche: "Per sapere subito quanto si è fatturato, senza leggere la tabella. Le ultime 2 settimane possono essere incomplete: rettifiche e incentivi arrivano con circa 2 settimane di ritardo." });
  const ultimoMese = Math.max(0, ...gMesi.righe.map(Number));
  const mesiGrafico = Array.from({ length: gPrec ? 12 : ultimoMese }, (_, i) => i + 1);
  const diMese = (x: Griglia | null, m: number) => x?.totRiga[String(m)] || null; // zero = niente in fattura: nel grafico manca
  const grafico = (
    <section id="andamento" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="mb-3 text-[19px] font-semibold">Quanto abbiamo fatturato ogni mese?<Guida {...guidaTesta(`Il fatturato Amazon senza IVA mese per mese${gPrec ? `, nel ${anno} e nel ${anno - 1}` : ""}. Tocca un mese per le sue fatture.`, "Somma dell'imponibile delle righe, messe nel giorno in cui è stato fatto il servizio: gli stessi totali della vista Mese × DS.")} /></h2>
      <LineeMese descrizione={`Fatturato Amazon mese per mese, ${anno}${gPrec ? ` e ${anno - 1}` : ""}`} formato="euro" vaiA={versoMese(0).replace("mese=0", "mese={mese}")} scelto={mese ? String(mese) : null}
        mesi={mesiGrafico.map((m) => ({ chiave: String(m), etichetta: MESI[m], nome: nomeMese(m).split(" ")[0], pieno: m > ultimoMese || !parziale(m), nota: m <= ultimoMese && parziale(m) ? `${nomeMese(m)} non è chiuso: non confrontarlo con un mese intero.` : undefined }))}
        serie={[{ nome: String(anno), colore: COLORI.blu, valori: mesiGrafico.map((m) => diMese(gMesi, m)) }, ...(gPrec ? [{ nome: String(anno - 1), colore: COLORI.arancio, valori: mesiGrafico.map((m) => diMese(gPrec, m)), pieni: mesiGrafico.map((m) => !parziale(m, anno - 1)) }] : [])]} />
      <VediNumeri file={`fatturato_amazon_${anno}${solo ? `_${solo}` : ""}`} colonne={["Mese", String(anno), ...(gPrec ? [String(anno - 1), "Differenza"] : [])]} formati={[null, "euro", ...(gPrec ? ["euro" as const, "pct" as const] : [])]}
        righe={mesiGrafico.map((m) => { const a = diMese(gMesi, m), b = diMese(gPrec, m); return [`${nomeMese(m).split(" ")[0]}${m <= ultimoMese && parziale(m) ? " *" : ""}`, a, ...(gPrec ? [b, a && b && !parziale(m) ? ((a - b) / b) * 100 : null] : [])]; })}
        totale={["Totale", gMesi.totale, ...(gPrec ? [gPrec.totale, null] : [])]} nota={annoChiuso ? undefined : `* mese non ancora chiuso: il confronto con l'anno prima non si fa.${gPrec ? ` Il totale del ${anno - 1} è di tutto l'anno.` : ""}`} />
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader pagina="/fatture-amazon/fatturato" poi={solo || undefined} title={`Fatturato Amazon ${anno}${solo ? ` · ${solo}` : ""}`}
        subtitle="Senza IVA, nel giorno in cui è stato fatto il servizio e non alla data della fattura." />
      {att.length > 0 && (
        <>
          <p className="text-[17px] font-semibold">{testa.frase}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <NumeroDettaglio etichetta={`Tutto il ${anno}`} valore={eur0(gMesi.totale)} href="#tabella" sotto={badgeAnno ? <BadgeDato info={badgeAnno} /> : undefined}
              guida={guidaTesta(`Il fatturato Amazon del ${anno}, senza IVA${annoChiuso ? "" : ", fino all'ultimo giorno in fattura"}.`, "Somma dell'imponibile di tutte le righe di fattura dell'anno.")} />
            {testa.mese
              ? <NumeroDettaglio etichetta={`Ultimo mese chiuso: ${nomeMese(testa.mese.numero)}`} valore={eur0(testa.mese.valore)} href={versoMese(testa.mese.numero)} sotto={<Quota valore={testa.mese.valore} base={gMesi.totale} su="dell'anno" />}
                  guida={guidaTesta("Il fatturato dell'ultimo mese che si può leggere intero.", "Un mese è chiuso quando è finito da almeno 2 settimane e le fatture arrivano alla sua fine.")} />
              : <NumeroDettaglio etichetta="Ultimo mese chiuso" valore="—" href={`/fatture-amazon/fatturato?anno=${anno - 1}`} sotto={`Nel ${anno} non c'è ancora un mese chiuso: guarda il ${anno - 1}.`} />}
            <NumeroDettaglio etichetta={testa.mese ? nomeMese(testa.mese.numero, anno - 1) : "Stesso mese un anno prima"} valore={testa.annoPrima ? eur0(testa.annoPrima.valore) : "—"} href={testa.annoPrima ? versoMese(testa.mese!.numero, anno - 1) : "#andamento"}
              sotto={testa.annoPrima ? `da allora ${testa.annoPrima.delta >= 0 ? "+" : "−"}${Math.abs(testa.annoPrima.delta).toLocaleString("it-IT", { maximumFractionDigits: 1 })} %` : testa.mese ? "Un anno prima, in quel mese, non ci sono fatture nel sito." : undefined}
              guida={guidaTesta("Lo stesso mese dell'anno prima, per capire se si cresce.", "Differenza = (ultimo mese chiuso − stesso mese dell'anno prima) ÷ anno prima.")} />
          </div>
          {/* il Conto economico conta anche gli incentivi maturati e non pagati: senza dirlo i due ricavi sembrano sbagliati */}
          {!annoChiuso && <p className="text-sm text-ink-muted">Qui c&apos;è solo quello che Amazon ha già fatturato: gli incentivi Peak non ancora pagati non ci sono.{puoAprire(user, "/conto-economico") && <> Nel <Link className="underline" href="/conto-economico">Conto economico</Link> sì, come stima: per questo lì i ricavi possono essere più alti.</>}</p>}
        </>
      )}
      {anni.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-muted">Anno:</span>
          {anni.map((a) => <Link key={a} href={`/fatture-amazon/fatturato?anno=${a}${p.vista ? `&vista=${vista}` : ""}`} className={`${a === anno ? "badge-ok" : "badge-neutral"} min-h-[44px] px-4`}>{a}</Link>)}
        </div>
      )}
      {att.length > 0 && vista !== "indicatori" && grafico}

      {att.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {Object.entries(VISTE).map(([k, l]) => <Link key={k} href={link({ vista: k })} className={vista === k ? "btn-primary h-10" : "btn-secondary h-10"}>{l}</Link>)}
          {vista !== "indicatori" && <span className="sm:ml-auto"><Export titolo={`${VISTE[vista]} ${anno}`} etichetta={etichetta} g={g} nome={`fatturato_${vista}_${anno}${solo ? "_" + solo : ""}.xlsx`} /></span>}
        </div>
      )}

      {att.length === 0 ? (
        <p className="card p-5 text-sm text-ink-muted">Nessuna riga per il {anno}. L&apos;admin carica lo storico da <Link className="underline" href="/fatture-amazon/allinea#storico">Controllo con il tuo file → Carica lo storico</Link>; le fatture importate dai PDF si aggiungono da sole.</p>
      ) : vista === "indicatori" ? (
        <Esplodi id="tabella" key={vista} aperto={aperta} titolo={`Rotte e € per rotta ${mese ? `· ${MESI[mese]} ${anno}` : `· anno ${anno}`}`} riassunto={<>{totaleIndicatori.rotte.toLocaleString("it-IT")} rotte, {eur(totaleIndicatori.euroTotalePerRotta)} € a rotta con gli extra</>}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-sm text-ink-muted">Quale periodo?<Guida cosa={"Per ogni station le rotte fatte, il fatturato e quanto rende una rotta: next day, same day, extra e totale."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"€ per rotta = importo delle rotte ÷ numero di rotte. Le rotte più corte della standard da 7h48 (SWA di DER1, cargo bike e Micro Oversize di DLO4, blocchi da 3h54, 4h, 5h48, 6h48…) hanno una tariffa più bassa: stanno in una colonna a parte, così il next day mostra la rotta standard; nel totale contano. Il cargo bike si fattura a blocchi da 3h54: 2 blocchi = 1 rotta, in tutto il sito. Gli extra (carburante, bonus, training, incentivi) si dividono per tutte le rotte. € per rotta con extra = fatturato totale ÷ rotte totali. Percentuale in piccolo: sotto il fatturato di next day, same day ed extra = quella parte sul fatturato totale della stessa station nello stesso periodo; sotto il fatturato totale di una station = la station sul fatturato di tutte le station dello stesso periodo."} perche={"Per confrontare le station a parità di rotte."} /></span>
            {mese ? badgeMese(mese) : badgeAnno && <BadgeDato info={badgeAnno} />}
            <Link href={link({ vista: "indicatori" })} className={!mese ? "badge-ok" : "badge-neutral"}>anno</Link>
            {[...new Set(att.map((r) => r.mese))].sort((a, b) => a - b).map((m) => <Link key={m} href={link({ vista: "indicatori", mese: m })} className={mese === m ? "badge-ok" : "badge-neutral"}>{MESI[m]}</Link>)}
          </div>
          <div className="overflow-x-auto">
          <table className="table-base text-sm">
            <thead>
              <tr><th rowSpan={2}>DS</th><th colSpan={3} className="border-l border-line text-center">Next day</th><th colSpan={3} className="border-l border-line text-center">Blocchi corti (sotto 7h48)</th><th colSpan={3} className="border-l border-line text-center">Same day</th><th colSpan={2} className="border-l border-line text-center">Extra</th><th colSpan={3} className="border-l border-line text-center">Totale</th></tr>
              <tr>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€/rotta</th>
                <th className="border-l border-line text-right">Fatturato</th><th className="text-right">per rotta</th>
                <th className="border-l border-line text-right">Rotte</th><th className="text-right">Fatturato</th><th className="text-right">€/rotta con extra</th>
              </tr>
            </thead>
            <tbody>{[...indicatori, totaleIndicatori].map((x) => (
              <tr key={x.ds} className={x.ds === "Totale" ? "font-semibold" : ""}>
                <td className="font-mono font-semibold">{x.ds}</td>
                <td className="border-l border-line text-right">{x.rotteND.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(x.avereND)}<Quota valore={x.avereND} base={x.avere} su="" className="block" /></td><td className="text-right font-mono font-semibold">{eur(x.euroND)}</td>
                <td className="border-l border-line text-right">{x.rotteSC ? x.rotteSC.toLocaleString("it-IT") : "—"}</td><td className="text-right font-mono">{x.rotteSC ? <>{eur(x.avereSC)}<Quota valore={x.avereSC} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSC)}</td>
                <td className="border-l border-line text-right">{x.rotteSD ? x.rotteSD.toLocaleString("it-IT") : "—"}</td><td className="text-right font-mono">{x.rotteSD ? <>{eur(x.avereSD)}<Quota valore={x.avereSD} base={x.avere} su="" className="block" /></> : "—"}</td><td className="text-right font-mono font-semibold">{eur(x.euroSD)}</td>
                <td className="border-l border-line text-right font-mono">{eur(x.avereExtra)}<Quota valore={x.avereExtra} base={x.avere} su="" className="block" /></td><td className="text-right font-mono">{eur(x.extraPerRotta)}</td>
                <td className="border-l border-line text-right">{x.rotte.toLocaleString("it-IT")}</td><td className="text-right font-mono">{eur(x.avere)}{x.ds !== "Totale" && <Quota valore={x.avere} base={totaleIndicatori.avere} su="" className="block" />}</td><td className="text-right font-mono font-semibold">{eur(x.euroTotalePerRotta)}</td>
              </tr>
            ))}</tbody>
          </table>
          </div>
          <p className="mt-2 text-xs text-ink-faint">Next = classi ND_* senza SWA e cargo bike. Blocchi corti = rotte più corte della standard da 7h48, pagate meno, tenute a parte perché abbasserebbero il €/rotta del next day: SWA (MFN Pickup, DER1, 178,17 €), cargo bike (DLO4, 132,71 € a blocco: 2 blocchi = 1 rotta, come la tariffa da 265,42 €), Micro Oversize (DLO4) e i blocchi da 3h54, 4h, 5h48, 6h48 ecc. (178–253 €). Le rotte più lunghe (8h18, 8h33, 9h) restano nel next day. Same day contato come il forecast: ogni giorno A + il maggiore tra B e C (B e C le fa lo stesso furgone). Extra = classi EXTRA_* (carburante, bonus, abort, training, incentivi, altro), divisi per tutte le rotte. €/rotta con extra = fatturato totale / rotte totali. In piccolo sotto il fatturato di next day, blocchi corti, same day ed extra: % del fatturato totale della stessa riga; sotto il fatturato totale di una DS: % del totale di tutte le DS.</p>
        </Esplodi>
      ) : (
        <Esplodi id="tabella" key={vista} aperto={aperta} titolo={`${VISTE[vista]} · ${anno}`} riassunto={<>{g.righe.length} {vista === "settimana" ? "settimane" : g.righe.length === 1 ? "mese" : "mesi"}, {eur0(g.totale)} in tutto</>}>
          <p className="mb-3 text-xs text-ink-muted">Tocca un importo o un totale per vedere le fatture che lo compongono.<Guida cosa={"Il fatturato Amazon dell'anno senza IVA, diviso per mese o settimana e per station o classe di servizio."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"Somma dell'imponibile delle righe, messe nel giorno in cui è stato fatto il servizio e non alla data della fattura. Nella vista Mese × DS, Δ % = (totale del mese − stesso mese dell'anno prima) ÷ anno prima; è grigio e 'parziale' se il mese non è finito da almeno 2 settimane o se le fatture non arrivano ancora alla sua fine. Percentuale in piccolo: sotto ogni importo = la station (o la classe) sul totale dello stesso mese o settimana; sotto il totale del mese o della settimana = quel periodo sul fatturato dell'anno; sotto il totale di una colonna = la station (o la classe) sul fatturato dell'anno."} perche={"È il ricavo vero di ogni mese; le ultime 2 settimane possono essere incomplete: fatture di rettifica e incentivi arrivano con circa 2 settimane di ritardo."} /></p>
          <div className="overflow-x-auto">
            <table className="table-base text-sm">
              <thead><tr><th>{etichetta}</th>{g.colonne.map((c) => <th key={c} className="text-right">{c}</th>)}<th className="text-right">TOTALE</th>{vista === "ds" && gPrec && <><th className="text-right">{anno - 1}</th><th className="text-right">Δ %</th></>}</tr></thead>
              <tbody>
                {g.righe.map((r) => {
                  const k = String(r);
                  const pr = gPrec?.totRiga[k];
                  return (
                    <tr key={k}>
                      <td className="font-semibold">{vista === "settimana" ? `Sett. ${r}` : <>{MESI[Number(r)]}{badgeMese(Number(r))}</>}</td>
                      {g.colonne.map((c) => (
                        <td key={c} className="text-right font-mono">
                          {g.valori[k][c] ? <><Link className="hover:text-brand hover:underline" href={versoFatture(cella(k, c))}>{eur(g.valori[k][c])}</Link><Quota valore={g.valori[k][c]} base={g.totRiga[k]} su={vista === "settimana" ? "della settimana" : "del mese"} className="block" /></> : ""}
                        </td>
                      ))}
                      <td className="text-right font-mono font-semibold"><Link className="hover:text-brand hover:underline" href={versoFatture(vista === "settimana" ? { sett: k } : { mese: k })}>{eur(g.totRiga[k])}</Link><Quota valore={g.totRiga[k]} base={g.totale} su="dell'anno" className="block" /></td>
                      {vista === "ds" && gPrec && <><td className="text-right font-mono text-ink-muted">{pr ? eur(pr) : "—"}</td><td className={`text-right font-mono ${pr && !parziale(Number(k)) ? (g.totRiga[k] >= pr ? "text-ok" : "text-danger") : "text-ink-muted"}`}>{pr ? `${(((g.totRiga[k] - pr) / pr) * 100).toFixed(1)}%${parziale(Number(k)) ? " parziale" : ""}` : "—"}</td></>}
                    </tr>
                  );
                })}
                <tr className="border-t-2 font-bold"><td>TOTALE</td>{g.colonne.map((c) => <td key={c} className="text-right font-mono">{g.totCol[c] ? <><Link className="hover:text-brand hover:underline" href={versoFatture(vista === "classe" ? { classe: c } : { ds: c })}>{eur(g.totCol[c])}</Link><Quota valore={g.totCol[c]} base={g.totale} su="dell'anno" className="block font-normal" /></> : eur(g.totCol[c])}</td>)}<td className="text-right font-mono">{eur(g.totale)}</td>{vista === "ds" && gPrec && <><td className="text-right font-mono">{eur(gPrec.totale)}</td><td /></>}</tr>
              </tbody>
            </table>
          </div>
        </Esplodi>
      )}

      {dett && (
        <section id="fatture" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
          <h2 className="mb-3 text-[19px] font-semibold">Fatture {titoloDett} {anno} ({dett.length})<Guida cosa={"Le fatture che hanno almeno una riga nella cella o nel totale cliccato (mese o settimana, station, classe). Il numero apre la fattura."} da={"le fatture Amazon (PDF importati e storico del file AGGREGATO)"} come={"Fatturato della scelta = solo le righe che rispettano la scelta (mese o settimana, station, classe). Totale fattura = tutta la fattura. La percentuale in piccolo è il fatturato della scelta sul totale della fattura."} perche={"Per risalire dall'importo del mese alle fatture che lo compongono."} /></h2>
          <table className="table-base text-sm">
            <thead><tr><th>Numero</th><th>Tipo</th><th>Periodo</th><th>Fonte</th><th className="text-right">Fatturato della scelta</th><th className="text-right">Totale fattura</th></tr></thead>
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
