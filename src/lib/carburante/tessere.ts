import "server-only";
import { db } from "@/lib/db";
import { casiTessere, conConsumo, conPanInteri, REGOLE_GIRI as G, REGOLE_TESSERE as R, type CasoTessera, type FurgoneAssetato, type RifornimentoSegnato } from "@/domain/carburante/tessere";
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
 * Con i fogli dei giri (`GiornaleGiro`): «fuori giro» = quel giorno la station ha il foglio, la tessera non c'è, il furgone
 * su cui era l'ultima volta nemmeno, e non usciva da `fermoGiorni`. Se il furgone è uscito, la tessera spesso non è stata
 * scritta: non si segnala. Senza il PAN intero della carta, o senza foglio di quel giorno, non si sa e non si segnala.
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
    g as (select f.*, l.giorno ult, cc.pan is not null and l.giorno is not null
        and exists(select 1 from "GiornaleGiro" x where x.station = f.station and x.giorno = f.giorno)
        and not exists(select 1 from "GiornaleGiro" x where x.pan = cc.pan and x.giorno = f.giorno)
        and not exists(select 1 from "GiornaleGiro" x where x.targa = l.targa and x.giorno = f.giorno)
        and f.giorno::date - l.giorno::date >= ${G.fermoGiorni}::int fuori,
        (cc.blocco is not null and f.giorno > to_char(cc.blocco, 'YYYY-MM-DD')) bloccata, (f.station not like 'GLS%' and f.litri > ${G.litriSerbatoio}::float) serbatoio
      from f left join lateral (select c.pan, c."dataBlocco" blocco from "CartaCarburante" c where c.identificativo = f.carta and right(c.pan, 4) = right(f.pan, 4) limit 1) cc on true
      left join lateral (select x.giorno, x.targa from "GiornaleGiro" x where x.pan = cc.pan and x.giorno <= f.giorno order by x.giorno desc, x.n desc limit 1) l on true),
    c as (select * from g where notte or sera or ferma or fuori or bloccata or serbatoio),
    prima as (select c.carta, c.giorno, c.ora, count(*)::int n, bool_or(b.impianto = c.impianto) gia, mode() within group (order by b.citta) solito
      from c join b on b.carta = c.carta and (b.giorno, b.ora) < (c.giorno, c.ora) group by 1, 2, 3)
    select * from (select c.carta, c.pan, c.station, c.giorno, c.ora, c.litri, c.importo, c.citta, c.indirizzo, c.km, c.notte, c.ferma, c.fuori, c.bloccata, c.serbatoio, c.ult "ultimaUscita",
      (c.sera and c.impianto is not null and coalesce(p.n, 0) >= ${R.storiaMin}::int and not coalesce(p.gia, false)) nuovo, p.solito
      from c left join prima p on p.carta = c.carta and p.giorno = c.giorno and p.ora = c.ora) x where notte or nuovo or ferma or fuori or bloccata or serbatoio`;
}

/**
 * I furgoni che dal mese `da` hanno fatto pochi km per i litri messi dalle loro tessere. Ogni rifornimento va al furgone
 * su cui la tessera era quel giorno o, se non c'era, l'ultima volta. I km sono quelli dei giri (arrivo meno partenza).
 */
async function assetati(da: string): Promise<FurgoneAssetato[]> {
  return db.$queryRaw<FurgoneAssetato[]>`
    with b as (select distinct on (coalesce(identificativo, pan), giorno, ora) coalesce(identificativo, pan) carta, pan, station, giorno, litri from "Q8Transazione" where giorno >= ${`${da}-01`} and station not like 'GLS%'),
    r as (select b.*, cc.pan intero, l.targa from b
      join lateral (select c.pan from "CartaCarburante" c where c.identificativo = b.carta and right(c.pan, 4) = right(b.pan, 4) limit 1) cc on true
      join lateral (select x.targa from "GiornaleGiro" x where x.pan = cc.pan and x.giorno <= b.giorno order by x.giorno desc, x.n desc limit 1) l on true),
    lt as (select targa, left(giorno, 7) mese, max(station) station, sum(litri)::float litri, json_agg(distinct jsonb_build_object('carta', carta, 'pan', intero)) tessere from r group by 1, 2),
    km as (select targa, left(giorno, 7) mese, count(distinct giorno)::int giorni, coalesce(sum("kmA" - "kmDa") filter (where "kmA" - "kmDa" between 1 and ${G.kmGiroMax}::int), 0)::int km from "GiornaleGiro" where giorno >= ${`${da}-01`} group by 1, 2)
    select lt.station, lt.targa, lt.mese, round(lt.litri::numeric, 1)::float litri, km.km, km.giorni, lt.tessere from lt join km using (targa, mese)
    where km.giorni >= ${G.giorniFurgone}::int and lt.litri >= ${G.litriFurgone}::float and km.km < lt.litri * ${G.kmLitro}::float order by lt.mese desc, km.km / lt.litri`;
}

/** Fino a che giorno arriva il foglio dei giri di ogni station. Una station che non c'è non ha il foglio: lì «fuori giro» non si sa. */
export const giriFinoAl = async (): Promise<{ station: string; finoAl: string }[]> =>
  (await db.giornaleGiro.groupBy({ by: ["station"], _max: { giorno: true } })).map((x) => ({ station: x.station, finoAl: x._max.giorno ?? "" })).sort((a, b) => a.station.localeCompare(b.station));

/** `recenti`: gli ultimi due mesi del file Q8, quelli che contano per controlli e avvisi. Null = nessun file Q8 nel sito. */
export async function datiTessere(): Promise<{ finoAl: string; daQuando: string; recenti: CasoTessera[]; prima: CasoTessera[]; furgoni: FurgoneAssetato[]; giri: { station: string; finoAl: string }[] } | null> {
  const finoAl = (await db.q8Transazione.aggregate({ _max: { giorno: true } }))._max.giorno;
  if (!finoAl) return null;
  const mese = finoAl.slice(0, 7), daQuando = meseSpostato(mese, -1);
  const [righe, furgoni, giri] = await Promise.all([segnati(meseSpostato(mese, -11)), assetati(daQuando), giriFinoAl()]), trovati = casiTessere(righe);
  // Il PAN intero (titolare 29/12/2026: «oltre alla punzonatura devi sempre mettere il PAN, che è univoco»): nei rifornimenti
  // il sito tiene solo le ultime quattro cifre; quello intero è nell'anagrafica delle carte, se la punzonatura e le cifre tornano.
  const carte = trovati.length ? await db.cartaCarburante.findMany({ where: { identificativo: { in: [...new Set(trovati.map((c) => c.carta))] } }, select: { identificativo: true, pan: true } }) : [];
  const casi = conConsumo(conPanInteri(trovati, carte), furgoni);
  return { finoAl, daQuando, recenti: casi.filter((c) => c.mese >= daQuando), prima: casi.filter((c) => c.mese < daQuando), furgoni, giri };
}
