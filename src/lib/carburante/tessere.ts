import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import type { GiroFurgone, RifornimentoFurgone } from "@/domain/carburante/furgone";
import { casiTessere, conConsumo, conPanInteri, REGOLE_GIRI as G, REGOLE_TESSERE as R, type CasoTessera, type FurgoneAssetato, type RifornimentoSegnato } from "@/domain/carburante/tessere";
import { meseSpostato } from "@/lib/mesi";
import { PDA_FUORI, SOCIETA_NOSTRE } from "@/domain/gls/rotte";
import { festiviGls } from "@/lib/gls/file";

/**
 * Il giro `x` ha i km di quel rifornimento: i km scritti alla pompa stanno tra partenza e arrivo, con `kmMargine` di margine.
 * Misurato da settembre a dicembre 2026: 76 volte su 100 tornano con il furgone della tessera; per caso ne tornerebbero 7.
 */
const KM_TORNANO = Prisma.sql`x."kmA" - x."kmDa" between 0 and ${G.kmGiroMax}::int and r.km between x."kmDa" - ${G.kmMargine}::int and x."kmA" + ${G.kmMargine}::int`;
/**
 * I km della pompa sono in fila con il furgone della tessera (`l.targa`): stanno tra l'arrivo del suo ultimo giro di prima e la
 * partenza del primo di dopo. Allora era lui, anche se quel giorno manca dal foglio (titolare 30/12/2026, da un falso allarme: un furgone
 * non era nel foglio per tredici giorni, ma viaggiava). Un buco di troppi km non prova niente, e nemmeno i km tondi.
 */
const inFila = (km: Prisma.Sql, giorno: Prisma.Sql) => Prisma.sql`(${km} >= ${G.kmMinimi}::int and ${km} % 100 <> 0 and exists(select 1
  from (select x."kmA" a, x.giorno g from "GiornaleGiro" x where x.targa = l.targa and x.giorno < ${giorno} and x."kmA" > 0 order by x.giorno desc, x."kmA" desc limit 1) p,
    (select x."kmDa" d, x.giorno g from "GiornaleGiro" x where x.targa = l.targa and x.giorno > ${giorno} and x."kmDa" > 0 order by x.giorno, x."kmDa" limit 1) s
  where s.d - p.a between 0 and ${G.kmGiornoMax}::int * (s.g::date - p.g::date) and ${km} between p.a - ${G.kmMargine}::int and s.d + ${G.kmMargine}::int))`;

/**
 * I rifornimenti con un segnale, dal mese `da`. Li sceglie il database: al sito arrivano poche decine di righe, non le
 * decine di migliaia del file Q8. La storia di una tessera si guarda tutta, anche prima di `da`. Le righe scritte due volte
 * nel file (stessa tessera, giorno e ora) contano una volta.
 * Station ferma: per Amazon il portale ha il giorno e i pacchi consegnati sono zero (con le station figlie); per GLS nel
 * mandato non c'è nessuna rotta e nel log nessun giro. Se il mandato manca, GLS è ferma solo di domenica e nei festivi.
 * Un giorno di cui il sito non ha i dati non si segnala: non si sa.
 * Con i fogli dei giri (`GiornaleGiro`): tessera non uscita (`fuori`) = quel giorno la station ha il foglio, la tessera non
 * c'è, il furgone su cui era l'ultima volta nemmeno, e non usciva da `fermoGiorni`. Se il furgone è uscito, la tessera spesso
 * non è stata scritta: non si segnala. E se i km scritti alla pompa sono quelli di un altro furgone uscito quel giorno, la
 * tessera era lì sopra: nemmeno. Senza il PAN intero della carta, o senza foglio di quel giorno, non si sa e non si segnala.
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
        and f.giorno::date - l.giorno::date >= ${G.fermoGiorni}::int
        and not exists(select 1 from "GiornaleGiro" x, (select f.km) r where r.km >= ${G.kmMinimi}::int and r.km % 100 <> 0 and x.station = f.station and x.giorno = f.giorno and ${KM_TORNANO})
        and not ${inFila(Prisma.sql`f.km`, Prisma.sql`f.giorno`)} fuori,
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
 * Ogni rifornimento Amazon con il suo furgone (`targa`). Nei fogli dei giri la tessera non la scrive nessuno: la mette una
 * formula che parte dalla targa, quindi dice su che furgone la tessera **dovrebbe** stare (`attesa`: quel giorno o, se non
 * c'era, l'ultima volta). Chi ha fatto gasolio davvero lo dicono i km scritti alla pompa. `prova`: SUO = tornano con il
 * furgone della tessera; FILA = sono in fila con i suoi giri di prima e di dopo (`inFila`); ALTRO = tornano solo con un altro furgone, e il rifornimento va a lui; DUBBIO = vanno bene per più
 * furgoni, o sono km tondi (12.000) che tornano con un altro furgone per caso; NESSUNO = per nessuno; SENZA = km non scritti. Negli ultimi tre casi resta il furgone della tessera.
 */
const conFurgone = (da: string, a: string) => Prisma.sql`
  b as (select distinct on (coalesce(identificativo, pan), giorno, ora) coalesce(identificativo, pan) carta, pan, station, giorno, ora, litri, importo, citta, indirizzo, km from "Q8Transazione" where giorno >= ${`${da}-01`} and giorno <= ${`${a}-31`} and station not like 'GLS%'),
  r as (select b.*, cc.pan intero, l.targa attesa, coalesce(m.n, 0)::int adatti, case when m.suo or w.fila or m.n <> 1 or b.km % 100 = 0 then l.targa else m.targa end targa,
      case when coalesce(b.km, 0) < ${G.kmMinimi}::int then 'SENZA' when m.suo then 'SUO' when w.fila then 'FILA' when m.n = 1 and b.km % 100 <> 0 then 'ALTRO' when m.n > 0 then 'DUBBIO' else 'NESSUNO' end prova
    from b join lateral (select c.pan from "CartaCarburante" c where c.identificativo = b.carta and right(c.pan, 4) = right(b.pan, 4) limit 1) cc on true
    left join lateral (select x.targa from "GiornaleGiro" x where x.pan = cc.pan and x.giorno <= b.giorno order by x.giorno desc, x.n desc limit 1) l on true
    cross join lateral (select count(distinct x.targa) n, min(x.targa) targa, coalesce(bool_or(x.targa = l.targa), false) suo
      from "GiornaleGiro" x, (select b.km) r where r.km >= ${G.kmMinimi}::int and x.station = b.station and x.giorno = b.giorno and ${KM_TORNANO}) m
    cross join lateral (select coalesce(${inFila(Prisma.sql`b.km`, Prisma.sql`b.giorno`)}, false) fila) w)`;

/**
 * I furgoni che dal mese `da` hanno fatto pochi km per i litri che hanno messo (`conFurgone`). I km sono quelli dei giri
 * (arrivo meno partenza) più quelli tra un giro e l'altro, che mancano dal foglio: la stessa regola di `kmNonScritti`. `provati` = i litri dei rifornimenti in cui i km alla pompa sono proprio i suoi.
 */
async function assetati(da: string): Promise<FurgoneAssetato[]> {
  return db.$queryRaw<FurgoneAssetato[]>`
    with ${conFurgone(da, "9999-12")},
    lt as (select targa, left(giorno, 7) mese, max(station) station, sum(litri)::float litri, coalesce(sum(litri) filter (where prova in ('SUO', 'FILA', 'ALTRO')), 0)::float provati, json_agg(distinct jsonb_build_object('carta', carta, 'pan', intero)) tessere from r where targa is not null group by 1, 2),
    fg as (select targa, giorno, "kmDa", "kmA", "kmDa" - lag("kmA") over w buco, giorno::date - lag(giorno) over w::date dopo from "GiornaleGiro" where giorno >= ${`${da}-01`} and "kmDa" > 0 and "kmA" > "kmDa" and "kmA" - "kmDa" <= ${G.kmGiroMax}::int window w as (partition by targa, left(giorno, 7) order by giorno, "kmDa", n)),
    km as (select t.targa, t.mese, t.giorni, coalesce(k.km, 0)::int km from (select targa, left(giorno, 7) mese, count(distinct giorno)::int giorni from "GiornaleGiro" where giorno >= ${`${da}-01`} group by 1, 2) t
      left join (select targa, left(giorno, 7) mese, sum("kmA" - "kmDa" + case when buco between 1 and ${G.kmGiornoMax}::int * greatest(dopo, 1) then buco else 0 end) km from fg group by 1, 2) k using (targa, mese))
    select lt.station, lt.targa, lt.mese, round(lt.litri::numeric, 1)::float litri, round(lt.provati::numeric, 1)::float provati, km.km, km.giorni, lt.tessere from lt join km using (targa, mese)
    where km.giorni >= ${G.giorniFurgone}::int and lt.litri >= ${G.litriFurgone}::float and km.km < lt.litri * ${G.kmLitro}::float order by lt.mese desc, km.km / lt.litri`;
}

/**
 * Il dettaglio di un mese, di un furgone o di una tessera: tutti i rifornimenti, non solo quelli segnati, e i giri del
 * foglio della station. Con la targa anche i rifornimenti che dovevano essere suoi e invece hanno i km di un altro furgone.
 */
export async function datiDettaglio(q: { mese: string; targa?: string; carta?: string }): Promise<{ rifornimenti: RifornimentoFurgone[]; giri: GiroFurgone[] }> {
  const rifornimenti = await db.$queryRaw<RifornimentoFurgone[]>`
    with ${conFurgone(q.mese, q.mese)}
    select carta, intero pan, station, giorno, ora, litri::float litri, importo::float importo, citta, indirizzo, km, attesa, targa, adatti, prova from r
    where (${q.targa ?? ""}::text <> '' and (targa = ${q.targa ?? ""}::text or attesa = ${q.targa ?? ""}::text)) or (${q.carta ?? ""}::text <> '' and carta = ${q.carta ?? ""}::text) order by giorno, ora`;
  const pan = q.carta ? [...new Set(rifornimenti.map((r) => r.pan))] : [], dal = `${q.mese}-01`, al = `${q.mese}-31`;
  const giri = await db.$queryRaw<GiroFurgone[]>`
    select g.station, g.giorno, g.targa, g."kmDa", g."kmA", g.pan, c.identificativo carta, g.autista from "GiornaleGiro" g left join "CartaCarburante" c on c.pan = g.pan
    where g.giorno >= ${dal} and g.giorno <= ${al} and (g.targa = ${q.targa ?? ""}::text or (g.pan <> '' and g.pan = any(${pan}::text[]))) order by g.giorno, g."kmDa", g.n`;
  return { rifornimenti, giri };
}

/** Fino a che giorno arriva il foglio dei giri di ogni station. Una station che non c'è non ha il foglio: lì non si sa se una tessera è uscita. */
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
