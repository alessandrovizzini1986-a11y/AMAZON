import Link from "next/link";
import { PageHeader } from "@/components/ui";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import { requirePenaliGls } from "@/lib/auth";
import { datiChiInZona } from "@/lib/gls/chiInZona";
import { datiMappaZone, vedeMappaZone } from "@/lib/gls/mappaZone";
import { giornoPiu } from "@/domain/gls/autistiKpi";
import { MIN_CAMBIO, MIN_CONOSCE, MIN_SA, PUNTI_CAMBIO, daElenchi, livello, puoGuidare, type Candidato } from "@/domain/gls/chiInZona";
import { indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import { corta, num } from "../../cruscotto/sintesi";
import { NOTA_USO } from "../sintesi";
import { Griglia } from "./Griglia";
import { Piano } from "./Piano";
import { giornate, rispostaScelte, scelte } from "./sintesi";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = { title: "Chi mando in quale zona? — FleetDSP" };

/** «Chi mando in quale zona?» (titolare 30/12/2026). Regole in src/domain/gls/chiInZona.ts, soglie e prove nel prompt in docs/gls. */
export default async function ChiInZona() {
  const user = await requirePenaliGls();
  const ora = new Date(), oggi = ora.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" }), d = await datiChiInZona(oggi);
  const testa = <PageHeader pagina="/gls/zone/chi" title="Chi mando in quale zona?" subtitle="Segna chi manca, e il sito propone chi mandare." backHref="/gls/zone" backLabel="Zone di GLS" />;
  if (!d) return <div className="flex flex-col gap-4">{testa}<p className="card p-5">Non lo so ancora: servono i log giornalieri con le zone. Si caricano in <Link href="/gls/file" className="font-semibold text-brand underline">Carica i file GLS</Link>.</p></div>;
  // i confini delle ultime otto settimane, gli stessi di «Zone di GLS»
  const mappa = vedeMappaZone(user) ? await datiMappaZone(giornoPiu(d.al, -55), d.al).catch((e) => { console.error("[mappa zone GLS]", e); return null; }) : null;
  const a = daElenchi(d.abilita), attivi = d.persone.map((p) => p.chi), nome = (k: string) => d.nomi[k] ?? "Nome non trovato", righe = scelte(a, d.zone.filter((z) => z.abituale), attivi), r = rispostaScelte(righe);
  const sole = righe.filter((x) => x.sanno.length < 2), cambi = righe.filter((x) => x.cambio), titolari = new Set(d.zone.flatMap((z) => (z.titolare ? [z.titolare] : []))), quante = new Map<string, number>();
  for (const c of a.coppie.values()) if (c.giornate >= MIN_SA) quante.set(c.chi, (quante.get(c.chi) ?? 0) + 1);
  // chi far imparare una zona: prima chi l'ha già provata, poi chi non ha una zona sua e ne sa fare di più
  const jolly = d.persone.filter((p) => !p.altriGiri && !titolari.has(p.chi)).map((p) => p.chi).sort((x, y) => (quante.get(y) ?? 0) - (quante.get(x) ?? 0) || nome(x).localeCompare(nome(y), "it"));
  const daInsegnare = (x: (typeof righe)[number]) => [...x.provati.map((c) => c.chi).filter((c) => !titolari.has(c)), ...jolly.filter((c) => (quante.get(c) ?? 0) > 0 && !x.sanno.some((s) => s.chi === c) && !x.provati.some((s) => s.chi === c))].filter((c) => puoGuidare(a, c, x.z.gruppo)).slice(0, 2);
  const uno = (c: Candidato | undefined) => (c ? <>{nome(c.chi)}<span className="block text-xs text-ink-muted">{giornate(c.giornate)}, consegna {num(c.su100)} su 100</span></> : "—"), giorno = ora.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Rome" });
  const griglia = d.persone.map((p) => ({ nome: p.nome, celle: Object.fromEntries(d.abilita.coppie.filter((c) => c.chi === p.chi).map((c) => [c.zona, { n: c.giornate, livello: livello(c.giornate) }])) }));
  const link = (x: (typeof righe)[number]) => <Link href={indirizzoZona(x.z.codice)} className="font-semibold text-brand underline">{zonaScritta(x.z.codice, x.z.nome)}</Link>;
  return (
    <div className="flex flex-col gap-5">
      {testa}
      <Piano d={d} giorno={giorno} confini={mappa?.zone.map(({ codice, anelli, centro }) => ({ codice, anelli, centro })) ?? []} />

      <section id="risposta" className={`rounded-card border-l-4 px-4 py-3 ${r.tono === "ok" ? "border-ok bg-ok-soft" : r.tono === "guarda" ? "border-warn bg-warn-soft" : "border-line bg-surface-raised"}`}>
        <h2 className="text-[14px] font-semibold text-ink-muted">Se manca uno, c&apos;è chi lo sostituisce?</h2>
        <p className="mt-0.5 text-[19px] font-semibold leading-snug">{r.testo}<Guida cosa="In quante zone ci sa andare più di una persona." da="Log giornaliero (zona, autista, mezzo) e mandato (pacchi)." come={`«Ci sa andare» = almeno ${MIN_SA} giornate in quella zona. «La conosce bene» = almeno ${MIN_CONOSCE}. Sotto ${MIN_SA} il risultato è un caso e non si guarda.`} perche="Per sapere prima dove siamo scoperti." /></p>
        <p className="mt-1 text-[14px] text-ink-muted">Dal {corta(d.dal)} al {corta(d.al)}, su {num(d.abilita.giornate)} giornate. Prima il log non scriveva la zona. {NOTA_USO}</p>
      </section>

      <section id="zone" className="card scroll-mt-28 p-4 md:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-[19px] font-semibold">Zona per zona: chi mando<Guida cosa="Per ogni zona l'autista di sempre e chi mandare se manca." da="Log giornaliero e mandato." come="Prima il titolare, poi gli altri dal migliore. Si tolgono il giorno e il tipo di mezzo, poi si guarda la persona in quella zona. Con poche giornate il risultato si avvicina alla media." perche="Per scegliere in un attimo, senza andare a memoria." /></h2><p className="mt-1 text-[15px]">Compare solo chi c&apos;è stato almeno {MIN_SA} giornate.</p></div>
          <ScaricaExcel file={`GLS chi mando in quale zona ${d.al}`} nota={NOTA_USO} colonne={["Zona", "Nome", "Scelta", "Autista", "Giornate", "Consegna su 100", "Ultima volta"]} formati={[null, null, "numero", null, "numero", "numero1", null]} righe={righe.flatMap((x) => (x.sanno.length ? x.sanno.map((c, i) => [x.z.codice, x.z.nome ?? "", i + 1, nome(c.chi), c.giornate, c.su100, c.ultima ? corta(c.ultima) : ""]) : [[x.z.codice, x.z.nome ?? "", null, "nessuno", null, null, ""]]))} /></div>
        <div className="mt-3 overflow-x-auto"><table className="table-base text-[14px]">
          <thead><tr><th>Zona</th><ThSpiegato cosa="Chi mandare per primo: il titolare, se c'è." da="Log giornaliero.">Prima scelta</ThSpiegato><ThSpiegato cosa="Chi mandare se la prima scelta manca." da="Log giornaliero e mandato." come="«Consegna 92 su 100» è quello che ci si aspetta in quella zona, a parità di giorno e di mezzo.">Riserva</ThSpiegato><ThSpiegato cosa="Chi mandare se mancano tutti e due." da="Log giornaliero e mandato.">Terza scelta</ThSpiegato><ThSpiegato className="text-right" cosa="Quante persone ci sanno andare." come={`Almeno ${MIN_SA} giornate, uscite nelle ultime tre settimane.`} da="Log giornaliero.">Ci sanno andare</ThSpiegato></tr></thead>
          <tbody>{righe.map((x) => <tr key={x.z.codice}><td>{link(x)}</td><td>{uno(x.sanno[0])}</td><td>{x.sanno[1] ? uno(x.sanno[1]) : <span className="font-semibold text-warn">Nessuna</span>}</td><td>{uno(x.sanno[2])}</td><td className="text-right tabular-nums">{x.sanno.length}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {righe.length} zone</td><td>{righe.filter((x) => x.sanno[0]).length} coperte</td><td>{righe.filter((x) => x.sanno[1]).length} con la riserva</td><td>{righe.filter((x) => x.sanno[2]).length} con la terza</td><td className="text-right">—</td></tr></tfoot>
        </table></div>
      </section>

      {sole.length > 0 && <Esplodi id="insegnare" titolo="Zone da insegnare a qualcuno" riassunto={`${sole.length} zone senza una riserva: ${sole.map((x) => x.z.codice).join(", ")}`}>
        <p className="mb-3 text-[14.5px]">Servono circa {MIN_SA} giornate per saperci andare, {MIN_CONOSCE} per conoscerla bene. Le prime volte tornano indietro circa 8 pacchi in più ogni 100.</p>
        <div className="overflow-x-auto"><table className="table-base text-[14px]"><thead><tr><th>Zona</th><th>Ci va adesso</th><ThSpiegato cosa="Chi potrebbe impararla." come="Prima chi l'ha già provata, poi chi non ha una zona sua e ne sa fare di più. Un mezzo speciale solo a chi l'ha già guidato." da="Log giornaliero.">A chi insegnarla</ThSpiegato></tr></thead>
          <tbody>{sole.map((x) => <tr key={x.z.codice}><td>{link(x)}</td><td>{x.sanno[0] ? nome(x.sanno[0].chi) : "Nessuno ci sa andare"}</td><td>{daInsegnare(x).map((c) => { const n = x.provati.find((y) => y.chi === c)?.giornate ?? 0; return `${nome(c)}${n ? ` (già ${giornate(n)})` : ""}`; }).join(", ") || "—"}</td></tr>)}</tbody>
          <tfoot><tr className="font-semibold"><td>Totale, {sole.length} zone</td><td>{sole.filter((x) => x.sanno[0]).length} con una persona sola</td><td>—</td></tr></tfoot></table></div>
      </Esplodi>}

      {cambi.length > 0 && <Esplodi id="cambi" titolo="Dove un altro è andato meglio del titolare" riassunto={`${cambi.length === 1 ? "1 zona" : `${cambi.length} zone`} da guardare: ${cambi.map((x) => x.z.codice).join(", ")}`}>
        <p className="mb-3 text-[14.5px]">Sono solo i casi con almeno {MIN_CAMBIO} giornate e almeno {PUNTI_CAMBIO} pacchi consegnati in più ogni 100. Prima di cambiare chiedi in sede: privati, aziende e orari qui non si vedono.</p>
        <div className="overflow-x-auto"><table className="table-base text-[14px]"><thead><tr><th>Zona</th><th>Titolare</th><th>Chi è andato meglio</th></tr></thead><tbody>{cambi.map((x) => <tr key={x.z.codice}><td>{link(x)}</td><td>{uno(x.sanno[0])}</td><td>{uno(x.cambio!)}</td></tr>)}</tbody><tfoot><tr className="font-semibold"><td>Totale, {cambi.length} zone</td><td>—</td><td>—</td></tr></tfoot></table></div>
      </Esplodi>}

      <Esplodi id="griglia" titolo="La griglia: chi sa fare cosa" riassunto={`${d.persone.length} autisti, ${d.zone.length} zone: quante giornate ha fatto ognuno`}>
        <div className="mb-3 flex justify-end"><ScaricaExcel file={`GLS griglia autisti e zone ${d.al}`} nota={`Giornate di ogni autista in ogni zona. ${NOTA_USO}`} colonne={["Autista", ...d.zone.map((z) => z.codice)]} formati={[null, ...d.zone.map(() => "numero" as const)]} righe={griglia.map((g) => [g.nome, ...d.zone.map((z) => g.celle[z.codice]?.n ?? null)])} totale={["Totale", ...d.zone.map((z) => griglia.reduce((s, g) => s + (g.celle[z.codice]?.n ?? 0), 0))]} /></div>
        <Griglia zone={d.zone.map(({ codice, nome: n }) => ({ codice, nome: n }))} righe={griglia} />
      </Esplodi>
    </div>
  );
}
