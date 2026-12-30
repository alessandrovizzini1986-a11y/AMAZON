import Link from "next/link";
import { Guida } from "@/components/Guida";
import { Esplodi } from "@/components/Esplodi";
import { ThSpiegato } from "@/components/ThSpiegato";
import { ScaricaExcel } from "@/components/panoramica/Grafici";
import type { DatiZonaPersona } from "@/lib/gls/zone";
import { indirizzoAutista } from "@/domain/gls/autistiKpi";
import { indirizzoZona, zonaScritta } from "@/domain/gls/zone";
import { MIN_ALTRI, MIN_CONFRONTO, MIN_GIORNATE, giudicate, sopra, type Voce } from "@/domain/gls/zonaPersona";
import { corta, num } from "../cruscotto/sintesi";
import { ESITO_SCRITTO, NOTA_USO, ogniCento, rispostaZonaPersona } from "./sintesi";

type Tipo = "zone" | "persone";
const somma = (v: readonly Voce[], f: (x: Voce) => number) => v.reduce((s, x) => s + f(x), 0);

function Tabella({ voci, tipo, nome, d }: { voci: Voce[]; tipo: Tipo; nome: (k: string) => string; d: DatiZonaPersona }) {
  const zone = tipo === "zone", tutte = zone ? d.zone : d.persone, altri = zone ? "Autisti diversi" : "Zone diverse", aff = somma(voci, (x) => x.affidate), inPiu = somma(voci, (x) => x.inPiu);
  return (
    <>
      <div className="mb-2 flex justify-end"><ScaricaExcel file={`GLS zona o persona, ${zone ? "zone" : "autisti"}`} nota={NOTA_USO} colonne={[zone ? "Zona" : "Autista", "Esito", "Giornate confrontate", altri, "Pacchi affidati", "Riportati in più", "Ogni 100 pacchi"]} formati={[null, null, "numero", "numero", "numero", "numero1", "numero1"]}
        righe={tutte.map((x) => [nome(x.chiave), ESITO_SCRITTO[x.esito], x.giornate, x.altri, x.affidate, x.giornate ? x.inPiu : null, x.quota === null ? null : x.quota * 100])} totale={["Totale", null, somma(tutte, (x) => x.giornate), null, somma(tutte, (x) => x.affidate), somma(tutte, (x) => x.inPiu), null]} /></div>
      <table className="table-base text-[14px]">
        <thead><tr><th>{zone ? "Zona" : "Autista"}</th>
          <ThSpiegato className="text-right" cosa="Pacchi riportati in più, ogni 100 affidati." come={zone ? "Tolti il giorno, il tipo di mezzo e chi guidava." : "Tolti il giorno, il tipo di mezzo e la zona."} da="Mandato e log di GLS.">Ogni 100</ThSpiegato>
          <ThSpiegato className="text-right" cosa="Quanti pacchi sono in tutto il periodo." come="Riportati meno quelli attesi." da="Mandato.">In più</ThSpiegato>
          <ThSpiegato className="text-right" cosa="Giornate che entrano nel confronto." come={zone ? `Solo quelle di chi ha almeno ${MIN_CONFRONTO} giornate in altre zone.` : `Solo quelle nelle zone dove gli altri hanno almeno ${MIN_CONFRONTO} giornate.`} da="Log giornaliero.">Giornate</ThSpiegato>
          <th className="text-right">{altri}</th></tr></thead>
        <tbody>{voci.map((x) => <tr key={x.chiave}><td className="font-semibold"><Link href={zone ? indirizzoZona(x.chiave) : indirizzoAutista(x.chiave)} className="text-brand underline">{nome(x.chiave)}</Link></td><td className="text-right font-semibold tabular-nums">{ogniCento(x)}</td><td className="text-right tabular-nums">{num(x.inPiu)}</td><td className="text-right tabular-nums">{num(x.giornate)}</td><td className="text-right tabular-nums">{x.altri}</td></tr>)}</tbody>
        <tfoot><tr className="font-semibold"><td>Totale, {voci.length} {zone ? "zone" : "autisti"}</td><td className="text-right tabular-nums">{aff ? `+${num((inPiu / aff) * 100, 1)}` : "—"}</td><td className="text-right tabular-nums">{num(inPiu)}</td><td className="text-right tabular-nums">{num(somma(voci, (x) => x.giornate))}</td><td className="text-right">—</td></tr></tfoot>
      </table>
    </>
  );
}

/** «È la zona o la persona?» (titolare 30/12/2026). `d` undefined = lettura non riuscita. */
export function ZonaPersona({ d, nomeZona }: { d: DatiZonaPersona | null | undefined; nomeZona: (codice: string) => string | null }) {
  const r = rispostaZonaPersona(d);
  return (
    <section id="zona-o-persona" className="card scroll-mt-28 p-4 md:p-5">
      <h2 className="text-[19px] font-semibold">È la zona o la persona?<Guida cosa="Se si torna indietro con i pacchi perché la zona è difficile, o per chi ci va." da="Log giornaliero (zona, autista, mezzo) e mandato (pacchi)." come={`Si tolgono il giorno e il tipo di mezzo. Poi si guarda la stessa persona in zone diverse, e la stessa zona con persone diverse. Servono ${MIN_GIORNATE} giornate, ${MIN_ALTRI} zone o persone diverse e almeno un pacco in più ogni 100, oltre le solite oscillazioni.`} perche="Per sapere se serve cambiare il giro o aiutare chi lo fa." /></h2>
      <p className={`mt-2 rounded-control border-l-4 px-3 py-2 text-[17px] font-semibold leading-snug ${r.tono === "guarda" ? "border-warn bg-warn-soft" : r.tono === "ok" ? "border-ok bg-ok-soft" : "border-line bg-surface"}`}>{r.testo}</p>
      {d && giudicate([...d.zone, ...d.persone]).length > 0 && <>
        <p className="mt-2 text-[14px] text-ink-muted">Dal {corta(d.dal)} al {corta(d.al)}, su {num(d.giornate)} giornate. Di {num(d.zone.length - giudicate(d.zone).length)} zone e {num(d.persone.length - giudicate(d.persone).length)} autisti non si può dire. È un segnale, e può sbagliare: privati, aziende e orari qui non si vedono. {NOTA_USO}</p>
        <div className="mt-3 flex flex-col gap-3">
          {sopra(d.zone).length > 0 && <Esplodi dentro id="zone-difficili" titolo="Le zone dove si torna con più pacchi" riassunto={sopra(d.zone).map((x) => x.chiave).join(", ")}><Tabella voci={sopra(d.zone)} tipo="zone" nome={(k) => zonaScritta(k, nomeZona(k))} d={d} /></Esplodi>}
          {sopra(d.persone).length > 0 && <Esplodi dentro id="autisti-piu-pacchi" titolo="Gli autisti che tornano con più pacchi, tolta la zona" riassunto={`${sopra(d.persone).length} autisti, ${num(somma(sopra(d.persone), (x) => x.inPiu))} pacchi in più in tutto il periodo`}><Tabella voci={sopra(d.persone)} tipo="persone" nome={(k) => d.nomi[k]} d={d} /></Esplodi>}
        </div></>}
    </section>
  );
}
