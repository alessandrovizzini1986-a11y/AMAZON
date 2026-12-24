import type { EffettoMandato, SintesiMandato } from "@/domain/gls/anteprimaMandati";

/**
 * Cosa c'è in un mandato di GLS e cosa cambia nel sito caricandolo (giorni nuovi, sostituiti, non toccati): la stessa
 * anteprima in Carica i file GLS e nella zona di riserva di Penali e mandati GLS.
 */
const it = (d: string | null | undefined) => (d ? `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");
const corto = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
const n = (x: number) => x.toLocaleString("it-IT", { useGrouping: "always" } as unknown as Intl.NumberFormatOptions);
const elenco = (g: string[]) => (g.length <= 8 ? g.map(corto).join(", ") : `dal ${corto(g[0])} al ${corto(g[g.length - 1])}`);

/** Che cosa succede ai giorni del sito. `effetto` null = il sito non è riuscito a dire che giorni ha già. */
export function EffettoGiorni({ effetto: a }: { effetto: EffettoMandato | null }) {
  if (!a) return <p className="text-sm text-warn">Non riesco a leggere quali giorni ci sono già: caricandolo, i giorni che hanno già un mandato meno lungo vengono sostituiti.</p>;
  return (
    <p className="text-sm">
      {a.nuovi.length > 0 && <>Giorni nuovi: <b>{n(a.nuovi.length)}</b> ({elenco(a.nuovi)}). </>}
      {a.sostituiti.length > 0 && <>Giorni che <b>sostituiscono</b> quelli già caricati: <b>{n(a.sostituiti.length)}</b> ({elenco(a.sostituiti)}). </>}
      {a.saltati.length > 0 && <>Giorni che <b>non tocco</b>, perché li ho già da un file con il periodo più lungo: <b>{n(a.saltati.length)}</b> ({elenco(a.saltati)}). </>}
      {a.nuovi.length + a.sostituiti.length === 0 && <b>Non c&apos;è niente di nuovo: salvando si registra solo che il file è stato caricato.</b>}
    </p>
  );
}

export function RiepilogoMandato({ nome, sintesi: { valori: v, rotte }, effetto }: { nome: string; sintesi: SintesiMandato; effetto: EffettoMandato | null }) {
  return (
    <>
      <p className="text-sm"><b className="break-all">{nome}</b>: mandato dal <b>{it(v.dal)}</b> al <b>{it(v.al)}</b>. Tutti i controlli sono passati: i totali di ogni blocco, della società, delle sanzioni e del magazzino tornano con le righe.</p>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-sm sm:grid-cols-3">
        <li><b>{n(rotte)}</b> rotte</li><li><b>{n(v.cons_affid)}</b> spedizioni affidate</li><li><b>{n(v.cons_fatte + v.cons_shop)}</b> consegnate</li>
        <li><b>{n(v.rit_fatti)}</b> ritiri fatti</li><li><b>{v.n_sanzioni}</b> sanzioni ({n(v.tot_sanzioni)} €)</li><li><b>{n(v.righe)}</b> righe, {v.giorni} giorni</li>
      </ul>
      <EffettoGiorni effetto={effetto} />
    </>
  );
}
