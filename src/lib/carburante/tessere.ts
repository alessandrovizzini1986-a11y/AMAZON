import "server-only";
import { db } from "@/lib/db";
import { casiTessere, REGOLE_TESSERE as R, type CasoTessera, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { meseSpostato } from "@/lib/mesi";

/**
 * I rifornimenti con un segnale, dal mese `da`. Li sceglie il database: al sito arrivano poche decine di righe, non le
 * decine di migliaia del file Q8. La storia di una tessera si guarda tutta, anche prima di `da`. Le righe scritte due volte
 * nel file (stessa tessera, giorno e ora) contano una volta.
 */
async function segnati(da: string): Promise<RifornimentoSegnato[]> {
  return db.$queryRaw<RifornimentoSegnato[]>`
    with b as (select distinct on (coalesce(identificativo, pan), giorno, ora) coalesce(identificativo, pan) carta, station, giorno, ora, litri, importo, citta, indirizzo, impianto, km from "Q8Transazione"),
    s as (select *, (ora >= ${R.notteDa} or ora < ${R.notteA}) notte, coalesce(km >= ${R.kmMultiplo}::int and km % ${R.kmMultiplo}::int = 0, false) tondo, (ora >= ${R.seraDa} or ora < ${R.notteA}) sera from b where giorno >= ${`${da}-01`}),
    k as (select *, tondo and count(*) filter (where tondo) over (partition by carta, left(giorno, 7)) >= ${R.kmVolte}::int kmspesso from s),
    c as (select * from k where notte or kmspesso or sera),
    prima as (select c.carta, c.giorno, c.ora, count(*)::int n, bool_or(b.impianto = c.impianto) gia, mode() within group (order by b.citta) solito
      from c join b on b.carta = c.carta and (b.giorno, b.ora) < (c.giorno, c.ora) group by 1, 2, 3)
    select * from (select c.carta, c.station, c.giorno, c.ora, c.litri, c.importo, c.citta, c.indirizzo, c.km, c.notte, c.kmspesso tondo,
      (c.sera and c.impianto is not null and coalesce(p.n, 0) >= ${R.storiaMin}::int and not coalesce(p.gia, false)) nuovo, p.solito
      from c left join prima p on p.carta = c.carta and p.giorno = c.giorno and p.ora = c.ora) x where notte or tondo or nuovo`;
}

/** `recenti`: gli ultimi due mesi del file Q8, quelli che contano per controlli e avvisi. Null = nessun file Q8 nel sito. */
export async function datiTessere(): Promise<{ finoAl: string; daQuando: string; recenti: CasoTessera[]; prima: CasoTessera[] } | null> {
  const finoAl = (await db.q8Transazione.aggregate({ _max: { giorno: true } }))._max.giorno;
  if (!finoAl) return null;
  const mese = finoAl.slice(0, 7), daQuando = meseSpostato(mese, -1), casi = casiTessere(await segnati(meseSpostato(mese, -11)));
  return { finoAl, daQuando, recenti: casi.filter((c) => c.mese >= daQuando), prima: casi.filter((c) => c.mese < daQuando) };
}
