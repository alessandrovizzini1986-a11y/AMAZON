import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { BadgeDato } from "@/components/BadgeDato";
import { BarraParti, ColonnePezzi, LineeMese, ScaricaExcel, VediNumeri, type PuntoMese } from "@/components/panoramica/Grafici";
import { COLORI } from "@/components/panoramica/colori";
import type { Formato } from "@/components/panoramica/formati";
import { Quota } from "@/components/Quota";
import { FiltroDs, dsScelta } from "@/components/FiltroDs";
import { etichettaMese } from "@/lib/mesi";
import { costiPerRotta, type Cliente } from "@/lib/conto/perRotta";
import { ETICHETTA_ROTTA, VOCI_ROTTA, meseBuono, perRotta, periodo, totaleCosti, type MeseCosti, type VoceRotta } from "@/domain/conto/perRotta";
import type { InfoDato } from "@/domain/statoDato";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Quanto costa una rotta? — FleetDSP" };

/** le tre voci grandi del costo di una rotta: le altre nei grafici stanno in «tutto il resto» */
const GRANDI = ["personale", "furgoni", "carburante"] as const;
const eur2 = (x: number | null | undefined) => (x === null || x === undefined ? "—" : x.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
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
  if (m.rotte === null) return { stato: "mancante", nota: `Mancano: ${m.mancanti.join(", ") || "le rotte"}.` };
  if (m.mancanti.length || totaleCosti(m) === null) return { stato: "mancante", nota: `Mancano: ${m.mancanti.join(", ")}.` };
  if (!m.intero) return { stato: "parziale", nota: "Le rotte non coprono ancora tutto il mese: non entra nella media." };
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
  if (!can(user, "costi.view")) redirect("/");
  const sp = await searchParams;
  const cliente: Cliente = sp.cliente === "gls" ? "gls" : "amazon";
  const ds = cliente === "amazon" ? dsScelta(sp.ds) : "";
  const oggi = new Date().toISOString().slice(0, 4);
  const anno = /^\d{4}$/.test(sp.anno ?? "") ? sp.anno! : oggi;
  const d = await costiPerRotta(cliente, anno, ds || null);
  const p = periodo(d.mesi);
  const voci = VOCI_ROTTA.filter((v) => d.mesi.some((m) => v in m.costi));
  const nome = cliente === "gls" ? "GLS" : ds || "Amazon";
  const qs = (x: Record<string, string | undefined>) => { const q = new URLSearchParams(Object.entries({ cliente, ds: ds || undefined, anno: anno === oggi ? undefined : anno, ...x }).filter(([, v]) => !!v) as [string, string][]).toString(); return `/conto-economico/rotta${q ? `?${q}` : ""}`; };
  const pill = (on: boolean) => `inline-flex h-10 items-center rounded-full border px-5 text-[15px] font-semibold ${on ? "border-brand bg-brand text-white" : "border-[#d5dbe3] bg-surface-raised text-ink hover:border-brand hover:text-brand"}`;
  const fuori = d.mesi.filter((m) => !meseBuono(m));
  const parziali = voci.filter((v) => p.voci[v] && p.voci[v]!.mesi < p.mesi.length);
  const quando = p.mesi.length ? `${tratti(p.mesi)} ${anno}` : "";
  const fonteRotte = cliente === "gls" ? "i mandati GLS caricati in Costi → Mandati GLS" : "le rotte fatturate da Amazon (regola di Fatturato)";

  // I grafici mese per mese: gli stessi numeri delle tabelle. Un mese fuori dalla media non si disegna (manca, non è zero).
  const righe = d.mesi.map((m) => ({ m, x: perRotta(m), ok: meseBuono(m) }));
  const punti: PuntoMese[] = righe.map(({ m, ok }) => ({ chiave: m.mese, etichetta: meseCorto(m.mese).slice(0, 3), nome: etichettaMese(m.mese), pieno: ok, nota: ok ? undefined : `Fuori dalla media. ${infoMese(m).nota ?? ""}` }));
  const nomeMese = (m: MeseCosti, ok: boolean) => `${soloMese(m.mese)}${ok ? "" : " *"}`;
  const notaFuori = fuori.length ? `* Fuori dalla media: ${fuori.map((m) => `${meseCorto(m.mese)} (${(infoMese(m).nota ?? "manca qualcosa").replace(/\.$/, "").replace(/^M/, "m").replace(/^L/, "l")})`).join("; ")}. Dove il dato manca c'è «—» (in Excel la cella è vuota): non è zero.` : undefined;
  const se = (ok: boolean, v: number | null | undefined) => (ok ? v ?? null : null);
  const restoDi = (x: { totale: number | null; voci: Partial<Record<VoceRotta, number | null>> }) => (x.totale === null ? null : Math.max(0, Math.round((x.totale - GRANDI.reduce((a, v) => a + (x.voci[v] ?? 0), 0)) * 100) / 100));
  const file = (cosa: string) => `${cosa} ${nome} ${anno}`;
  // le rotte di Amazon possono avere il mezzo (cargo bike: due blocchi = una rotta): allora si scrivono con un decimale
  const fRotte: Formato = d.mesi.some((m) => m.rotte !== null && m.rotte % 1 !== 0) ? "numero1" : "numero";
  const tuttoColonne = ["Mese", "Rotte", "Ricavo per rotta", ...voci.map((v) => `${ETICHETTA_ROTTA[v]} per rotta`), "Costo per rotta", "Resta per rotta"];
  const tuttoFormati: (Formato | null)[] = [null, fRotte, "euro2", ...voci.map(() => "euro2" as const), "euro2", "euro2"];

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="Soldi · Conto economico" title="Quanto costa una rotta?"
        subtitle="I costi del Conto economico divisi per le rotte dello stesso mese, voce per voce. Scegli Amazon o GLS: le voci sono le stesse, così si confrontano." />
      <div className="flex flex-wrap items-center gap-2">
        <Link href={qs({ cliente: "amazon" })} className={pill(cliente === "amazon")} aria-current={cliente === "amazon" ? "page" : undefined}>Amazon</Link>
        <Link href={qs({ cliente: "gls", ds: undefined })} className={pill(cliente === "gls")} aria-current={cliente === "gls" ? "page" : undefined}>GLS</Link>
        <span className="ml-auto flex flex-wrap gap-2 text-sm">
          <Link href={qs({ anno: String(Number(anno) - 1) })} className="btn-secondary">← {Number(anno) - 1}</Link>
          {anno < oggi && <Link href={qs({ anno: String(Number(anno) + 1) })} className="btn-secondary">{Number(anno) + 1} →</Link>}
          <Link href="/conto-economico" className="btn-secondary">Conto economico</Link>
          {cliente === "gls" && <Link href="/costi/gls/mandati" className="btn-secondary">Mandati GLS</Link>}
        </span>
      </div>
      {cliente === "amazon" && <FiltroDs base="/conto-economico/rotta" parametri={{ cliente: "amazon", anno: anno === oggi ? undefined : anno }} attiva={ds} />}

      {p.mesi.length === 0 ? (
        <p className="rounded-control bg-warn-soft px-4 py-3 text-sm text-warn">Per {nome} nel {anno} non c&apos;è ancora un mese con le rotte di tutto il mese e tutti i costi: il costo per rotta non si può dire.{cliente === "gls" && <> Le rotte di GLS vengono dai mandati: <Link className="underline" href="/costi/gls/mandati">caricali qui</Link>.</>}</p>
      ) : (
        <>
          <p className="text-[17px] leading-snug">
            Una rotta di <b>{nome}</b> costa in media <b>{eur2(p.totale)} €</b>{p.ricavo !== null && <> e ne rende <b>{eur2(p.ricavo)} €</b>: restano <b className={p.margine !== null && p.margine < 0 ? "text-danger" : ""}>{eur2(p.margine)} €</b> a rotta</>}.
            <span className="text-sm text-ink-muted"> Media di {quando}: {num(p.rotte)} rotte{fuori.length ? `; ${fuori.length === 1 ? "un mese resta fuori" : `${fuori.length} mesi restano fuori`} perché manca qualcosa (li vedi nella tabella)` : ""}.</span>
          </p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Numero titolo="Costo di una rotta" valore={p.totale} base={p.ricavo} sotto={`tutte le voci, ${num(p.rotte)} rotte`} href="#mesi" />
            {voci.filter((v) => v !== "parcheggi" && v !== "altri").map((v) => (
              <Numero key={v} titolo={`${ETICHETTA_ROTTA[v]} per rotta`} valore={p.voci[v]?.perRotta} base={p.voci[v] && p.voci[v]!.mesi === p.mesi.length ? p.ricavo : undefined}
                sotto={p.voci[v] ? `${eur0(p.voci[v]!.euro)} € su ${num(p.voci[v]!.rotte)} rotte${p.voci[v]!.mesi < p.mesi.length ? ` (${p.voci[v]!.mesi} mesi su ${p.mesi.length})` : ""}` : "il dato non c'è"} href="#mesi" />
            ))}
          </div>
          <div className="card p-4 md:p-5">
            <h2 className="mb-2 flex items-center text-[17px] font-semibold">Di cosa è fatto il costo di una rotta<Guida cosa={`Il costo medio di una rotta di ${nome} diviso nelle sue voci.`} da="Gli stessi numeri delle tessere qui sopra." come="Ogni voce in euro per rotta; «tutto il resto» sono le voci piccole sommate (elettricità, pedaggi, parcheggi, altri costi)." perche="Per vedere a colpo d'occhio dove vanno i soldi di una rotta." /></h2>
            <BarraParti formato="euro2" descrizione={`Costo di una rotta di ${nome} diviso per voce`} parti={[
              ...(["personale", "furgoni", "carburante"] as const).map((v) => ({ nome: ETICHETTA_ROTTA[v], valore: p.voci[v]?.perRotta ?? 0 })),
              { nome: "Tutto il resto", valore: Math.max(0, Math.round(((p.totale ?? 0) - (["personale", "furgoni", "carburante"] as const).reduce((x, v) => x + (p.voci[v]?.perRotta ?? 0), 0)) * 100) / 100) },
            ].filter((x) => x.valore > 0)} />
          </div>
        </>
      )}

      {cliente === "gls" && (
        <section id="energia" className="card scroll-mt-28 overflow-x-auto p-4 md:p-5">
          <h2 className="mb-1 text-[19px] font-semibold">Gasolio, elettricità e pedaggi: ognuno sulle sue rotte<Guida cosa="Quanto costa di carburante una rotta fatta con un furgone normale, quanto costa di elettricità una rotta fatta con un furgone elettrico, e i pedaggi per rotta." da="Carburante, energia (Gewiss, JoinOn) e pedaggi dal Conto economico di GLS; le rotte dai mandati; quale furgone ha fatto la rotta dal «GLS Log Giornaliero» e dalla scheda del mezzo (alimentazione)." come="Carburante del mese ÷ rotte normali; elettricità del mese ÷ rotte elettriche; pedaggi ÷ tutte le rotte. Una rotta è elettrica se quel giorno il palmare è uscito con un furgone elettrico; tutte le altre sono normali, comprese le poche di cui manca la targa. Il mese entra solo se del 90% delle rotte si sa il furgone." perche="Il gasolio non si divide sulle rotte elettriche e l'elettricità non si divide su quelle a gasolio: regola data dal titolare il 21/12/2026." /></h2>
          <div className="mb-3 grid gap-3 md:grid-cols-3">
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Carburante, per rotta normale</div><div className="text-[24px] font-bold">{p.carburante.perRotta === null ? "—" : `${eur2(p.carburante.perRotta)} €`}</div><div className="text-xs text-ink-muted">{p.carburante.mesi.length ? `${eur0(p.carburante.euro)} € su ${num(p.carburante.rotte)} rotte normali · ${tratti(p.carburante.mesi)}` : "non c'è un mese in cui si sa quali rotte sono elettriche"}</div>{p.carburante.tutte.perRotta !== null && <div className="mt-1 text-sm">Diviso per tutte le rotte degli stessi mesi: <b>{eur2(p.carburante.tutte.perRotta)} €</b> <span className="text-xs text-ink-muted">({num(p.carburante.tutte.rotte)} rotte)</span></div>}</div>
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Elettricità, per rotta elettrica</div><div className="text-[24px] font-bold">{p.elettricita.perRotta === null ? "—" : `${eur2(p.elettricita.perRotta)} €`}</div><div className="text-xs text-ink-muted">{p.elettricita.mesi.length ? `${eur0(p.elettricita.euro)} € su ${num(p.elettricita.rotte)} rotte elettriche · ${tratti(p.elettricita.mesi)}` : "non c'è un mese con la contabilità e con le rotte elettriche"}</div>{p.elettricita.tutte.perRotta !== null && <div className="mt-1 text-sm">Diviso per tutte le rotte degli stessi mesi: <b>{eur2(p.elettricita.tutte.perRotta)} €</b> <span className="text-xs text-ink-muted">({num(p.elettricita.tutte.rotte)} rotte)</span></div>}</div>
            <div className="rounded-control border border-line p-3"><div className="text-sm font-semibold text-ink-muted">Pedaggi, per rotta</div><div className="text-[24px] font-bold">{p.voci.pedaggi ? `${eur2(p.voci.pedaggi.perRotta)} €` : "—"}</div><div className="text-xs text-ink-muted">{p.voci.pedaggi ? `${eur0(p.voci.pedaggi.euro)} € su ${num(p.voci.pedaggi.rotte)} rotte · ${tratti(p.mesi)}` : ""}</div><div className="mt-1 text-sm text-ink-muted">Uguale per tutte le rotte, elettriche o no.</div></div>
          </div>
          <p className="mb-2 text-xs text-ink-muted">Carburante, elettricità e pedaggi insieme, su tutte le rotte: <b>{p.energiaPedaggi.perRotta === null ? "—" : `${eur2(p.energiaPedaggi.perRotta)} € a rotta`}</b>{p.energiaPedaggi.mesi.length ? ` (${tratti(p.energiaPedaggi.mesi)}: i mesi che hanno tutti e tre)` : ""}. L&apos;elettricità si vede solo nei mesi con la contabilità GLS, e la contabilità la registra a salti: guardala sul periodo, non sul mese.</p>
          <div id="energia-mesi" className="mb-3 scroll-mt-28">
            <h3 className="mb-2 flex items-center text-[15px] font-semibold">Mese per mese<Guida cosa="Per ogni mese: il carburante di una rotta normale, l'elettricità di una rotta elettrica e i pedaggi di una rotta." da="Gli stessi numeri della tabella completa qui sotto." come="Carburante ÷ rotte normali, elettricità ÷ rotte elettriche, pedaggi ÷ tutte le rotte del mese. Dove la linea si interrompe il dato manca: non è zero." perche="Per vedere se una delle tre voci sale o scende nel tempo. L'elettricità va letta sul periodo: la contabilità la registra a salti." /></h3>
            <LineeMese mesi={punti} formato="euro2" altezza={220} descrizione="Carburante per rotta normale, elettricità per rotta elettrica e pedaggi per rotta di GLS, mese per mese"
              serie={[
                { nome: "Carburante, per rotta normale", colore: COLORI.blu, valori: righe.map(({ x, ok }) => se(ok, x.carburanteNormale)) },
                { nome: "Elettricità, per rotta elettrica", colore: COLORI.arancio, valori: righe.map(({ x, ok }) => se(ok, x.elettricitaElettrica)) },
                { nome: "Pedaggi, per rotta", colore: COLORI.acqua, valori: righe.map(({ x, ok }) => se(ok, x.voci.pedaggi)) },
              ]}
              extra={[{ nome: "Rotte normali", valori: righe.map(({ m }) => (m.normali === null ? null : num(m.normali))) }, { nome: "Rotte elettriche", valori: righe.map(({ m }) => (m.elettriche === null ? null : num(m.elettriche))) }]} />
            <VediNumeri file={file("Carburante elettricità pedaggi per rotta")} colonne={["Mese", "Carburante, per rotta normale", "Elettricità, per rotta elettrica", "Pedaggi, per rotta"]} formati={[null, "euro2", "euro2", "euro2"]}
              righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), se(ok, x.carburanteNormale), se(ok, x.elettricitaElettrica), se(ok, x.voci.pedaggi)])}
              totale={["Totale dei mesi buoni", p.carburante.perRotta, p.elettricita.perRotta, p.voci.pedaggi?.perRotta ?? null]} nota={notaFuori} />
          </div>
          <Esplodi dentro titolo="Tabella completa" riassunto={`${num(p.carburante.rotte)} rotte normali e ${num(p.elettricita.rotte)} elettriche nei mesi che si possono contare; con gli euro e le rotte di ogni mese`}>
          <p className="px-3 pb-2"><ScaricaExcel file={file("Carburante elettricità pedaggi mese per mese")} colonne={["Mese", "Rotte normali", "Carburante €", "Carburante per rotta normale", "Rotte elettriche", "Elettricità €", "Elettricità per rotta elettrica", "Pedaggi €", "Pedaggi per rotta"]} formati={[null, fRotte, "euro", "euro2", "numero", "euro", "euro2", "euro", "euro2"]}
            righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.normali, m.costi.carburante ?? null, se(ok, x.carburanteNormale), m.elettriche, "elettricita" in m.costi ? m.costi.elettricita ?? null : null, se(ok, x.elettricitaElettrica), m.costi.pedaggi ?? null, se(ok, x.voci.pedaggi)])}
            totale={["Totale dei mesi buoni", p.carburante.rotte, p.carburante.euro, p.carburante.perRotta, p.elettricita.rotte, p.elettricita.euro, p.elettricita.perRotta, p.voci.pedaggi?.euro ?? null, p.voci.pedaggi?.perRotta ?? null]} nota={notaFuori} /></p>
          <div className="overflow-x-auto px-3 pb-3">
          <table className="table-base text-sm" data-tabella-intera>
            <thead><tr>
              <th>Mese</th>
              <ThSpiegato className="text-right" cosa="Rotte fatte con un furgone che non è elettrico." come="Tutte le rotte meno quelle elettriche: dentro ci sono anche le poche di cui nel log manca la targa." da="Mandati GLS e log dei furgoni.">Rotte normali</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Il carburante del mese, in euro senza IVA." da="Conto economico di GLS: contabilità, e dove manca il file Q8 del mese.">Carburante €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Carburante di una rotta normale." come="Carburante ÷ rotte normali.">€ a rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Rotte in cui il palmare è uscito con un furgone elettrico." da="Log dei furgoni e alimentazione nella scheda del mezzo.">Rotte elettriche</ThSpiegato>
              <ThSpiegato className="text-right" cosa="L'energia per i furgoni elettrici nel mese (Gewiss, JoinOn)." da="Contabilità GLS. Senza la contabilità del mese il dato manca.">Elettricità €</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Elettricità di una rotta elettrica." come="Elettricità ÷ rotte elettriche.">€ a rotta</ThSpiegato>
              <ThSpiegato className="text-right" cosa="Pedaggi e ZTL del mese." da="Conto economico di GLS.">Pedaggi €</ThSpiegato>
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
              <td>Totale dei mesi buoni</td>
              <td className="text-right font-mono">{num(p.carburante.rotte)}</td><td className="text-right font-mono">{eur0(p.carburante.euro)}</td><td className="text-right font-mono">{eur2(p.carburante.perRotta)}</td>
              <td className="text-right font-mono">{num(p.elettricita.rotte)}</td><td className="text-right font-mono">{eur0(p.elettricita.euro)}</td><td className="text-right font-mono">{eur2(p.elettricita.perRotta)}</td>
              <td className="text-right font-mono">{eur0(p.voci.pedaggi?.euro)}</td><td className="text-right font-mono">{eur2(p.voci.pedaggi?.perRotta)}</td>
            </tr></tfoot>
          </table>
          <p className="mt-2 text-xs text-ink-muted">Nel totale ogni colonna somma i suoi mesi: il carburante i mesi in cui si sa quali rotte sono elettriche, l&apos;elettricità quelli che hanno anche la contabilità, i pedaggi tutti i mesi buoni. Un mese senza le rotte divise ha «—»: non è zero.</p>
          </div>
          </Esplodi>
        </section>
      )}

      <section id="mesi" className="card scroll-mt-28 p-4 md:p-5">
        <h2 className="mb-1 flex items-center text-[19px] font-semibold">{nome}, mese per mese: euro per rotta<Guida cosa={`Per ogni mese del ${anno} quanto rende una rotta, quanto costa voce per voce e quanto resta.`} da={`Ricavi e costi: il Conto economico (stessi numeri, stesse fonti). Rotte: ${fonteRotte}.`} come="Ogni voce del mese ÷ le rotte del mese. Le voci sommate danno il costo di una rotta; ricavo − costo = quello che resta. Il totale somma i mesi buoni: costi sommati ÷ rotte sommate, non la media delle medie." perche="Per confrontare Amazon e GLS, e i mesi tra loro, sulla stessa misura: la rotta." /></h2>
        <p className="mb-3 text-sm text-ink-muted">{p.mesi.length ? `${p.mesi.length} mesi buoni su ${d.mesi.length}${fuori.length ? `; fuori ${fuori.map((m) => soloMese(m.mese).toLowerCase()).join(", ")}` : ""}.` : "Nessun mese buono."} Un mese entra solo se ha le rotte di tutto il mese e nessuna voce mancante: gli altri nei grafici non si disegnano.</p>
        {p.mesi.length > 0 && (
          <div className="grid gap-5 lg:grid-cols-2">
            <div className="min-w-0">
              <h3 className="mb-2 flex items-center text-[15px] font-semibold">Quanto rende e quanto costa una rotta<Guida cosa="Due linee: il ricavo di una rotta e il costo di una rotta, mese per mese. Lo spazio tra le due è quello che resta." da="Gli stessi numeri della tabella completa qui sotto." come="Ricavi del mese ÷ rotte e costi del mese ÷ rotte. Toccando un mese si leggono i valori e quello che resta." perche="Fa vedere subito un mese in cui il costo di una rotta si avvicina al ricavo, o lo supera." /></h3>
              <LineeMese mesi={punti} formato="euro2" altezza={220} daZero={false} descrizione={`Ricavo e costo di una rotta di ${nome}, mese per mese`}
                serie={[{ nome: "Ricavo di una rotta", colore: COLORI.blu, valori: righe.map(({ x, ok }) => se(ok, x.ricavo)) }, { nome: "Costo di una rotta", colore: COLORI.arancio, valori: righe.map(({ x, ok }) => se(ok, x.totale)) }]}
                extra={[{ nome: "Resta", valori: righe.map(({ x, ok }) => (ok && x.margine !== null ? `${eur2(x.margine)} €` : null)) }, { nome: "Rotte", valori: righe.map(({ m }) => (m.rotte === null ? null : num(m.rotte))) }]} />
              <VediNumeri file={file("Ricavo e costo per rotta")} colonne={["Mese", "Rotte", "Ricavo per rotta", "Costo per rotta", "Resta per rotta"]} formati={[null, fRotte, "euro2", "euro2", "euro2"]}
                righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.rotte, se(ok, x.ricavo), se(ok, x.totale), se(ok, x.margine)])}
                totale={[`Totale dei mesi buoni (${p.mesi.length})`, p.rotte, p.ricavo, p.totale, p.margine]} nota={notaFuori} />
            </div>
            <div className="min-w-0">
              <h3 className="mb-2 flex items-center text-[15px] font-semibold">Di cosa è fatto il costo, mese per mese<Guida cosa="Una colonna per mese: il costo di una rotta diviso nelle sue voci." da="Gli stessi numeri della tabella completa qui sotto." come="Ogni voce del mese ÷ le rotte del mese. «Tutto il resto» sono le voci piccole sommate (elettricità, pedaggi, parcheggi, altri costi): una per una le trovi in «Vedi i numeri»." perche="Quando il costo di una rotta sale, fa vedere quale voce lo ha fatto salire." /></h3>
              <ColonnePezzi formato="euro2" altezza={220} descrizione={`Costo di una rotta di ${nome} diviso per voce, mese per mese`}
                serie={[...GRANDI.map((v, i) => ({ nome: ETICHETTA_ROTTA[v], colore: [COLORI.blu, COLORI.arancio, COLORI.acqua][i] })), { nome: "Tutto il resto", colore: COLORI.giallo }]}
                periodi={righe.map(({ m, x, ok }, i) => ({ chiave: m.mese, etichetta: punti[i].etichetta, nome: punti[i].nome, pieno: ok, nota: punti[i].nota, parti: ok ? [...GRANDI.map((v) => x.voci[v] ?? null), restoDi(x)] : [null, null, null, null] }))} />
              <VediNumeri file={file("Costo per rotta voce per voce")} colonne={["Mese", ...voci.map((v) => ETICHETTA_ROTTA[v]), "Costo per rotta"]} formati={[null, ...voci.map(() => "euro2" as const), "euro2"]}
                righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), ...voci.map((v) => (ok && v in m.costi ? x.voci[v] ?? null : null)), se(ok, x.totale)])}
                totale={[`Totale dei mesi buoni (${p.mesi.length})`, ...voci.map((v) => p.voci[v]?.perRotta ?? null), p.totale]} nota={notaFuori} />
            </div>
          </div>
        )}
        <div className="mt-4">
        <Esplodi dentro titolo="Tabella completa" riassunto="Tutti i numeri mese per mese, con il peso di ogni costo sul ricavo e la spiegazione di ogni colonna">
        <div className="overflow-x-auto">

        <p className="mb-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted"><span>I mesi fuori dalla media sono in grigio, con il motivo passando sopra il badge. Sotto ogni costo, in piccolo, il suo peso sul ricavo della stessa rotta.{parziali.length > 0 && ` ${parziali.map((v) => ETICHETTA_ROTTA[v]).join(" e ")}: nella riga in fondo vale solo per i mesi che ce l'hanno, quindi lì le voci non sommano esattamente al totale.`}</span>
          <ScaricaExcel file={file("Costo per rotta mese per mese")} colonne={tuttoColonne} formati={tuttoFormati}
            righe={righe.map(({ m, x, ok }) => [nomeMese(m, ok), m.rotte, se(ok, x.ricavo), ...voci.map((v) => (ok && v in m.costi ? x.voci[v] ?? null : null)), se(ok, x.totale), se(ok, x.margine)])}
            totale={[`Totale dei mesi buoni (${p.mesi.length})`, p.rotte, p.ricavo, ...voci.map((v) => p.voci[v]?.perRotta ?? null), p.totale, p.margine]} nota={notaFuori} /></p>
        <table className="table-base text-sm" data-tabella-intera>
          <thead><tr>
            <th>Mese</th>
            <ThSpiegato className="text-right" cosa="Le rotte del mese." da={cliente === "gls" ? "Mandati GLS: un palmare che in un giorno ha fatto la giornata (GG maggiore di zero) è una rotta; mezza giornata vale una rotta." : "Rotte fatturate da Amazon, con la regola di Fatturato."}>Rotte</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quanto rende una rotta." come="Ricavi del mese ÷ rotte.">Ricavo</ThSpiegato>
            {voci.map((v) => <ThSpiegato key={v} className="text-right" cosa={`${ETICHETTA_ROTTA[v]} per rotta.`} come={`${ETICHETTA_ROTTA[v]} del mese ÷ tutte le rotte del mese.`} da={v === "elettricita" ? "Energia per i furgoni elettrici (Gewiss, JoinOn) dalla contabilità GLS: tolta dai furgoni e messa a parte." : v === "furgoni" ? "I «mezzi» del Conto economico: noleggi, servizi, danni e multe." : "Conto economico."}>{ETICHETTA_ROTTA[v]}</ThSpiegato>)}
            <ThSpiegato className="text-right" cosa="Il costo di una rotta." come="Tutti i costi del mese ÷ rotte.">Costo</ThSpiegato>
            <ThSpiegato className="text-right" cosa="Quello che resta di una rotta." come="Ricavo per rotta − costo per rotta.">Resta</ThSpiegato>
          </tr></thead>
          <tbody>
            {d.mesi.map((m) => { const x = perRotta(m), ok = meseBuono(m), info = infoMese(m); return (
              <tr key={m.mese} className={ok ? "" : "text-ink-muted"}>
                <td className="whitespace-nowrap"><Link className="underline decoration-dotted" href={`/conto-economico?mese=${m.mese}${ds ? `&ds=${ds}` : ""}#per-ds`}>{soloMese(m.mese)}</Link>{info.stato !== "definitivo" && <BadgeDato info={info} className="ml-1" />}</td>
                <td className="text-right font-mono">{num(m.rotte)}{m.rotte !== null && !m.intero && <span className="block text-[11px]">non tutto il mese</span>}</td>
                <td className="text-right font-mono">{ok ? eur2(x.ricavo) : "—"}</td>
                {voci.map((v) => <td key={v} className="text-right font-mono">{ok && v in m.costi ? eur2(x.voci[v]) : "—"}{ok && <Quota valore={x.voci[v]} base={x.ricavo} su="" className="block" />}</td>)}
                <td className="text-right font-mono font-semibold">{ok ? eur2(x.totale) : "—"}{ok && <Quota valore={x.totale} base={x.ricavo} su="" className="block" />}</td>
                <td className={`text-right font-mono font-semibold ${ok && x.margine !== null && x.margine < 0 ? "text-danger" : ""}`}>{ok ? eur2(x.margine) : "—"}</td>
              </tr>
            ); })}
          </tbody>
          <tfoot><tr className="font-semibold">
            <td>Totale dei mesi buoni ({p.mesi.length})</td><td className="text-right font-mono">{num(p.rotte)}</td><td className="text-right font-mono">{eur2(p.ricavo)}</td>
            {voci.map((v) => <td key={v} className="text-right font-mono">{eur2(p.voci[v]?.perRotta)}</td>)}
            <td className="text-right font-mono">{eur2(p.totale)}</td><td className={`text-right font-mono ${p.margine !== null && p.margine < 0 ? "text-danger" : ""}`}>{eur2(p.margine)}</td>
          </tr></tfoot>
        </table>
        </div>
        </Esplodi>
        </div>
      </section>

      <Esplodi id="euro" titolo="Gli stessi mesi in euro" riassunto={p.mesi.length ? `${eur0(p.totaleCosti)} € di costi su ${num(p.rotte)} rotte nei mesi buoni` : "per rifare la divisione a mano"}>
        <div>
          <p className="mb-2 flex items-center text-xs text-ink-muted">I ricavi, i costi e le rotte da cui vengono i numeri sopra.<Guida cosa="Ricavi, costi per voce e rotte di ogni mese, in euro." da="Conto economico e rotte del mese." come="Sono i numeri che, divisi per le rotte, danno gli euro per rotta. Nel grafico i costi di un mese fuori dalla media non si disegnano; in «Vedi i numeri» ci sono tutti." perche="Per rifare il conto a mano e controllarlo." /></p>
          <LineeMese mesi={punti} formato="euro" altezza={220} descrizione={`Ricavi e costi di ${nome} in euro, mese per mese`}
            serie={[{ nome: "Ricavi", colore: COLORI.blu, valori: righe.map(({ m }) => m.ricavi) }, { nome: "Costi", colore: COLORI.arancio, valori: righe.map(({ m, ok }) => se(ok, totaleCosti(m))) }]}
            extra={[{ nome: "Rotte", valori: righe.map(({ m }) => (m.rotte === null ? null : num(m.rotte))) }]} />
          <VediNumeri file={file("Ricavi costi e rotte in euro")} colonne={["Mese", "Rotte", "Ricavi", ...voci.map((v) => ETICHETTA_ROTTA[v]), "Costi"]} formati={[null, fRotte, "euro", ...voci.map(() => "euro" as const), "euro"]}
            righe={righe.map(({ m, ok }) => [nomeMese(m, ok), m.rotte, m.ricavi, ...voci.map((v) => (v in m.costi ? m.costi[v] ?? null : null)), totaleCosti(m)])}
            totale={[`Totale dei mesi buoni (${p.mesi.length})`, p.rotte, p.ricavi, ...voci.map((v: VoceRotta) => p.voci[v]?.euro ?? null), p.totaleCosti]} nota={notaFuori} />
        </div>
      </Esplodi>
    </div>
  );
}
