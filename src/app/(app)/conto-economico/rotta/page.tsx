import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { AnnoPrima } from "@/components/AnnoPrima";
import { percorsoMenu } from "@/components/navModel";
import { annoScelto, apriAnno } from "@/domain/annoDaAprire";
import { oggiRoma } from "@/lib/compliance/dati";
import { ThSpiegato } from "@/components/ThSpiegato";
import { BadgeDato } from "@/components/BadgeDato";
import { ColonnePezzi, LineeMese, ScaricaExcel, VediNumeri, type PuntoMese } from "@/components/panoramica/Grafici";
import { CostoPerMese, type PeriodoBarra, type VoceBarra } from "./CostoPerMese";
import { COLORI } from "@/components/panoramica/colori";
import type { Formato } from "@/components/panoramica/formati";
import { Quota } from "@/components/Quota";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { etichettaMese } from "@/lib/mesi";
import { costiPerRotta, type Cliente } from "@/lib/conto/perRotta";
import { nomeVoceRotta, VOCI_ROTTA, meseBuono, perRotta, periodo, totaleCosti, type MeseCosti, type VoceRotta } from "@/domain/conto/perRotta";
import type { InfoDato } from "@/domain/statoDato";
import { ROTTA_GLS, SchedeGls, pulsantiGls } from "../../schedeGls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Quanto costa una rotta — FleetDSP" };

/**
 * Ogni voce ha il suo colore, sempre lo stesso in tutti i grafici della pagina e per i due clienti (titolare 21/12/2026: niente
 * «tutto il resto», ogni voce con il suo nome). Gli «altri costi» sono in grigio, e si aprono per dire di cosa sono fatti.
 */
const COLORE_VOCE: Record<VoceRotta, string> = { personale: COLORI.blu, furgoni: COLORI.arancio, carburante: COLORI.acqua, elettricita: COLORI.giallo, pedaggi: COLORI.rosa, parcheggi: COLORI.verde, altri: "#8b95a3" };
const eur2 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" }));
// sempre con il punto delle migliaia, anche a quattro cifre: «8.306» accanto a «10.333»
const MIGLIAIA = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;
const eur0 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : Math.round(x).toLocaleString("it-IT", MIGLIAIA));
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", MIGLIAIA));
/** «Gennaio»: l'anno è nel titolo della pagina */
const soloMese = (m: string) => etichettaMese(m).split(" ")[0];
const meseCorto = (m: string) => etichettaMese(m).split(" ")[0].toLowerCase();
/** «gennaio–giugno, settembre–novembre»: i mesi in fila si scrivono come un tratto solo. */
function tratti(mesi: string[]): string {
  const out: string[] = [];
  let da = "", a = "";
  const chiudi = () => { if (da) out.push(da === a ? meseCorto(da) : `${meseCorto(da)}–${meseCorto(a)}`); };
  for (const m of [...mesi].sort()) {
    const dopo = a && Number(m.slice(5)) === Number(a.slice(5)) + 1 && m.slice(0, 4) === a.slice(0, 4);
    if (dopo) a = m; else { chiudi(); da = a = m; }
  }
  chiudi();
  return out.join(", ");
}
function infoMese(m: MeseCosti): InfoDato {
  if (m.rotte === null) return { stato: "mancante", nota: `Manca: ${m.mancanti.join(", ") || "le rotte"}.` };
  if (m.mancanti.length || totaleCosti(m) === null) return { stato: "mancante", nota: `Manca: ${m.mancanti.join(", ")}.` };
  if (!m.intero) return { stato: "parziale", nota: "Le rotte non arrivano ancora a fine mese." };
  return m.stime.length ? { stato: "stima", nota: `Stimati: ${m.stime.join(", ")}.` } : { stato: "definitivo" };
}

function Numero({ titolo, valore, sotto, href, base }: { titolo: string; valore: number | null | undefined; sotto: string; href: string; base?: number | null }) {
  return (
    <Link href={href} className="card flex flex-col gap-0.5 p-4 hover:border-brand">
      <span className="text-sm font-semibold text-ink-muted">{titolo}</span>
      <span className="text-[26px] font-bold leading-tight">{valore === null || valore === undefined ? "—" : `${eur2(valore)} €`}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span>
      {base !== undefined && <Quota valore={valore} base={base} su="del ricavo per rotta" />}
      <span className="text-xs text-ink-muted">{sotto}</span>
    </Link>
  );
}

export default async function CostiPerRottaPage({ searchParams }: { searchParams: Promise<{ cliente?: string; ds?: string; anno?: string }> }) {
  const user = await requireUser();
  const ufficio = can(user, "costi.view");
  // chi segue GLS vede solo GLS, qualunque cosa ci sia nell'indirizzo
  if (!ufficio && !can(user, "gls.costi")) redirect("/");
  const sp = await searchParams;
  const cliente: Cliente = !ufficio || sp.cliente === "gls" ? "gls" : "amazon";
  const ds = cliente === "amazon" ? dsScelta(sp.ds) : "";
  const oggi = oggiRoma().slice(0, 4);
  // senza un anno nell'indirizzo: quello di oggi, o quello prima finché l'anno nuovo non ha un mese buono
  const { anno, dati: d, vuoto } = await apriAnno({ scelto: annoScelto(sp.anno), oggi: oggiRoma(), leggi: (a) => costiPerRotta(cliente, a, ds || null), buono: (x) => x.mesi.some(meseBuono) });
  const p = periodo(d.mesi);
  const voci = VOCI_ROTTA.filter((v) => d.mesi.some((m) => v in m.costi));
  const nome = cliente === "gls" ? "GLS" : ds || "Amazon";
  const nomeVoce = (v: VoceRotta) => nomeVoceRotta(v, cliente);
  // l'anno si scrive nei collegamenti che cambiano anno: senza, a gennaio chi tocca l'anno nuovo tornerebbe a quello prima.
  // Chi cambia cliente o station porta con sé solo un anno che ha scelto: se no la pagina sceglie quello giusto per l'arrivo.
  const annoChiesto = annoScelto(sp.anno) ?? undefined;
  const qs = (x: Record<string, string | undefined>) => { const q = new URLSearchParams(Object.entries({ cliente, ds: ds || undefined, anno, ...x }).filter(([, v]) => !!v) as [string, string][]).toString(); return `/conto-economico/rotta${q ? `?${q}` : ""}`; };
  const pill = (on: boolean) => `inline-flex h-10 items-center rounded-full border px-5 text-[15px] font-semibold ${on ? "border-brand bg-brand-light text-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const fuori = d.mesi.filter((m) => !meseBuono(m));
  const parziali = voci.filter((v) => p.voci[v] && p.voci[v]!.mesi < p.mesi.length);
  const quando = p.mesi.length ? `${tratti(p.mesi)} ${anno}` : "";
  const fonteRotte = cliente === "gls" ? `i mandati di GLS (quali ci sono e quali mancano si vede in ${percorsoMenu("/costi/gls/mandati")})` : "le rotte in fattura (la stessa regola di Fatturato)";

  // I grafici mese per mese: gli stessi numeri delle tabelle. Un mese fuori dalla media non si disegna (manca, non è zero).
  const righe = d.mesi.map((m) => ({ m, x: perRotta(m), ok: meseBuono(m) }));
  const punti: PuntoMese[] = righe.map(({ m, ok }) => ({ chiave: m.mese, etichetta: meseCorto(m.mese).slice(0, 3), nome: etichettaMese(m.mese), pieno: ok, nota: ok ? undefined : `Fuori dalla media. ${infoMese(m).nota ?? ""}` }));
  const nomeMese = (m: MeseCosti, ok: boolean) => `${soloMese(m.mese)}${ok ? "" : " *"}`;
  const notaFuori = fuori.length ? `* Fuori dalla media: ${fuori.map((m) => `${meseCorto(m.mese)} (${(infoMese(m).nota ?? "manca qualcosa").replace(/\.$/, "").replace(/^M/, "m").replace(/^L/, "l")})`).join("; ")}. «—» = manca il dato, non è zero (in Excel la cella è vuota).` : undefined;
  const se = (ok: boolean, v: number | null | undefined) => (ok ? v ?? null : null);
  const file = (cosa: string) => `${cosa} ${nome} ${anno}`;

  // «Di cosa è fatto il costo di una rotta»: la media dei mesi buoni e ogni mese, voce per voce (gli altri costi con il loro dettaglio)
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const voceBarra = (v: VoceRotta, valore: number | null | undefined, dentro?: { nome: string; valore: number }[]): VoceBarra =>
    ({ chiave: v, nome: nomeVoce(v), colore: COLORE_VOCE[v], scuro: v === "elettricita", valore: valore ?? null, ...(v === "altri" ? { dentro: dentro ?? [] } : {}) });
  const dentroMese = (m: MeseCosti) => (m.rotte ? (d.altri[m.mese] ?? []).map((x) => ({ nome: x.nome, valore: r2(x.euro / m.rotte!), euro: x.euro })) : []);
  // per la media: le tipologie sommate sui mesi buoni che hanno la voce, divise per le rotte di quegli stessi mesi
  const dentroMedia = (() => {
    const rotte = p.voci.altri?.rotte ?? 0, per = new Map<string, number>();
    for (const m of d.mesi) if (meseBuono(m) && "altri" in m.costi) for (const x of d.altri[m.mese] ?? []) per.set(x.nome, (per.get(x.nome) ?? 0) + x.euro);
    return rotte ? [...per].map(([n, e]) => ({ nome: n, valore: r2(e / rotte), euro: r2(e) })).sort((a, b) => b.euro - a.euro) : [];
  })();
  const sommaMedia = r2(voci.reduce((t, v) => t + (p.voci[v]?.perRotta ?? 0), 0));
  const periodiBarra: PeriodoBarra[] = p.mesi.length === 0 ? [] : [
    { chiave: "media", pillola: "Media", titolo: `Media di ${quando}`, sotto: `${num(p.rotte)} rotte`, buono: true, totale: p.totale, voci: voci.map((v) => voceBarra(v, p.voci[v]?.perRotta, dentroMedia)),
      nota: p.totale !== null && Math.abs(sommaMedia - p.totale) >= 0.01 ? `${parziali.map((v) => nomeVoce(v)).join(" e ")}: ${parziali.length === 1 ? "c'è" : "ci sono"} solo in alcuni mesi, e ${parziali.length === 1 ? "è divisa" : "sono divise"} per le rotte di quei mesi. Per questo le voci sommate danno ${eur2(sommaMedia)} € e non ${eur2(p.totale)} €.` : undefined },
    ...righe.map(({ m, x, ok }): PeriodoBarra => ({
      chiave: m.mese, pillola: meseCorto(m.mese).slice(0, 3), titolo: etichettaMese(m.mese), sotto: m.rotte === null ? "rotte: il dato manca" : `${num(m.rotte)} rotte${m.intero ? "" : ", non tutto il mese"}`, buono: ok,
      perche: ok ? undefined : (infoMese(m).nota ?? ""), totale: ok ? x.totale : null,
      voci: ok ? voci.filter((v) => v in m.costi).map((v) => voceBarra(v, x.voci[v], dentroMese(m))) : [],
    })),
  ];
  // le rotte di Amazon possono avere il mezzo (cargo bike: due blocchi = una rotta): allora si scrivono con un decimale
  const fRotte: Formato = d.mesi.some((m) => m.rotte !== null && m.rotte % 1 !== 0) ? "numero1" : "numero";
  const tuttoColonne = ["Mese", "Rotte", "Ricavo per rotta", ...voci.map((v) => `${nomeVoce(v)} per rotta`), "Costo per rotta", "Resta per rotta"];
  const tuttoFormati: (Formato | null)[] = [null, fRotte, "euro2", ...voci.map(() => "euro2" as const), "euro2", "euro2"];

  return (
    <>
    {/* è l'ultima scheda di GLS: arrivando da lì la riga resta, e si torna alle altre pagine di GLS */}
    {cliente === "gls" && <SchedeGls attiva={ROTTA_GLS} />}
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/conto-economico/rotta" title="Quanto costa una rotta"
        subtitle="Quanto spendiamo per ogni rotta, voce per voce, e quanto resta." />
      <div className="flex flex-wrap items-center gap-2">
        {ufficio && <><Link href={qs({ cliente: "amazon", anno: annoChiesto })} className={pill(cliente === "amazon")} aria-current={cliente === "amazon" ? "page" : undefined}>Amazon</Link>
        <Link href={qs({ cliente: "gls", ds: undefined, anno: annoChiesto })} className={pill(cliente === "gls")} aria-current={cliente === "gls" ? "page" : undefined}>GLS</Link></>}
        <span className="ml-auto flex flex-wrap gap-2 text-sm">
          <Link href={qs({ anno: String(Number(anno) - 1) })} className="btn-secondary">‹ {Number(anno) - 1}</Link>
          {anno < oggi && <Link href={qs({ anno: String(Number(anno) + 1) })} className="btn-secondary">{Number(anno) + 1} ›</Link>}
          {ufficio ? <Link href="/conto-economico" className="btn-secondary">Quanto ci resta</Link> : <Link href="/gls/pacco" className="btn-secondary">Costo di un pacco GLS</Link>}
          {cliente === "gls" && pulsantiGls(user, [{ href: "/costi/gls/mandati", nome: "Penali e mandati GLS" }]).map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}
        </span>
      </div>
      {cliente === "amazon" && <FiltroDs base="/conto-economico/rotta" parametri={{ cliente: "amazon", anno: annoChiesto }} attiva={ds} />}
      <AnnoPrima vuoto={vuoto} anno={anno} href={qs({ anno: vuoto ?? undefined })} />

      {p.mesi.length === 0 ? (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Per {nome} nel {anno} non c&apos;è ancora un mese completo di rotte e costi: quanto costa una rotta non si può dire.{cliente === "gls" && <> Le rotte di GLS vengono dai mandati: <Link className="underline" href="/costi/gls/mandati">guarda quali mancano</Link>.</>}</p>
      ) : (
        <>
          <p className="text-[17px] leading-snug">
            Una rotta di <b>{nome}</b> costa in media <b>{eur2(p.totale)} €</b>{p.ricavo !== null && <> e ne rende <b>{eur2(p.ricavo)} €</b>: restano <b className={p.margine !== null && p.margine < 0 ? "text-danger" : ""}>{eur2(p.margine)} €</b> a rotta</>}.
            <span className="text-sm text-ink-muted"> Media di {quando}: {num(p.rotte)} rotte{fuori.length ? `. ${fuori.length > 3 ? `${fuori.length} mesi restano fuori: non hanno` : `Fuori ${fuori.map((m) => soloMese(m.mese).toLowerCase()).join(", ")}: non ${fuori.length === 1 ? "ha" : "hanno"}`} ancora tutti i costi e tutte le rotte` : ""}.</span>
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Numero titolo="Costo di una rotta" valore={p.totale} base={p.ricavo} sotto={`tutte le voci, ${num(p.rotte)} rotte`} href="#mesi" />
            {voci.filter((v) => v !== "parcheggi" && v !== "altri").map((v) => (
              <Numero key={v} titolo={`${nomeVoce(v)} per rotta`} valore={p.voci[v]?.perRotta} base={p.voci[v] && p.voci[v]!.mesi === p.mesi.length ? p.ricavo : undefined}
                sotto={p.voci[v] ? `${eur0(p.voci[v]!.euro)} € su ${num(p.voci[v]!.rotte)} rotte${p.voci[v]!.mesi < p.mesi.length ? ` (${p.voci[v]!.mesi} mesi su ${p.mesi.length})` : ""}` : "il dato non c'è"} href="#mesi" />
            ))}
          </div>
          <div id="voci" className="card scroll-mt-28 p-4 md:p-5">
            <h2 className="mb-2 flex items-center text-[17px] font-semibold">Di cosa è fatto il costo di una rotta<Guida cosa={`Il costo di una rotta di ${nome} diviso nelle sue voci: la media dei mesi completi e, scegliendo in alto, ogni mese.`} da="Gli stessi numeri delle tessere qui sopra e della tabella mese per mese: i costi di «Quanto ci resta» divisi per le rotte dello stesso mese." come={`Ogni voce in euro per rotta, con il suo peso sul costo di una rotta. Ogni voce ha il suo nome e il suo colore, sempre lo stesso. Toccando «Altri costi» si vede di cosa sono fatti, tipologia per tipologia, come li scrive la contabilità.`} perche="Per vedere dove vanno i soldi di una rotta, e se un mese è diverso dagli altri." /></h2>
            <CostoPerMese periodi={periodiBarra} fornitori={ufficio ? "/costi/consuntivo#fornitori" : undefined} />
          </div>
        </>
      )}

      {cliente === "gls" && (
        <section id="energia" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Gasolio, elettricità e pedaggi per rotta<Guida cosa="Quanto costa di gasolio una rotta fatta con un furgone normale, quanto costa di elettricità una rotta fatta con un furgone elettrico, e i pedaggi per rotta." da="Carburante, energia (Gewiss, JoinOn) e pedaggi dal conto di GLS in «Quanto ci resta»; le rotte dai mandati; quale furgone ha fatto la rotta dal «GLS Log Giornaliero» e dalla scheda del mezzo (alimentazione)." come="Gasolio del mese ÷ rotte normali; elettricità del mese ÷ rotte elettriche; pedaggi ÷ tutte le rotte. L'elettricità si vede solo nei mesi con la contabilità GLS, che la registra a salti: va guardata sul periodo, non sul mese. Una rotta è elettrica se quel giorno il palmare è uscito con un furgone elettrico; tutte le altre sono normali, comprese le poche di cui manca la targa. Il mese entra solo se del 90% delle rotte si sa il furgone." perche="Il gasolio non si divide sulle rotte elettriche e l'elettricità non si divide su quelle a gasolio: lo ha deciso il titolare." /></h2>
          <div className="mb-3 grid gap-3 md:grid-cols-3">
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Gasolio, per rotta normale</div><div className="text-[24px] font-bold">{p.carburante.perRotta === null ? "—" : `${eur2(p.carburante.perRotta)} €`}</div><div className="text-xs text-ink-muted">{p.carburante.mesi.length ? `${eur0(p.carburante.euro)} € su ${num(p.carburante.rotte)} rotte normali · ${tratti(p.carburante.mesi)}` : "non c'è ancora un mese in cui si sa quali rotte sono elettriche"}</div>{p.carburante.tutte.perRotta !== null && <div className="mt-1 text-sm">Su tutte le rotte degli stessi mesi: <b>{eur2(p.carburante.tutte.perRotta)} €</b> <span className="text-xs text-ink-muted">({num(p.carburante.tutte.rotte)} rotte)</span></div>}</div>
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Elettricità, per rotta elettrica</div><div className="text-[24px] font-bold">{p.elettricita.perRotta === null ? "—" : `${eur2(p.elettricita.perRotta)} €`}</div><div className="text-xs text-ink-muted">{p.elettricita.mesi.length ? `${eur0(p.elettricita.euro)} € su ${num(p.elettricita.rotte)} rotte elettriche · ${tratti(p.elettricita.mesi)}` : "serve un mese con la contabilità e con le rotte elettriche"}</div>{p.elettricita.tutte.perRotta !== null && <div className="mt-1 text-sm">Su tutte le rotte degli stessi mesi: <b>{eur2(p.elettricita.tutte.perRotta)} €</b> <span className="text-xs text-ink-muted">({num(p.elettricita.tutte.rotte)} rotte)</span></div>}</div>
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Pedaggi, per rotta</div><div className="text-[24px] font-bold">{p.voci.pedaggi ? `${eur2(p.voci.pedaggi.perRotta)} €` : "—"}</div><div className="text-xs text-ink-muted">{p.voci.pedaggi ? `${eur0(p.voci.pedaggi.euro)} € su ${num(p.voci.pedaggi.rotte)} rotte · ${tratti(p.mesi)}` : ""}</div><div className="mt-1 text-sm text-ink-muted">Per tutte le rotte, elettriche o no.</div></div>
          </div>
          <p className="mb-2 text-xs text-ink-muted">Gasolio, elettricità e pedaggi insieme, su tutte le rotte: <b>{p.energiaPedaggi.perRotta === null ? "—" : `${eur2(p.energiaPedaggi.perRotta)} € a rotta`}</b>{p.energiaPedaggi.mesi.length ? ` (${tratti(p.energiaPedaggi.mesi)})` : ""}. L&apos;elettricità guardala sul periodo, non sul mese: la contabilità la registra a salti.</p>
          <div id="energia-mesi" className="mb-3 scroll-mt-28">
            <h3 className="mb-2 flex items-center text-[15px] font-semibold">Mese per mese<Guida cosa="Per ogni mese: il gasolio di una rotta normale, l'elettricità di una rotta elettrica e i pedaggi di una rotta." da="Gli stessi numeri della tabella completa qui sotto." come="Gasolio ÷ rotte normali, elettricità ÷ rotte elettriche, pedaggi ÷ tutte le rotte del mese. Dove la linea si interrompe il dato manca: non è zero." perche="Per vedere se una delle tre voci sale o scende nel tempo. L'elettricità va letta sul periodo: la contabilità la registra a salti." /></h3>
            <LineeMese mesi={punti} formato="euro2" altezza={220} descrizione="Gasolio per rotta normale, elettricità per rotta elettrica e pedaggi per rotta di GLS, mese per mese"
              serie={[
                { nome: "Gasolio, per rotta normale", colore: COLORI.blu, valori: righe.map(({ x, ok }) => se(ok, x.carburanteNormale)) },
                { nome: "Elettricità, per rotta elettrica", colore: COLORI.arancio, valori: righe.map(({ x, ok }) => se(ok, x.elettricitaElettrica)) },
                { nome: "Pedaggi, per rotta", colore: COLORI.acqua, valori: righe.map(({ x, ok }) => se(ok, x.voci.pedaggi)) },
              ]}
              extra={[{ nome: "Rotte normali", valori: righe.map(({ m }) => (m.normali === null ? null : num(m.normali))) }, { nome: "Rotte elettriche", valori: righe.map(({ m }) => (m.elettriche === null ? null : num(m.elettriche))) }]} />
            <VediNumeri file={file("Carburante elettricità pedaggi per rotta")} colonne={["Mese", "Carburante, per rotta normale", "Elettricità, per rotta elettrica", "Pedaggi, per rotta"]} formati={[null, "euro2", "euro2", "euro2"]}
              righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), se(ok, x.carburanteNormale), se(ok, x.elettricitaElettrica), se(ok, x.voci.pedaggi)])}
              totale={["Totale dei mesi completi", p.carburante.perRotta, p.elettricita.perRotta, p.voci.pedaggi?.perRotta ?? null]} nota={notaFuori} />
          </div>
          <Esplodi dentro titolo="Tabella completa" riassunto={`${num(p.carburante.rotte)} rotte normali e ${num(p.elettricita.rotte)} elettriche nei mesi che si possono contare`}>
          <p className="px-3 pb-2"><ScaricaExcel file={file("Carburante elettricità pedaggi mese per mese")} colonne={["Mese", "Rotte normali", "Carburante €", "Carburante per rotta normale", "Rotte elettriche", "Elettricità €", "Elettricità per rotta elettrica", "Pedaggi €", "Pedaggi per rotta"]} formati={[null, fRotte, "euro", "euro2", "numero", "euro", "euro2", "euro", "euro2"]}
            righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.normali, m.costi.carburante ?? null, se(ok, x.carburanteNormale), m.elettriche, "elettricita" in m.costi ? m.costi.elettricita ?? null : null, se(ok, x.elettricitaElettrica), m.costi.pedaggi ?? null, se(ok, x.voci.pedaggi)])}
            totale={["Totale dei mesi completi", p.carburante.rotte, p.carburante.euro, p.carburante.perRotta, p.elettricita.rotte, p.elettricita.euro, p.elettricita.perRotta, p.voci.pedaggi?.euro ?? null, p.voci.pedaggi?.perRotta ?? null]} nota={notaFuori} /></p>
          <div className="overflow-x-auto px-3 pb-3">
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <th>Mese</th>
              <ThSpiegato className="text-right" cosa="Rotte fatte con un furgone che non è elettrico." come="Tutte le rotte meno quelle elettriche: dentro ci sono anche le poche di cui nel log manca la targa." da="I mandati di GLS e il log dei furgoni.">Rotte normali</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il carburante del mese, in euro senza IVA." da="La contabilità GLS e, dove manca, il gasolio Q8 del mese.">Carburante €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Carburante di una rotta normale." come="Carburante ÷ rotte normali.">€ a rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte in cui il palmare è uscito con un furgone elettrico." da="Log dei furgoni e alimentazione nella scheda del mezzo.">Rotte elettriche</ThSpiegato>
              <ThSpiegato className="text-right" cosa="L'energia per i furgoni elettrici nel mese (Gewiss, JoinOn)." da="Contabilità GLS. Senza la contabilità del mese il dato manca.">Elettricità €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Elettricità di una rotta elettrica." come="Elettricità ÷ rotte elettriche.">€ a rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Pedaggi e ZTL del mese." da="La contabilità GLS e, dove manca, il Telepass del mese.">Pedaggi €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Pedaggi di una rotta." come="Pedaggi ÷ tutte le rotte del mese.">€ a rotta</ThSpiegato>
            </tr></thead>
            <tbody>
              {d.mesi.map((m) => { const x = perRotta(m), ok = meseBuono(m); return (
                <tr key={m.mese} className={ok ? "" : "text-ink-muted"}>
                  <td className="whitespace-nowrap">{soloMese(m.mese)}{!ok && <BadgeDato info={infoMese(m)} className="ml-1" />}</td>
                  <td className="text-right font-mono">{num(m.normali)}</td><td className="text-right font-mono">{eur0(m.costi.carburante)}</td><td className="text-right font-mono font-semibold">{ok ? eur2(x.carburanteNormale) : "—"}</td>
                  <td className="text-right font-mono">{num(m.elettriche)}</td><td className="text-right font-mono">{"elettricita" in m.costi ? eur0(m.costi.elettricita) : "—"}</td><td className="text-right font-mono font-semibold">{ok ? eur2(x.elettricitaElettrica) : "—"}</td>
                  <td className="text-right font-mono">{eur0(m.costi.pedaggi)}</td><td className="text-right font-mono font-semibold">{ok ? eur2(x.voci.pedaggi) : "—"}</td>
                </tr>
              ); })}
            </tbody>
            <tfoot><tr className="font-semibold">
              <td>Totale dei mesi completi</td>
              <td className="text-right font-mono">{num(p.carburante.rotte)}</td><td className="text-right font-mono">{eur0(p.carburante.euro)}</td><td className="text-right font-mono">{eur2(p.carburante.perRotta)}</td>
              <td className="text-right font-mono">{num(p.elettricita.rotte)}</td><td className="text-right font-mono">{eur0(p.elettricita.euro)}</td><td className="text-right font-mono">{eur2(p.elettricita.perRotta)}</td>
              <td className="text-right font-mono">{eur0(p.voci.pedaggi?.euro)}</td><td className="text-right font-mono">{eur2(p.voci.pedaggi?.perRotta)}</td>
            </tr></tfoot>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Nel totale ogni colonna somma solo i mesi che hanno il dato. «—» = manca il dato, non è zero.</p>
          </div>
          </Esplodi>
        </section>
      )}

      <section id="mesi" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 flex items-center text-[19px] font-semibold">{nome}, mese per mese: euro per rotta<Guida cosa={`Per ogni mese del ${anno} quanto rende una rotta, quanto costa voce per voce e quanto resta.`} da={`Ricavi e costi: «Quanto ci resta» (stessi numeri). Rotte: ${fonteRotte}.`} come="Ogni voce del mese ÷ le rotte del mese. Le voci sommate danno il costo di una rotta; ricavo − costo = quello che resta. Il totale somma i mesi completi: costi sommati ÷ rotte sommate, non la media delle medie." perche={ufficio ? "Per confrontare Amazon e GLS, e i mesi tra loro, sulla stessa misura: la rotta." : "Per confrontare i mesi tra loro sulla stessa misura: la rotta."} /></h2>
        <p className="mb-3 text-sm text-ink-muted">{p.mesi.length ? `${p.mesi.length === 1 ? "Un mese completo" : `${p.mesi.length} mesi completi`} su ${d.mesi.length}${fuori.length ? `; fuori ${fuori.map((m) => soloMese(m.mese).toLowerCase()).join(", ")}` : ""}.` : "Nessun mese ha ancora tutti i costi."} Un mese è completo se ha tutte le rotte e tutti i costi; gli altri nei grafici non ci sono.</p>
        {p.mesi.length > 0 && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-2 flex items-center text-[15px] font-semibold">Quanto rende e quanto costa una rotta<Guida cosa="Due linee: il ricavo di una rotta e il costo di una rotta, mese per mese. Lo spazio tra le due è quello che resta." da="Gli stessi numeri della tabella completa qui sotto." come="Ricavi del mese ÷ rotte e costi del mese ÷ rotte. Toccando un mese si leggono i valori e quello che resta." perche="Fa vedere subito un mese in cui il costo di una rotta si avvicina al ricavo, o lo supera." /></h3>
              <LineeMese mesi={punti} formato="euro2" altezza={220} daZero={false} descrizione={`Ricavo e costo di una rotta di ${nome}, mese per mese`}
                serie={[{ nome: "Ricavo di una rotta", colore: COLORI.blu, valori: righe.map(({ x, ok }) => se(ok, x.ricavo)) }, { nome: "Costo di una rotta", colore: COLORI.arancio, valori: righe.map(({ x, ok }) => se(ok, x.totale)) }]}
                extra={[{ nome: "Resta", valori: righe.map(({ x, ok }) => (ok && x.margine !== null ? `${eur2(x.margine)} €` : null)) }, { nome: "Rotte", valori: righe.map(({ m }) => (m.rotte === null ? null : num(m.rotte))) }]} />
              <VediNumeri file={file("Ricavo e costo per rotta")} colonne={["Mese", "Rotte", "Ricavo per rotta", "Costo per rotta", "Resta per rotta"]} formati={[null, fRotte, "euro2", "euro2", "euro2"]}
                righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.rotte, se(ok, x.ricavo), se(ok, x.totale), se(ok, x.margine)])}
                totale={[`Totale dei mesi completi (${p.mesi.length})`, p.rotte, p.ricavo, p.totale, p.margine]} nota={notaFuori} />
            </div>
            <div className="min-w-0">
              <h3 className="mb-2 flex items-center text-[15px] font-semibold">Di cosa è fatto il costo, mese per mese<Guida cosa="Una colonna per mese: il costo di una rotta diviso nelle sue voci, con gli stessi colori della barra in alto." da="Gli stessi numeri della tabella completa qui sotto." come="Ogni voce del mese ÷ le rotte del mese. Toccando una colonna si leggono tutte le voci del mese." perche="Quando il costo di una rotta sale, fa vedere quale voce lo ha fatto salire." /></h3>
              <ColonnePezzi formato="euro2" altezza={220} descrizione={`Costo di una rotta di ${nome} diviso per voce, mese per mese`}
                serie={voci.map((v) => ({ nome: nomeVoce(v), colore: COLORE_VOCE[v] }))}
                periodi={righe.map(({ m, x, ok }, i) => ({ chiave: m.mese, etichetta: punti[i].etichetta, nome: punti[i].nome, pieno: ok, nota: punti[i].nota, parti: voci.map((v) => (ok && v in m.costi ? x.voci[v] ?? null : null)) }))} />
              <VediNumeri file={file("Costo per rotta voce per voce")} colonne={["Mese", ...voci.map((v) => nomeVoce(v)), "Costo per rotta"]} formati={[null, ...voci.map(() => "euro2" as const), "euro2"]}
                righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), ...voci.map((v) => (ok && v in m.costi ? x.voci[v] ?? null : null)), se(ok, x.totale)])}
                totale={[`Totale dei mesi completi (${p.mesi.length})`, ...voci.map((v) => p.voci[v]?.perRotta ?? null), p.totale]} nota={notaFuori} />
            </div>
          </div>
        )}
        <div className="mt-4">
        <Esplodi dentro titolo="Tabella completa" riassunto="Tutti i numeri mese per mese, con il peso di ogni costo sul ricavo">
        <div className="overflow-x-auto">

        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted"><span>In grigio i mesi fuori dalla media. In piccolo il peso di ogni costo sul ricavo della rotta.{parziali.length > 0 && ` ${parziali.map((v) => nomeVoce(v)).join(" e ")}: nella riga in fondo valgono solo i mesi che ce l'hanno, quindi le voci sommate non danno il totale.`}</span>
          <ScaricaExcel file={file("Costo per rotta mese per mese")} colonne={tuttoColonne} formati={tuttoFormati}
            righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.rotte, se(ok, x.ricavo), ...voci.map((v) => (ok && v in m.costi ? x.voci[v] ?? null : null)), se(ok, x.totale), se(ok, x.margine)])}
            totale={[`Totale dei mesi completi (${p.mesi.length})`, p.rotte, p.ricavo, ...voci.map((v) => p.voci[v]?.perRotta ?? null), p.totale, p.margine]} nota={notaFuori} /></p>
        <table className="table-base text-sm" data-tabella-intera>
          <thead><tr>
            <th>Mese</th>
            <ThSpiegato className="text-right" cosa="Le rotte del mese." da={cliente === "gls" ? "I mandati di GLS: un palmare che in un giorno ha fatto la giornata (GG maggiore di zero) è una rotta; mezza giornata vale una rotta." : "Le rotte in fattura, con la regola di Fatturato."}>Rotte</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto rende una rotta." come="Ricavi del mese ÷ rotte.">Ricavo</ThSpiegato>
            {voci.map((v) => <ThSpiegato key={v} className="text-right" cosa={`${nomeVoce(v)} per rotta.`} come={`${nomeVoce(v)} del mese ÷ tutte le rotte del mese.`} da={v === "elettricita" ? "Energia per i furgoni elettrici (Gewiss, JoinOn) dalla contabilità GLS: tolta dai furgoni e messa a parte." : v === "furgoni" ? "I «mezzi» di «Quanto ci resta»: noleggi, servizi, danni e multe." : v === "pedaggi" && cliente === "amazon" ? "Tutto il totale Telepass del mese: pedaggi, Area C e le altre voci pagate con il Telepass." : "Quanto ci resta."}>{nomeVoce(v)}</ThSpiegato>)}
            <ThSpiegato className="text-right" cosa="Il costo di una rotta." come="Tutti i costi del mese ÷ rotte.">Costo</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quello che resta di una rotta." come="Ricavo per rotta − costo per rotta.">Resta</ThSpiegato>
          </tr></thead>
          <tbody>
            {d.mesi.map((m) => { const x = perRotta(m), ok = meseBuono(m), info = infoMese(m); return (
              <tr key={m.mese} className={ok ? "" : "text-ink-muted"}>
                <td className="whitespace-nowrap">{ufficio ? <Link className="underline decoration-dotted" href={`/conto-economico?mese=${m.mese}${ds ? `&ds=${ds}` : ""}#per-ds`}>{soloMese(m.mese)}</Link> : soloMese(m.mese)}{info.stato !== "definitivo" && <BadgeDato info={info} className="ml-1" />}</td>
                <td className="text-right font-mono">{num(m.rotte)}{m.rotte !== null && !m.intero && <span className="block text-xs">non tutto il mese</span>}</td>
                <td className="text-right font-mono">{ok ? eur2(x.ricavo) : "—"}</td>
                {voci.map((v) => <td key={v} className="text-right font-mono">{ok && v in m.costi ? eur2(x.voci[v]) : "—"}{ok && <Quota valore={x.voci[v]} base={x.ricavo} su="" className="block" />}</td>)}
                <td className="text-right font-mono font-semibold">{ok ? eur2(x.totale) : "—"}{ok && <Quota valore={x.totale} base={x.ricavo} su="" className="block" />}</td>
                <td className={`text-right font-mono font-semibold ${ok && x.margine !== null && x.margine < 0 ? "text-danger" : ""}`}>{ok ? eur2(x.margine) : "—"}</td>
              </tr>
            ); })}
          </tbody>
          <tfoot><tr className="font-semibold">
            <td>Totale dei mesi completi ({p.mesi.length})</td><td className="text-right font-mono">{num(p.rotte)}</td><td className="text-right font-mono">{eur2(p.ricavo)}</td>
            {voci.map((v) => <td key={v} className="text-right font-mono">{eur2(p.voci[v]?.perRotta)}</td>)}
            <td className="text-right font-mono">{eur2(p.totale)}</td><td className={`text-right font-mono ${p.margine !== null && p.margine < 0 ? "text-danger" : ""}`}>{eur2(p.margine)}</td>
          </tr></tfoot>
        </table>
        </div>
        </Esplodi>
        </div>
      </section>

      <Esplodi id="euro" titolo="Quanto fa in euro, mese per mese" riassunto={p.mesi.length ? `${eur0(p.totaleCosti)} € di costi su ${num(p.rotte)} rotte nei mesi completi` : "per rifare la divisione a mano"}>
        <div>
          <p className="mb-2 flex items-center text-xs text-ink-muted">I ricavi, i costi e le rotte da cui vengono i numeri sopra.<Guida cosa="Ricavi, costi per voce e rotte di ogni mese, in euro." da="Quanto ci resta e le rotte del mese." come="Sono i numeri che, divisi per le rotte, danno gli euro per rotta. Nel grafico i costi di un mese fuori dalla media non si disegnano; in «Vedi i numeri» ci sono tutti." perche="Per rifare il conto a mano e controllarlo." /></p>
          <LineeMese mesi={punti} formato="euro" altezza={220} descrizione={`Ricavi e costi di ${nome} in euro, mese per mese`}
            serie={[{ nome: "Ricavi", colore: COLORI.blu, valori: righe.map(({ m }) => m.ricavi) }, { nome: "Costi", colore: COLORI.arancio, valori: righe.map(({ m, ok }) => se(ok, totaleCosti(m))) }]}
            extra={[{ nome: "Rotte", valori: righe.map(({ m }) => (m.rotte === null ? null : num(m.rotte))) }]} />
          <VediNumeri file={file("Ricavi costi e rotte in euro")} colonne={["Mese", "Rotte", "Ricavi", ...voci.map((v) => nomeVoce(v)), "Costi"]} formati={[null, fRotte, "euro", ...voci.map(() => "euro" as const), "euro"]}
            righe={righe.map(({ m, ok }) => [nomeMese(m, ok), m.rotte, m.ricavi, ...voci.map((v) => (v in m.costi ? m.costi[v] ?? null : null)), totaleCosti(m)])}
            totale={[`Totale dei mesi completi (${p.mesi.length})`, p.rotte, p.ricavi, ...voci.map((v: VoceRotta) => p.voci[v]?.euro ?? null), p.totaleCosti]} nota={notaFuori} />
        </div>
      </Esplodi>
    </div>
    </>
  );
}
