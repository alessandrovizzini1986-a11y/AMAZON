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
/** Il PAN: da 16 a 19 cifre scritte come testo. Scritto come numero ha perso le ultime cifre: «rovinato». */
export function panDi(c: Cella): { pan: string; rovinato: boolean } {
  if (typeof c === "number") return { pan: "", rovinato: c > 1e15 };
  const s = String(c ?? "").replace(/\D/g, "");
  return { pan: s.length >= 16 && s.length <= 19 ? s : "", rovinato: false };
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
      const targa = String(r[col.targa] ?? "").replace(/\s/g, "").toUpperCase();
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
