import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { AnnoPrima } from "@/components/AnnoPrima";
import { annoScelto, apriAnno } from "@/domain/annoDaAprire";
import { oggiRoma } from "@/lib/compliance/dati";
import { ThSpiegato } from "@/components/ThSpiegato";
import { Quota } from "@/components/Quota";
import { LineeMese, ScaricaExcel, VediNumeri, type PuntoMese } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import { CostoPerMese, type PeriodoBarra, type VoceBarra } from "../../conto-economico/rotta/CostoPerMese";
import { etichettaMese } from "@/lib/mesi";
import { costiPerPaccoGls } from "@/lib/gls/perPacco";
import { cinqueDelMese, cinqueDelPeriodo, mesiPerPacco, type CinquePacco } from "@/domain/gls/perPacco";
import { ETICHETTA_ROTTA, VOCI_ROTTA, meseBuono, perRotta, periodo, totaleCosti, type MeseCosti, type VoceRotta } from "@/domain/conto/perRotta";
import { ROTTA_GLS, pulsantiGls } from "../../schedeGls";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Costo di un pacco GLS — FleetDSP" };

/** Gli stessi colori di «Quanto costa una rotta»: una voce ha sempre lo stesso colore. */
const COLORE_VOCE: Record<VoceRotta, string> = { personale: COLORI.blu, furgoni: COLORI.arancio, carburante: COLORI.acqua, elettricita: COLORI.giallo, pedaggi: COLORI.rosa, parcheggi: COLORI.verde, altri: "#8b95a3" };
const MIGLIAIA = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;
const eur2 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const eur0 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : Math.round(x).toLocaleString("it-IT", MIGLIAIA));
const num = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", MIGLIAIA));
const pct1 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : `${x.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);
const meseCorto = (m: string) => etichettaMese(m).split(" ")[0].toLowerCase();
const soloMese = (m: string) => etichettaMese(m).split(" ")[0];
/** «gennaio–giugno, settembre–novembre»: i mesi in fila si scrivono come un tratto solo. */
function tratti(mesi: string[]): string {
  const out: string[] = [];
  let da = "", a = "";
  const chiudi = () => { if (da) out.push(da === a ? meseCorto(da) : `${meseCorto(da)}–${meseCorto(a)}`); };
  for (const m of [...mesi].sort()) {
    if (a && Number(m.slice(5)) === Number(a.slice(5)) + 1 && m.slice(0, 4) === a.slice(0, 4)) a = m; else { chiudi(); da = a = m; }
  }
  chiudi();
  return out.join(", ");
}
/** Perché un mese resta fuori dalla media, in parole. */
function perche(m: MeseCosti, haPacchi: boolean): string {
  if (!haPacchi) return "il mandato del mese non è caricato";
  if (m.mancanti.length || totaleCosti(m) === null) return `mancano: ${m.mancanti.join(", ") || "alcuni costi"}`;
  if (!m.intero) return "il mandato non copre ancora tutto il mese";
  return "manca qualcosa";
}

function Numero({ titolo, valore, sotto, base, su, rosso = false }: { titolo: string; valore: number | null | undefined; sotto: string; base?: number | null; su?: string; rosso?: boolean }) {
  return (
    <a href="#mesi" className="card flex flex-col gap-0.5 p-4 hover:border-brand">
      <span className="text-sm font-semibold text-ink-muted">{titolo}</span>
      <span className={`text-[26px] font-bold leading-tight ${rosso ? "text-danger" : ""}`}>{valore === null || valore === undefined ? "—" : `${eur2(valore)} €`}<span aria-hidden className="ml-1 text-sm font-normal text-ink-muted">›</span></span>
      {base !== undefined && su && <Quota valore={valore} base={base} su={su} />}
      <span className="text-xs text-ink-muted">{sotto}</span>
    </a>
  );
}

export default async function CostoPaccoGlsPage({ searchParams }: { searchParams: Promise<{ anno?: string; mese?: string }> }) {
  const user = await requireUser();
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  const oggi = oggiRoma().slice(0, 4);
  // senza un anno nell'indirizzo: quello di oggi, o quello prima finché l'anno nuovo non ha un mese buono
  const { anno, dati: d, vuoto } = await apriAnno({ scelto: annoScelto(sp.anno, sp.mese), oggi: oggiRoma(), leggi: costiPerPaccoGls, buono: (x) => cinqueDelPeriodo(x.mesi, x.pacchi) !== null });
  const pacchi = new Map(d.pacchi.map((p) => [p.mese, p]));
  const media = cinqueDelPeriodo(d.mesi, d.pacchi);
  // mese per mese: gli stessi conti, un mese alla volta; un mese non buono non ha numeri (manca, non è zero)
  const righe = d.mesi.map((m) => ({ m, p: pacchi.get(m.mese), c: cinqueDelMese(m, pacchi.get(m.mese)) }));
  const scelto = sp.mese && righe.find((r) => r.m.mese === sp.mese) ? sp.mese : "";
  const rigaScelta = righe.find((r) => r.m.mese === scelto);
  const vista: CinquePacco | null = scelto ? rigaScelta?.c ?? null : media;
  const fuori = righe.filter((r) => !r.c);
  const quando = media ? `${tratti(media.mesi)} ${anno}` : "";
  const ricavoParziale = !!media && media.mesiRicavo.length > 0 && media.mesiRicavo.length < media.mesi.length;
  const notaRicavo = ricavoParziale ? `Ricavo e margine: solo ${tratti(media!.mesiRicavo)} (${media!.mesiRicavo.length} mesi su ${media!.mesi.length}), perché negli altri il ricavo di GLS nel sito manca. Il margine è ricavo meno costo di quei mesi, non la differenza dei due numeri qui sopra.` : "";
  // l'anno si scrive sempre: senza, a gennaio chi tocca l'anno nuovo tornerebbe a quello prima
  const qs = (x: Record<string, string | undefined>) => { const q = new URLSearchParams(Object.entries({ anno, ...x }).filter(([, v]) => !!v) as [string, string][]).toString(); return `/gls/pacco${q ? `?${q}` : ""}`; };
  const pill = (on: boolean, spento = false) => `inline-flex h-9 shrink-0 items-center rounded-full border px-3 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : spento ? "border-dashed border-line text-ink-muted hover:border-brand" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;

  // grafico: costo e ricavo di un pacco consegnato, mese per mese
  const punti: PuntoMese[] = righe.map(({ m, p, c }) => ({ chiave: m.mese, etichetta: meseCorto(m.mese).slice(0, 3), nome: etichettaMese(m.mese), pieno: !!c, nota: c ? undefined : `Fuori dalla media: ${perche(m, !!p)}.` }));
  const nomeMese = (m: MeseCosti, ok: boolean) => `${soloMese(m.mese)}${ok ? "" : " *"}`;
  const notaFuori = fuori.length ? `* Fuori dalla media: ${fuori.map(({ m, p }) => `${meseCorto(m.mese)} (${perche(m, !!p)})`).join("; ")}. Dove il dato manca c'è «—» (in Excel la cella è vuota): non è zero.` : undefined;

  // «Di cosa è fatto il costo di un pacco consegnato»: la media e ogni mese, voce per voce (le stesse voci del costo per rotta)
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const perCons = mesiPerPacco(d.mesi, d.pacchi, "consegnati"), pc = periodo(perCons.filter((m) => !media || media.mesi.includes(m.mese)));
  const voci = VOCI_ROTTA.filter((v) => d.mesi.some((m) => v in m.costi));
  const voceBarra = (v: VoceRotta, valore: number | null | undefined, dentro?: { nome: string; valore: number; euro?: number }[]): VoceBarra =>
    ({ chiave: v, nome: ETICHETTA_ROTTA[v], colore: COLORE_VOCE[v], scuro: v === "elettricita", valore: valore ?? null, ...(v === "altri" ? { dentro: dentro ?? [] } : {}) });
  const dentroMese = (mese: string, n: number) => (n ? (d.altri[mese] ?? []).map((x) => ({ nome: x.nome, valore: r2(x.euro / n), euro: x.euro })) : []);
  const dentroMedia = (() => {
    const n = pc.voci.altri?.rotte ?? 0, per = new Map<string, number>();
    for (const m of perCons) if (media?.mesi.includes(m.mese) && "altri" in m.costi) for (const x of d.altri[m.mese] ?? []) per.set(x.nome, (per.get(x.nome) ?? 0) + x.euro);
    return n ? [...per].map(([nome, e]) => ({ nome, valore: r2(e / n), euro: r2(e) })).sort((a, b) => (b.euro ?? 0) - (a.euro ?? 0)) : [];
  })();
  const parziali = voci.filter((v) => pc.voci[v] && pc.voci[v]!.mesi < pc.mesi.length);
  const sommaMedia = r2(voci.reduce((t, v) => t + (pc.voci[v]?.perRotta ?? 0), 0));
  const periodiBarra: PeriodoBarra[] = !media ? [] : [
    { chiave: "media", pillola: "Media", titolo: `Media di ${quando}`, sotto: `${num(media.consegnati)} pacchi consegnati`, buono: true, totale: pc.totale, voci: voci.map((v) => voceBarra(v, pc.voci[v]?.perRotta, dentroMedia)),
      nota: pc.totale !== null && Math.abs(sommaMedia - pc.totale) >= 0.01 ? `${parziali.map((v) => ETICHETTA_ROTTA[v]).join(" e ")}: ${parziali.length === 1 ? "c'è" : "ci sono"} solo in alcuni mesi (quelli con la contabilità di GLS), e ${parziali.length === 1 ? "è divisa" : "sono divise"} per i pacchi di quei mesi. Per questo le voci sommate non danno esattamente il totale.` : undefined },
    ...righe.map(({ m, p, c }): PeriodoBarra => {
      const mc = perCons.find((x) => x.mese === m.mese)!, x = perRotta(mc);
      return { chiave: m.mese, pillola: meseCorto(m.mese).slice(0, 3), titolo: etichettaMese(m.mese), sotto: p ? `${num(p.consegnati)} pacchi consegnati` : "pacchi: il mandato manca", buono: !!c, perche: c ? undefined : `Motivo: ${perche(m, !!p)}.`,
        totale: c ? x.totale : null, voci: c ? voci.filter((v) => v in m.costi).map((v) => voceBarra(v, x.voci[v], dentroMese(m.mese, p?.consegnati ?? 0))) : [] };
    }),
  ];

  // tabella mese per mese e totale dei mesi buoni
  const tot = media ? { affidati: media.affidati, consegnati: media.consegnati, ritiri: d.pacchi.filter((p) => media.mesi.includes(p.mese)).reduce((s, p) => s + p.ritiri, 0), costi: pc.totaleCosti } : null;
  const ricaviTot = media && media.mesiRicavo.length ? r2(d.mesi.filter((m) => media.mesiRicavo.includes(m.mese)).reduce((s, m) => s + (m.ricavi ?? 0), 0)) : null;
  const colonne = ["Mese", "Pacchi affidati", "Pacchi consegnati", "Consegnato %", "Ritiri fatti", "Costi €", "Costo per pacco affidato", "Costo per pacco consegnato", "Ricavi €", "Ricavo per pacco affidato", "Ricavo per pacco consegnato", "Resta per pacco consegnato", "Margine %"];
  const formati = [null, "numero", "numero", "pct", "numero", "euro", "euro2", "euro2", "euro", "euro2", "euro2", "euro2", "pct"] as const;
  const rigaExcel = righe.map(({ m, p, c }) => [nomeMese(m, !!c), p?.affidati ?? null, p?.consegnati ?? null, c?.consegnatoPct ?? null, p?.ritiri ?? null, c ? totaleCosti(m) : null, c?.costoAffidato ?? null, c?.costoConsegnato ?? null, c ? m.ricavi : null, c?.ricavoAffidato ?? null, c?.ricavoConsegnato ?? null, c?.margine ?? null, c?.marginePct ?? null]);
  const totaleExcel = media && tot ? [`Totale dei mesi buoni (${media.mesi.length})`, tot.affidati, tot.consegnati, media.consegnatoPct, tot.ritiri, tot.costi, media.costoAffidato, media.costoConsegnato, ricaviTot, media.ricavoAffidato, media.ricavoConsegnato, media.margine, media.marginePct] : undefined;
  const titoloVista = scelto ? etichettaMese(scelto) : `Media di ${quando}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader pagina="/gls/pacco" title="Costo di un pacco GLS"
        subtitle="Quanto ci costa un pacco che GLS ci affida e un pacco che consegniamo, quanto ci rende e quanto resta. Gli stessi cinque numeri del costo per pacco di Amazon." />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={`/gls/pacco?anno=${Number(anno) - 1}`} className="btn-secondary">← {Number(anno) - 1}</Link>
        {anno < oggi && <Link href={`/gls/pacco?anno=${Number(anno) + 1}`} className="btn-secondary">{Number(anno) + 1} →</Link>}
        <span className="ml-auto flex flex-wrap gap-2">
          {pulsantiGls(user, [{ href: ROTTA_GLS, nome: "Quanto costa una rotta" }]).map((p) => <Link key={p.href} href={p.href} className="btn-secondary">{p.nome}</Link>)}
          <Link href="/costo-pacco" className="btn-secondary">Costo di un pacco Amazon</Link>
        </span>
      </div>

      <AnnoPrima vuoto={vuoto} anno={anno} href={`/gls/pacco?anno=${vuoto}`} />

      {!media ? (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Per GLS nel {anno} non c&apos;è ancora un mese con il mandato di tutto il mese e tutti i costi: il costo per pacco non si può dire. I pacchi vengono dai mandati, che trovi in <Link className="underline" href="/costi/gls/mandati">Penali e mandati GLS</Link>.</p>
      ) : (
        <>
          <nav aria-label="Media dell'anno o un mese" className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <Link href={qs({})} className={pill(!scelto)} aria-current={!scelto ? "page" : undefined}>Media {anno}</Link>
            {righe.map(({ m, c }) => <Link key={m.mese} href={qs({ mese: m.mese })} className={pill(scelto === m.mese, !c)} aria-current={scelto === m.mese ? "page" : undefined} title={c ? undefined : "fuori dalla media: manca qualcosa"}>{meseCorto(m.mese).slice(0, 3)}</Link>)}
          </nav>

          <section id="sintesi" className="scroll-mt-28 space-y-3">
            {vista ? (
              <p className="text-[17px] leading-snug">
                {scelto ? `A ${meseCorto(scelto)} un` : "Un"} pacco consegnato di <b>GLS</b> {scelto ? "è costato" : "costa in media"} <b>{eur2(vista.costoConsegnato)} €</b>{vista.ricavoConsegnato !== null && vista.margine !== null && <> e {scelto ? "ha reso" : "rende"} <b>{eur2(vista.ricavoConsegnato)} €</b>: {vista.margine < 0 ? "mancano" : "restano"} <b className={vista.margine < 0 ? "text-danger" : ""}>{eur2(Math.abs(vista.margine))} €</b> a pacco</>}.
                <span className="text-sm text-ink-muted"> {titoloVista}: {num(vista.affidati)} pacchi affidati, {num(vista.consegnati)} consegnati ({pct1(vista.consegnatoPct)}).{!scelto && fuori.length ? ` ${fuori.length === 1 ? "Un mese resta fuori" : `${fuori.length} mesi restano fuori`} perché manca qualcosa (li vedi nella tabella).` : ""}</span>
              </p>
            ) : (
              <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Di {etichettaMese(scelto).toLowerCase()} il costo per pacco non si può dire: {rigaScelta ? perche(rigaScelta.m, !!rigaScelta.p) : "manca qualcosa"}. Il dato manca: non è zero.</p>
            )}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Numero titolo="Costo per pacco affidato" valore={vista?.costoAffidato} base={vista?.ricavoAffidato} su="del ricavo per pacco affidato" sotto={vista ? `tutti i costi ÷ ${num(vista.affidati)} pacchi affidati` : "il dato manca"} />
              <Numero titolo="Costo per pacco consegnato" valore={vista?.costoConsegnato} base={vista?.ricavoConsegnato} su="del ricavo per pacco consegnato" sotto={vista ? `tutti i costi ÷ ${num(vista.consegnati)} pacchi consegnati` : "il dato manca"} />
              <Numero titolo="Ricavo per pacco affidato" valore={vista?.ricavoAffidato} sotto={!vista ? "il dato manca" : vista.ricavoAffidato === null ? "il ricavo di GLS manca" : "ricavi di GLS ÷ pacchi affidati"} />
              <Numero titolo="Ricavo per pacco consegnato" valore={vista?.ricavoConsegnato} sotto={!vista ? "il dato manca" : vista.ricavoConsegnato === null ? "il ricavo di GLS manca" : "ricavi di GLS ÷ pacchi consegnati"} />
              <Numero titolo="Resta per pacco consegnato" valore={vista?.margine} rosso={!!vista && vista.margine !== null && vista.margine < 0} sotto={vista?.marginePct === null || vista?.marginePct === undefined ? "senza il ricavo non si può dire" : `margine ${pct1(vista.marginePct)} dei ricavi`} />
            </div>
            {!scelto && notaRicavo && <p className="text-xs text-ink-muted">{notaRicavo}</p>}
            <p className="flex items-center text-xs text-ink-muted">I ritiri non sono pacchi consegnati: non entrano nel conto{vista && tot && !scelto ? ` (nel periodo ${num(tot.ritiri)} ritiri fatti)` : rigaScelta?.p ? ` (nel mese ${num(rigaScelta.p.ritiri)} ritiri fatti)` : ""}.
              <Guida cosa="I cinque numeri del costo per pacco di GLS: costo per pacco affidato e consegnato, ricavo per pacco affidato e consegnato, e quanto resta." da="Costi e ricavi: il conto economico di GLS (contabilità, e dove manca le stime di Costo del personale GLS), gli stessi di «Quanto costa una rotta». Pacchi: i mandati GLS, gli stessi totali di «Com'è andata GLS»." come="Costi del mese ÷ pacchi affidati e ÷ pacchi consegnati (consegnati a mano più GLS Point). Lo stesso per i ricavi. Resta = ricavo − costo per pacco consegnato. La media è costi sommati ÷ pacchi sommati dei mesi buoni, non la media delle medie." perche="Per sapere se un pacco di GLS si paga da solo, e per confrontarlo con un pacco di Amazon con gli stessi cinque numeri." />
            </p>
          </section>

          <section id="andamento" className="card scroll-mt-28 p-4 md:p-5">
            <h2 className="mb-2 flex items-center text-[17px] font-semibold">Quanto rende e quanto costa un pacco consegnato, mese per mese<Guida cosa="Due linee: il ricavo e il costo di un pacco consegnato, mese per mese. Lo spazio tra le due è quello che resta." da="Gli stessi numeri della tabella qui sotto." come="Ricavi del mese ÷ pacchi consegnati e costi del mese ÷ pacchi consegnati. Un mese fuori dalla media non si disegna: manca, non è zero. Toccando un mese si aprono i suoi cinque numeri." perche="Il costo per pacco sale quando i pacchi scendono (agosto) anche se i costi restano gli stessi: qui si vede subito." /></h2>
            <LineeMese mesi={punti} formato="euro2" altezza={230} daZero={false} vaiA="/gls/pacco?mese={mese}#sintesi" scelto={scelto || null} descrizione="Ricavo e costo di un pacco consegnato di GLS, mese per mese"
              serie={[{ nome: "Ricavo per pacco consegnato", colore: COLORI.blu, valori: righe.map(({ c }) => c?.ricavoConsegnato ?? null) }, { nome: "Costo per pacco consegnato", colore: COLORI.arancio, valori: righe.map(({ c }) => c?.costoConsegnato ?? null) }]}
              extra={[{ nome: "Resta", valori: righe.map(({ c }) => (c && c.margine !== null ? `${eur2(c.margine)} €` : null)) }, { nome: "Pacchi consegnati", valori: righe.map(({ p }) => (p ? num(p.consegnati) : null)) }]} />
            <VediNumeri file={`Costo per pacco GLS ${anno}`} colonne={["Mese", "Pacchi consegnati", "Ricavo per pacco consegnato", "Costo per pacco consegnato", "Resta per pacco consegnato"]} formati={[null, "numero", "euro2", "euro2", "euro2"]}
              righe={righe.map(({ m, p, c }) => [nomeMese(m, !!c), p?.consegnati ?? null, c?.ricavoConsegnato ?? null, c?.costoConsegnato ?? null, c?.margine ?? null])}
              totale={[`Totale dei mesi buoni (${media.mesi.length})`, media.consegnati, media.ricavoConsegnato, media.costoConsegnato, media.margine]} nota={[notaFuori, notaRicavo].filter(Boolean).join(" ") || undefined} />
          </section>

          <section id="voci" className="card scroll-mt-28 p-4 md:p-5">
            <h2 className="mb-2 flex items-center text-[17px] font-semibold">Di cosa è fatto il costo di un pacco consegnato<Guida cosa="Il costo di un pacco consegnato di GLS diviso nelle sue voci: la media dei mesi buoni e, scegliendo in alto, ogni mese." da="Le voci del conto economico di GLS, le stesse di «Quanto costa una rotta», divise per i pacchi consegnati dello stesso mese." come="Ogni voce in euro per pacco consegnato. «Altri costi» si apre e dice di cosa è fatto, per tipologia della contabilità." perche="Per vedere quale voce pesa di più su un pacco: quasi sempre il personale, poi i furgoni." /></h2>
            <CostoPerMese periodi={periodiBarra} fornitori="/costi/consuntivo#fornitori" cosa="un pacco consegnato" per="pacco consegnato" />
          </section>
        </>
      )}

      <Esplodi id="mesi" titolo="Mese per mese, tutti i numeri" riassunto={media ? `${media.mesi.length} mesi buoni su ${d.mesi.length}: ${num(media.affidati)} pacchi affidati, ${num(media.consegnati)} consegnati, ${eur2(media.costoConsegnato)} € a pacco consegnato` : "nessun mese buono"} aperto={!!scelto}>
        <div className="space-y-3 px-4 pb-4 md:px-5 md:pb-5">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-muted"><span>Un mese entra nella media solo se ha il mandato di tutto il mese e nessuna voce di costo mancante.<Guida cosa={`Per ogni mese del ${anno}: i pacchi, i costi e i ricavi di GLS e i cinque numeri del costo per pacco.`} da="I mandati di GLS per i pacchi; il conto economico di GLS per costi e ricavi." come="Ogni numero per pacco è l'importo del mese ÷ i pacchi del mese. Nel totale: importi sommati ÷ pacchi sommati dei mesi buoni; ricavo e margine solo sui mesi che hanno il ricavo." perche="È il dettaglio da cui vengono i numeri in testa: sommando le righe si rifà il totale." /></span>
            <ScaricaExcel file={`Costo per pacco GLS ${anno} mese per mese`} colonne={colonne} formati={[...formati]} righe={rigaExcel} totale={totaleExcel} nota={[notaFuori, notaRicavo].filter(Boolean).join(" ") || undefined} /></p>
          <div className="relative overflow-x-auto">
            <table className="table-base text-sm" data-tabella="larga" data-tabella-intera>
              <thead><tr>
                <th>Mese</th>
                <ThSpiegato className="text-right" cosa="Pacchi che GLS ci ha dato da consegnare nel mese." da="I mandati di GLS (colonna delle consegne affidate), gli stessi di «Com'è andata GLS».">Affidati</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Pacchi consegnati: a mano più quelli lasciati al GLS Point." da="I mandati di GLS.">Consegnati</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Quanti pacchi affidati sono stati consegnati." come="Consegnati ÷ affidati.">Cons. %</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ritiri fatti nel mese. Non entrano nel costo per pacco." da="I mandati di GLS.">Ritiri</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Tutti i costi di GLS nel mese, senza IVA." da="Il conto economico di GLS.">Costi €</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Costo di un pacco affidato." come="Costi ÷ pacchi affidati.">€ / affidato</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Costo di un pacco consegnato." come="Costi ÷ pacchi consegnati.">€ / consegnato</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ricavi di GLS nel mese." da="Il conto economico di GLS: contabilità, e dove manca la fattura open book stimata.">Ricavi €</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Ricavo di un pacco consegnato." come="Ricavi ÷ pacchi consegnati.">Ricavo / cons.</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Quanto resta su un pacco consegnato." come="Ricavo − costo per pacco consegnato.">Resta</ThSpiegato>
                <ThSpiegato className="text-right" cosa="Margine sui ricavi." come="(Ricavi − costi) ÷ ricavi.">Margine</ThSpiegato>
              </tr></thead>
              <tbody>
                {righe.map(({ m, p, c }) => (
                  <tr key={m.mese} className={c ? "" : "text-ink-muted"}>
                    <td className="whitespace-nowrap"><Link className="font-semibold hover:underline" href={`${qs({ mese: m.mese })}#sintesi`}>{soloMese(m.mese)}</Link>{c ? "" : " *"}{c && m.stime.length ? <span className="ml-1 text-xs text-ink-muted" title={`Stimati: ${m.stime.join(", ")}`}>stima</span> : null}</td>
                    <td className="text-right font-mono">{num(p?.affidati)}</td>
                    <td className="text-right font-mono">{num(p?.consegnati)}</td>
                    <td className="text-right font-mono">{p && p.affidati ? pct1(Math.round((p.consegnati / p.affidati) * 1000) / 10) : "—"}</td>
                    <td className="text-right font-mono">{num(p?.ritiri)}</td>
                    <td className="text-right font-mono">{c ? eur0(totaleCosti(m)) : "—"}</td>
                    <td className="text-right font-mono">{eur2(c?.costoAffidato)}</td>
                    <td className="text-right font-mono font-semibold">{eur2(c?.costoConsegnato)}</td>
                    <td className="text-right font-mono">{c ? eur0(m.ricavi) : "—"}</td>
                    <td className="text-right font-mono">{eur2(c?.ricavoConsegnato)}</td>
                    <td className={`text-right font-mono ${c && c.margine !== null && c.margine < 0 ? "text-danger" : ""}`}>{eur2(c?.margine)}</td>
                    <td className="text-right font-mono">{pct1(c?.marginePct)}</td>
                  </tr>
                ))}
              </tbody>
              {media && tot && (
                <tfoot><tr className="font-semibold">
                  <td>Totale dei mesi buoni ({media.mesi.length})</td>
                  <td className="text-right font-mono">{num(tot.affidati)}</td><td className="text-right font-mono">{num(tot.consegnati)}</td><td className="text-right font-mono">{pct1(media.consegnatoPct)}</td><td className="text-right font-mono">{num(tot.ritiri)}</td>
                  <td className="text-right font-mono">{eur0(tot.costi)}</td><td className="text-right font-mono">{eur2(media.costoAffidato)}</td><td className="text-right font-mono">{eur2(media.costoConsegnato)}</td>
                  <td className="text-right font-mono">{eur0(ricaviTot)}</td><td className="text-right font-mono">{eur2(media.ricavoConsegnato)}</td><td className="text-right font-mono">{eur2(media.margine)}</td><td className="text-right font-mono">{pct1(media.marginePct)}</td>
                </tr></tfoot>
              )}
            </table>
          </div>
          {notaFuori && <p className="text-xs text-ink-muted">{notaFuori}</p>}
          {notaRicavo && <p className="text-xs text-ink-muted">{notaRicavo} Nel totale i ricavi sono la somma di quei mesi.</p>}
        </div>
      </Esplodi>
    </div>
  );
}
