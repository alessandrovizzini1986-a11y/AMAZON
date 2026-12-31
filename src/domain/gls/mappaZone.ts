/**
 * La mappa delle zone di GLS (titolare 30/12/2026: «mi aspettavo di vedere una mappa delle zone nel sito»; «si dovrebbe aggiornare
 * ogni giorno a ogni giro»). Nessun file di GLS dice i confini: il sito li disegna da dove si consegna, letto dai giri di Bettermile, e
 * dalla zona scritta nel log. Il terreno è diviso in esagoni di circa 260 metri (le zone del centro sono piccole), e ognuno va alla
 * zona che ci va più spesso. Prima si usava il GPS dei furgoni, che ne vedeva meno della metà. Regole pure: niente database, niente persone.
 */
export type Cella = { q: number; r: number };
export type Punto = [lat: number, lon: number];

const RAGGIO = 150, KX = 111_320 * Math.cos((44.5 * Math.PI) / 180), KY = 110_950, W = Math.sqrt(3) * RAGGIO, LAT0 = 44, LON0 = 11;
const metri = (a: Punto, b: Punto) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);

export function cellaDi([lat, lon]: Punto): Cella {
  const x = (lon - LON0) * KX, y = (lat - LAT0) * KY, r = ((2 / 3) * y) / RAGGIO, q = x / W - r / 2, s = -q - r;
  let Q = Math.round(q), R = Math.round(r); const S = Math.round(s), dq = Math.abs(Q - q), dr = Math.abs(R - r), ds = Math.abs(S - s);
  if (dq > dr && dq > ds) Q = -R - S; else if (dr > ds) R = -Q - S;
  return { q: Q + 0, r: R + 0 };
}
export const vertici = ({ q, r }: Cella): Punto[] => { const x = W * (q + r / 2), y = 1.5 * RAGGIO * r; return [0, 1, 2, 3, 4, 5].map((i) => { const t = (Math.PI / 180) * (60 * i + 30); return [LAT0 + (y + RAGGIO * Math.sin(t)) / KY, LON0 + (x + RAGGIO * Math.cos(t)) / KX]; }); };
const vicine = ({ q, r }: Cella): Cella[] => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ q: q + a, r: r + b }));

/** Una fermata con almeno una consegna: quante, quante a privati, quante con l'esito scritto, quante tornate indietro. */
export type FermataConsegna = { pda: number; lat: number; lon: number; consegne: number; privati: number; esiti: number; tornate: number };
export type EsagonoGiorno = Cella & { zona: string; fermate: number; consegne: number; privati: number; esiti: number; tornate: number };
/**
 * Un palmare che quel giorno ha lasciato senza esito più di una consegna su dieci non le segna: i suoi esiti non contano (le consegne sì).
 * Così i pacchi tornati di Bettermile vanno zona per zona come quelli dei mandati (dicembre 2026: 7,0 su 100 contro 7,4, le stesse zone in testa).
 */
export const SENZA_ESITO = 0.1;
/** I giri di un giorno → gli esagoni di ogni zona. Vale solo un palmare che quel giorno, nel log, aveva una zona sola. */
export function esagoniDelGiorno(fermate: readonly FermataConsegna[], zone: ReadonlyMap<number, ReadonlySet<string>>): EsagonoGiorno[] {
  const out = new Map<string, EsagonoGiorno>(), segna = new Map<number, [consegne: number, esiti: number]>();
  for (const f of fermate) { const s = segna.get(f.pda) ?? [0, 0]; s[0] += f.consegne; s[1] += f.esiti; segna.set(f.pda, s); }
  for (const f of fermate) {
    const z = zone.get(f.pda);
    if (z?.size !== 1) continue;
    const zona = [...z][0], c = cellaDi([f.lat, f.lon]), k = `${zona}|${c.q}|${c.r}`, [tutte, scritte] = segna.get(f.pda)!, vale = scritte >= tutte * (1 - SENZA_ESITO);
    const x = out.get(k) ?? { ...c, zona, fermate: 0, consegne: 0, privati: 0, esiti: 0, tornate: 0 };
    x.fermate++; x.consegne += f.consegne; x.privati += f.privati; if (vale) { x.esiti += f.esiti; x.tornate += f.tornate; }
    out.set(k, x);
  }
  return [...out.values()];
}

// ───────────────────────── dalle celle alle zone ─────────────────────────

export type RigaCella = Cella & { zona: string; /** giorni in cui chi aveva quella zona ci ha consegnato */ giorni: number };
/** Sotto questi giorni visti una zona non si disegna: sarebbe il giro di un giorno, non una zona. */
export const MIN_GIORNI_MAPPA = 5;
const chiave = (c: Cella) => `${c.q},${c.r}`;
export type ZonaDisegnata = { codice: string; /** i contorni, uno per ogni pezzo o buco */ anelli: Punto[][]; /** dove scrivere il codice */ centro: Punto; esagoni: number; giorni: number };

/**
 * Ogni esagono va alla zona che ci va nella quota più alta dei suoi giorni (così una zona che esce più giorni non si prende il posto
 * delle altre). Servono almeno due giorni diversi. Poi si riempiono i buchi, si tolgono i pezzetti isolati e si allarga un po', perché tra una sosta e l'altra il terreno è di qualcuno.
 */
export function disegnaZone(righe: readonly RigaCella[], giorniZona: ReadonlyMap<string, number>): ZonaDisegnata[] {
  const meglio = new Map<string, { c: Cella; zona: string; quota: number }>();
  for (const x of [...righe].sort((a, b) => a.zona.localeCompare(b.zona))) {
    const g = giorniZona.get(x.zona) ?? 0;
    if (g < MIN_GIORNI_MAPPA || x.giorni < 2) continue;
    const k = chiave(x), quota = x.giorni / g, p = meglio.get(k);
    if (!p || quota > p.quota) meglio.set(k, { c: { q: x.q, r: x.r }, zona: x.zona, quota });
  }
  const cuore = cuori(righe);
  for (const [k, v] of meglio) { const h = cuore.get(v.zona)!; if (metri(mezzoDi(v.c), h.punto) > h.oltre) meglio.delete(k); }
  let mappa = new Map([...meglio].map(([k, v]) => [k, { c: v.c, zona: v.zona }]));
  const primo = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  for (let giro = 0; giro < 2; giro++) {
    const nuova = new Map(mappa), guarda = new Map<string, Cella>();
    for (const { c } of mappa.values()) for (const v of [c, ...vicine(c)]) guarda.set(chiave(v), v);
    for (const [k, c] of guarda) {
      const n = new Map<string, number>();
      for (const v of vicine(c)) { const z = mappa.get(chiave(v))?.zona; if (z) n.set(z, (n.get(z) ?? 0) + 1); }
      const qui = mappa.get(k), p = primo(n), tot = [...n.values()].reduce((a, b) => a + b, 0);
      if (!qui) { if (p && tot >= 4) nuova.set(k, { c, zona: p[0] }); }
      else if (!n.has(qui.zona) && p && p[1] >= 2) nuova.set(k, { c, zona: p[0] });
    }
    mappa = nuova;
  }
  assorbi(mappa);
  // tra una sosta e l'altra il terreno è della zona più vicina: quattro esagoni (circa un chilometro) in ogni direzione
  for (let giro = 0; giro < ALLARGA; giro++) {
    const nuovi = new Map<string, { c: Cella; n: Map<string, number> }>();
    for (const { c, zona } of mappa.values()) for (const v of vicine(c)) { const k = chiave(v); if (mappa.has(k)) continue; const x = nuovi.get(k) ?? { c: v, n: new Map<string, number>() }; x.n.set(zona, (x.n.get(zona) ?? 0) + 1); nuovi.set(k, x); }
    for (const [k, x] of nuovi) mappa.set(k, { c: x.c, zona: primo(x.n)[0] });
  }
  const per = new Map<string, Cella[]>();
  for (const { c, zona } of mappa.values()) per.set(zona, [...(per.get(zona) ?? []), c]);
  return [...per].sort(([a], [b]) => a.localeCompare(b)).map(([codice, celle]) => ({ codice, anelli: contorno(celle), centro: centroDi(celle, cuore.get(codice)!.punto), esagoni: celle.length, giorni: giorniZona.get(codice) ?? 0 }));
}
const ALLARGA = 4, PEZZETTO = 8;
/** I pezzi attaccati di un insieme di esagoni, dal più grande. */
function pezzi(celle: readonly Cella[]): Cella[][] {
  const resto = new Map(celle.map((c) => [chiave(c), c])), out: Cella[][] = [];
  while (resto.size) {
    const pezzo: Cella[] = [], coda = [resto.values().next().value!]; resto.delete(chiave(coda[0]));
    while (coda.length) { const c = coda.pop()!; pezzo.push(c); for (const v of vicine(c)) if (resto.delete(chiave(v))) coda.push(v); }
    out.push(pezzo);
  }
  return out.sort((a, b) => b.length - a.length);
}
/** Un pezzetto staccato (otto esagoni o meno) in mezzo a un'altra zona è un passaggio, non un confine: prende la zona che lo tocca di più. */
function assorbi(mappa: Map<string, { c: Cella; zona: string }>) {
  const per = new Map<string, Cella[]>();
  for (const { c, zona } of mappa.values()) per.set(zona, [...(per.get(zona) ?? []), c]);
  for (const [zona, celle] of per) for (const pezzo of pezzi(celle).slice(1)) {
    if (pezzo.length > PEZZETTO) continue;
    const n = new Map<string, number>();
    for (const c of pezzo) for (const v of vicine(c)) { const z = mappa.get(chiave(v))?.zona; if (z && z !== zona) n.set(z, (n.get(z) ?? 0) + 1); }
    const p = [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    if (p) for (const c of pezzo) mappa.set(chiave(c), { c, zona: p[0] });
  }
}
const mezzoDi = (c: Cella): Punto => [LAT0 + (1.5 * RAGGIO * c.r) / KY, LON0 + (W * (c.q + c.r / 2)) / KX];
/** Il valore di mezzo, contando ogni esagono per i suoi giorni. */
const pesata = (xs: [v: number, peso: number][]) => { const o = xs.sort((a, b) => a[0] - b[0]), tot = o.reduce((s, x) => s + x[1], 0); let n = 0; return (o.find((x) => (n += x[1]) >= tot / 2) ?? o[0])[0]; };
/**
 * Dove sta davvero una zona, e oltre quale distanza una consegna è un indirizzo sbagliato: lo stesso cliente messo dal portale in un'altra
 * città torna ogni giorno, e senza questo una zona del centro finiva disegnata in campagna. Tre volte la distanza solita, almeno 3 km.
 */
function cuori(righe: readonly RigaCella[]): Map<string, { punto: Punto; oltre: number }> {
  const per = new Map<string, RigaCella[]>();
  for (const x of righe) { const l = per.get(x.zona); if (l) l.push(x); else per.set(x.zona, [x]); }
  return new Map([...per].map(([z, l]) => {
    const punto: Punto = [pesata(l.map((x) => [mezzoDi(x)[0], x.giorni])), pesata(l.map((x) => [mezzoDi(x)[1], x.giorni]))];
    return [z, { punto, oltre: Math.max(3000, 3 * pesata(l.map((x) => [metri(mezzoDi(x), punto), x.giorni]))) }];
  }));
}
/** Dove scrivere il codice: l'esagono della zona più vicino al suo punto di mezzo, mai fuori dalla zona. */
const centroDi = (celle: readonly Cella[], punto: Punto): Punto => celle.map(mezzoDi).sort((a, b) => metri(a, punto) - metri(b, punto))[0];
/** I lati che stanno su un esagono solo, messi in fila. */
export function contorno(celle: readonly Cella[]): Punto[][] {
  const k = (p: Punto) => `${p[0].toFixed(5)},${p[1].toFixed(5)}`, lati = new Map<string, [Punto, Punto]>();
  for (const c of celle) { const v = vertici(c); v.forEach((p, i) => { const n = v[(i + 1) % 6], dietro = `${k(n)}>${k(p)}`; if (!lati.delete(dietro)) lati.set(`${k(p)}>${k(n)}`, [p, n]); }); }
  const da = new Map<string, Punto[]>(), anelli: Punto[][] = [];
  for (const [a, b] of lati.values()) da.set(k(a), [...(da.get(k(a)) ?? []), b]);
  for (const [inizio, lista] of da) while (lista.length) {
    const giro: Punto[] = []; let qui = inizio;
    for (let n = da.get(qui)?.pop(); n; n = da.get(qui)?.pop()) { giro.push([Number(n[0].toFixed(5)), Number(n[1].toFixed(5))]); qui = k(n); }
    if (giro.length > 2) anelli.push(giro);
  }
  return anelli;
}

// ───────────────────────── dentro una zona ─────────────────────────

/** Le somme di un esagono nel periodo, in forma corta per il browser. */
export type Somme = [q: number, r: number, consegne: number, privati: number, esiti: number, tornate: number];
export type RigaEsiti = RigaCella & { consegne: number | null; privati: number | null; esiti: number | null; tornate: number | null };
/** Gli esagoni di ogni zona, tolti gli indirizzi messi dal portale in un'altra città. Un giorno senza conteggi non è zero: resta fuori. */
export function sommeZone(righe: readonly RigaEsiti[]): Map<string, Somme[]> {
  const cuore = cuori(righe), out = new Map<string, Somme[]>();
  for (const x of righe) {
    const h = cuore.get(x.zona)!;
    if (!x.consegne || metri(mezzoDi(x), h.punto) > h.oltre) continue;
    const l = out.get(x.zona) ?? []; l.push([x.q, x.r, x.consegne, x.privati ?? 0, x.esiti ?? 0, x.tornate ?? 0]); out.set(x.zona, l);
  }
  return out;
}

/** Consegne in un giorno di uscita: da qui in su il colore sale. */
export const PER_GIORNO = [0.5, 1.5, 4] as const;
/** Sotto cinque consegne di un punto non si dice niente: in campagna potrebbe essere una casa sola. */
export const MIN_PUNTO = 5;
/**
 * «Qui si torna indietro spesso»: contando un esagono con i sei intorno, almeno 30 esiti, 6 pacchi tornati e 1,6 volte la media
 * della zona; e da solo almeno 1,3 volte. Un posto con meno di 5 ritorni su 100 della zona non si segna.
 * Misurato su dicembre 2026 (20 divisioni a caso dei giorni): 68 punti così su 100 restano sopra la media negli altri giorni, presi a caso 41.
 */
export const SPESSO = { esiti: 30, tornate: 6, volte: 1.6, daSolo: 1.3, parte: 0.05 } as const;
export type Clienti = "privati" | "misti" | "aziende" | "pochi";
export type Ritorni = "spesso" | "normali" | "pochi";
export type EsagonoLetto = { c: Cella; consegne: number; alGiorno: number; quanti: 0 | 1 | 2 | 3; clienti: Clienti; privati: number; ritorni: Ritorni; esiti: number; tornate: number };
export type DentroZona = { esagoni: EsagonoLetto[]; consegne: number; /** quanti esagoni bastano per metà delle consegne */ meta: number; /** quota a privati */ privati: number | null; /** quota tornata; null = nessun esito */ tornano: number | null; /** i posti dove si torna indietro spesso, con la loro quota di consegne e di ritorni */ spesso: { posti: number; consegne: number; tornate: number } };

export function dentroZona(somme: readonly Somme[], giorni: number): DentroZona {
  const di = new Map(somme.map((x) => [chiave({ q: x[0], r: x[1] }), x])), tot = (i: 2 | 3 | 4 | 5) => somme.reduce((s, x) => s + x[i], 0), consegne = tot(2), esiti = tot(4), tornate = tot(5), media = esiti ? tornate / esiti : null;
  const esagoni = somme.map(([q, r, n, p, e, t]): EsagonoLetto => {
    const c = { q, r }, qui = [c, ...vicine(c)].flatMap((v) => { const y = di.get(chiave(v)); return y ? [y] : []; }), E = qui.reduce((s, x) => s + x[4], 0), T = qui.reduce((s, x) => s + x[5], 0), alGiorno = giorni ? n / giorni : 0;
    return {
      c, consegne: n, alGiorno, quanti: PER_GIORNO.filter((x) => alGiorno >= x).length as 0 | 1 | 2 | 3, privati: p, clienti: n < MIN_PUNTO ? "pochi" : p >= n * (2 / 3) ? "privati" : p <= n / 3 ? "aziende" : "misti", esiti: e, tornate: t,
      ritorni: media === null || E < SPESSO.esiti ? "pochi" : T >= SPESSO.tornate && T / E >= media * SPESSO.volte && e > 0 && t / e >= media * SPESSO.daSolo ? "spesso" : "normali",
    };
  });
  // un posto con pochi dei ritorni della zona non è una notizia, anche se lì si torna indietro spesso
  const per = new Map(esagoni.map((x) => [chiave(x.c), x])), posti = pezzi(esagoni.filter((x) => x.ritorni === "spesso").map((x) => x.c)).filter((l) => { const suoi = l.map((c) => per.get(chiave(c))!), conta = suoi.reduce((s, x) => s + x.tornate, 0) >= tornate * SPESSO.parte; if (!conta) for (const x of suoi) x.ritorni = "normali"; return conta; });
  const caldi = esagoni.filter((x) => x.ritorni === "spesso"), quota = (f: (x: EsagonoLetto) => number, su: number) => (su ? caldi.reduce((s, x) => s + f(x), 0) / su : 0);
  let meta = 0, n = 0;
  for (const x of [...esagoni].sort((a, b) => b.consegne - a.consegne)) { if (n >= consegne / 2) break; n += x.consegne; meta++; }
  return { esagoni, consegne, meta, privati: consegne ? tot(3) / consegne : null, tornano: media, spesso: { posti: posti.length, consegne: quota((x) => x.esiti, esiti), tornate: quota((x) => x.tornate, tornate) } };
}
