import "server-only";
import { db } from "@/lib/db";
import { casiTessere, conPanInteri, REGOLE_TESSERE as R, type CasoTessera, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { meseSpostato } from "@/lib/mesi";
import { PDA_FUORI, SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { festiviGls } from "@/lib/gls/file";

/**
 * I rifornimenti con un segnale, dal mese `da`. Li sceglie il database: al sito arrivano poche decine di righe, non le
 * decine di migliaia del file Q8. La storia di una tessera si guarda tutta, anche prima di `da`. Le righe scritte due volte
 * nel file (stessa tessera, giorno e ora) contano una volta.
 * Station ferma: per Amazon il portale ha il giorno e i pacchi consegnati sono zero (con le station figlie); per GLS nel
 * mandato non c'è nessuna rotta e nel log nessun giro. Se il mandato manca, GLS è ferma solo di domenica e nei festivi.
 * Un giorno di cui il sito non ha i dati non si segnala: non si sa.
 */
async function segnati(da: string): Promise<RifornimentoSegnato[]> {
  const anno = Number(da.slice(0, 4)), festivi = [anno, anno + 1].flatMap((a) => [...festiviGls(a)]);
  return db.$queryRaw<RifornimentoSegnato[]>`
    with b as (select distinct on (coalesce(identificativo, pan), giorno, ora) coalesce(identificativo, pan) carta, pan, station, giorno, ora, litri, importo, citta, indirizzo, impianto, km from "Q8Transazione"),
    k as (select *, (ora >= ${R.notteDa} or ora < ${R.notteA}) notte, (ora >= ${R.seraDa} or ora < ${R.notteA}) sera from b where giorno >= ${`${da}-01`}),
    am as (select data, case when stazione in ('DVN5', 'DVN6') then 'DVN1' when stazione = 'DLZ3' then 'DLZ2' else stazione end ds from "VolumeStazioneGiorno" where data >= ${`${da}-01`} group by 1, 2 having sum(consegnati) = 0),
    ma as (select data, count(*) filter (where gg > 0 and pda <> 0 and societa_cod = any(${[...SOCIETA_NOSTRE]}::int[]) and pda <> all(${PDA_FUORI}::int[])) rotte from "MandatoRiga" where data >= ${`${da}-01`} group by 1),
    lo as (select distinct data from "GlsLogGiro" where data >= ${`${da}-01`}),
    f as (select k.*, case when k.station like 'GLS%' then lo.data is null and coalesce(ma.rotte = 0, extract(isodow from k.giorno::date) = 7 or k.giorno = any(${festivi}::text[])) else am.data is not null end ferma
      from k left join am on am.data = k.giorno and am.ds = k.station left join ma on ma.data = k.giorno left join lo on lo.data = k.giorno),
    c as (select * from f where notte or sera or ferma),
    prima as (select c.carta, c.giorno, c.ora, count(*)::int n, bool_or(b.impianto = c.impianto) gia, mode() within group (order by b.citta) solito
      from c join b on b.carta = c.carta and (b.giorno, b.ora) < (c.giorno, c.ora) group by 1, 2, 3)
    select * from (select c.carta, c.pan, c.station, c.giorno, c.ora, c.litri, c.importo, c.citta, c.indirizzo, c.km, c.notte, c.ferma,
      (c.sera and c.impianto is not null and coalesce(p.n, 0) >= ${R.storiaMin}::int and not coalesce(p.gia, false)) nuovo, p.solito
      from c left join prima p on p.carta = c.carta and p.giorno = c.giorno and p.ora = c.ora) x where notte or nuovo or ferma`;
}

/** `recenti`: gli ultimi due mesi del file Q8, quelli che contano per controlli e avvisi. Null = nessun file Q8 nel sito. */
export async function datiTessere(): Promise<{ finoAl: string; daQuando: string; recenti: CasoTessera[]; prima: CasoTessera[] } | null> {
  const finoAl = (await db.q8Transazione.aggregate({ _max: { giorno: true } }))._max.giorno;
  if (!finoAl) return null;
  const mese = finoAl.slice(0, 7), daQuando = meseSpostato(mese, -1), trovati = casiTessere(await segnati(meseSpostato(mese, -11)));
  // Il PAN intero (titolare 29/12/2026: «oltre alla punzonatura devi sempre mettere il PAN, che è univoco»): nei rifornimenti
  // il sito tiene solo le ultime quattro cifre; quello intero è nell'anagrafica delle carte, se la punzonatura e le cifre tornano.
  const carte = trovati.length ? await db.cartaCarburante.findMany({ where: { identificativo: { in: [...new Set(trovati.map((c) => c.carta))] } }, select: { identificativo: true, pan: true } }) : [];
  const casi = conPanInteri(trovati, carte);
  return { finoAl, daQuando, recenti: casi.filter((c) => c.mese >= daQuando), prima: casi.filter((c) => c.mese < daQuando) };
}
