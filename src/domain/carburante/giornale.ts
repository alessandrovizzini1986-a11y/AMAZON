/**
 * Lettore dei fogli dei giri delle station Amazon (titolare 29/12/2026): «Giornale di bordo» e «Attività day by day»,
 * foglio `GDB`. Una riga per giro: giorno, furgone, km di partenza e di arrivo, tessera del gasolio (PAN), Telepass.
 * Si leggono **solo** le colonne dell'elenco qui sotto, per posizione: nomi degli autisti, PIN e tutto il resto non
 * escono dal file. Solo calcoli: il file lo apre chi chiama.
 */
export type Cella = string | number | boolean | null | undefined;
export type GiroGiornale = { giorno: string; targa: string; kmDa: number | null; kmA: number | null; pan: string; telepass: string; /** ID del portale Amazon, mai il nome */ autista: string };
export type EsitoGiornale = {
  giri: GiroGiornale[]; da: string | null; a: string | null;
  /** righe del periodo senza una targa che si legga */ senzaTarga: number; senzaPan: number; senzaKm: number;
  /** tessere scritte come numero: Excel ne ha perso le ultime cifre, non si possono usare */ panRovinati: number;
};

export const FOGLIO_GIRI = "GDB";
/** I fogli dei giri si tengono da qui: il controllo parte da dicembre 2026, i tre mesi prima servono a provare le regole e a sapere su che furgone stava una tessera. */
export const GIRI_DAL = "2026-09-01";
const COLONNE = {
  giorno: ["DATA"], targa: ["TARGA MEZZO", "TARGA"], kmDa: ["PARTENZA"], kmA: ["ARRIVO"], pan: ["PAN CARD", "PAN FUEL"],
  telepass: ["TELEPASS"], autista: ["TRANSPORTER_ID"],
} as const;
type Campo = keyof typeof COLONNE;
const testa = (c: Cella) => String(c ?? "").trim().toUpperCase();
const TARGA = /^[A-Z]{2}\d{3}[A-Z]{2}$/;

/** Dove stanno le colonne che servono, dalla riga di intestazione. Null se non è la riga giusta. */
export function colonneGiri(riga: Cella[]): Record<Campo, number> | null {
  const h = riga.map(testa), dove = (nomi: readonly string[]) => { for (const n of nomi) { const i = h.indexOf(n); if (i >= 0) return i; } return -1; };
  const c = Object.fromEntries((Object.keys(COLONNE) as Campo[]).map((k) => [k, dove(COLONNE[k])])) as Record<Campo, number>;
  return c.giorno >= 0 && c.targa >= 0 && c.kmDa >= 0 && c.kmA >= 0 && c.pan >= 0 ? c : null;
}

/** Il giorno di una cella: seriale di Excel, data, «29/12/2026» o «2026-12-29». */
export function giornoDi(c: Cella): string | null {
  if (typeof c === "number" && c > 40000 && c < 60000) return new Date(Date.UTC(1899, 11, 30) + Math.floor(c) * 86400000).toISOString().slice(0, 10);
  const s = String(c ?? "").trim(), iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s), it = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  return it ? `${it[3]}-${it[2].padStart(2, "0")}-${it[1].padStart(2, "0")}` : null;
}
const km = (c: Cella): number | null => (typeof c === "number" && Number.isFinite(c) && c >= 0 && c < 2_000_000 ? Math.round(c) : null);
/** Il PAN: di solito 19 cifre scritte come testo. Una cifra in più o in meno resta: la guarda `correggiGiri`. Scritto come numero ha perso le ultime cifre: «rovinato». */
export function panDi(c: Cella): { pan: string; rovinato: boolean } {
  if (typeof c === "number") return { pan: "", rovinato: c > 1e15 };
  const s = String(c ?? "").replace(/\D/g, "");
  return { pan: s.length >= 15 && s.length <= 20 ? s : "", rovinato: false };
}
/** Il numero dell'apparecchio Telepass: solo cifre, da 6 a 12. «NT», «NON ASSEGNATO», «SI» e i conteggi non sono un numero. */
export const telepassDi = (c: Cella): string => { const s = typeof c === "number" ? String(Math.round(c)) : String(c ?? "").trim(); return /^\d{6,12}$/.test(s) ? s : ""; };

/**
 * Si passa una riga alla volta (il foglio ha decine di migliaia di righe): l'intestazione si cerca nelle prime dieci,
 * poi si tengono le righe da `dal` in avanti con una targa vera. `fine()` dà null se l'intestazione non c'era.
 */
export function lettoreGiri(dal: string = GIRI_DAL) {
  let col: Record<Campo, number> | null = null, viste = 0;
  const e: EsitoGiornale = { giri: [], da: null, a: null, senzaTarga: 0, senzaPan: 0, senzaKm: 0, panRovinati: 0 };
  return {
    riga(r: Cella[]) {
      if (!col) { if (viste++ < 10) col = colonneGiri(r); return; }
      const giorno = giornoDi(r[col.giorno]);
      if (!giorno || giorno < dal) return;
      const targa = String(r[col.targa] ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      if (!TARGA.test(targa)) { if (r[col.kmDa] != null || r[col.pan] != null) e.senzaTarga++; return; }
      const p = panDi(r[col.pan]), kmDa = km(r[col.kmDa]), kmA = km(r[col.kmA]);
      if (p.rovinato) e.panRovinati++; else if (!p.pan) e.senzaPan++;
      if (kmDa === null || kmA === null || kmA <= kmDa) e.senzaKm++;
      e.giri.push({ giorno, targa, kmDa, kmA, pan: p.pan, telepass: col.telepass >= 0 ? telepassDi(r[col.telepass]) : "", autista: col.autista >= 0 ? String(r[col.autista] ?? "").trim().slice(0, 20).replace(/[^A-Z0-9]/gi, "") : "" });
      if (!e.da || giorno < e.da) e.da = giorno;
      if (!e.a || giorno > e.a) e.a = giorno;
    },
    fine: (): EsitoGiornale | null => (col ? e : null),
  };
}

/**
 * Di che station è un foglio dei giri: lo dicono le tessere, non il nome del file. Serve che almeno 20 tessere siano
 * nell'anagrafica delle carte e che 6 su 10 siano della stessa station.
 */
export function stationDelFoglio(pan: string[], carte: { pan: string; ds: string | null }[]): { station: string | null; conosciute: number; sue: number } {
  const ds = new Map(carte.map((c) => [c.pan.trim(), c.ds?.trim() || ""])), conta = new Map<string, number>();
  let conosciute = 0;
  for (const p of new Set(pan)) { const s = ds.get(p); if (s) { conosciute++; conta.set(s, (conta.get(s) ?? 0) + 1); } }
  const [station, sue] = [...conta].sort((a, b) => b[1] - a[1])[0] ?? [null, 0];
  return { station: station && conosciute >= 20 && sue / conosciute >= 0.6 ? station : null, conosciute, sue };
}

/** Una lettera sbagliata, in più, in meno, o due vicine scambiate: l'errore di chi scrive a mano. */
export function unErrore(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length !== b.length) { const [corta, lunga] = a.length < b.length ? [a, b] : [b, a]; return [...lunga].some((_, i) => lunga.slice(0, i) + lunga.slice(i + 1) === corta); }
  const d = [...a].flatMap((c, i) => (c === b[i] ? [] : [i]));
  return d.length === 1 || (d.length === 2 && d[1] === d[0] + 1 && a[d[0]] === b[d[1]] && a[d[1]] === b[d[0]]);
}
const giorniTra = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;
/**
 * Gli errori di scrittura (titolare 30/12/2026: «controlla gli errori di battitura, maiuscole, spazi, strafalcioni»). Spazi,
 * trattini e minuscole li toglie già il lettore. Qui:
 * - una tessera che il sito non conosce prende quella con un solo errore di differenza, se è una sola;
 * - una targa che non è in flotta prende quella con un solo errore **solo se i km sono in fila** con i giri di quel furgone
 *   (al massimo 300 km al giorno): due targhe simili possono essere due furgoni veri. Senza prove resta com'è.
 */
export function correggiGiri(giri: GiroGiornale[], noti: { pan: string[]; targhe: string[] }): { giri: GiroGiornale[]; pan: number; targhe: number } {
  const pan = new Set(noti.pan.map((p) => p.trim())), targhe = new Set(noti.targhe.map((t) => t.replace(/[^A-Za-z0-9]/g, "").toUpperCase()));
  const suoi = new Map<string, GiroGiornale[]>();
  for (const g of giri) suoi.set(g.targa, [...(suoi.get(g.targa) ?? []), g]);
  const giustoPan = new Map<string, string>(), giustaTarga = new Map<string, string>();
  for (const p of new Set(giri.map((g) => g.pan))) if (p && !pan.has(p)) {
    const v = [...pan].filter((x) => unErrore(p, x));
    giustoPan.set(p, v.length === 1 ? v[0] : p.length >= 16 && p.length <= 19 ? p : "");
  }
  for (const [t, righe] of suoi) if (!targhe.has(t)) {
    const conKm = righe.filter((g) => g.kmDa);
    const v = [...suoi.keys()].filter((x) => targhe.has(x) && unErrore(t, x)).filter((x) => {
      const altri = suoi.get(x)!.filter((g) => g.kmDa);
      // con i tre giri più vicini nel tempo: uno solo può avere i km scritti male anche lui
      const tornano = conKm.filter((g) => [...altri].sort((y, z) => giorniTra(y.giorno, g.giorno) - giorniTra(z.giorno, g.giorno)).slice(0, 3).some((y) => Math.abs(y.kmDa! - g.kmDa!) <= 300 * (giorniTra(y.giorno, g.giorno) + 1)));
      return conKm.length > 0 && tornano.length * 2 > conKm.length;
    });
    if (v.length === 1) giustaTarga.set(t, v[0]);
  }
  let np = 0, nt = 0;
  return { giri: giri.map((g) => {
    const p = giustoPan.get(g.pan) ?? g.pan, t = giustaTarga.get(g.targa) ?? g.targa;
    if (p !== g.pan && p) np++;
    if (t !== g.targa) nt++;
    return p === g.pan && t === g.targa ? g : { ...g, pan: p, targa: t };
  }), pan: np, targhe: nt };
}
