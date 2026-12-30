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
const vertici = ({ q, r }: Cella): Punto[] => { const x = W * (q + r / 2), y = 1.5 * RAGGIO * r; return [0, 1, 2, 3, 4, 5].map((i) => { const t = (Math.PI / 180) * (60 * i + 30); return [LAT0 + (y + RAGGIO * Math.sin(t)) / KY, LON0 + (x + RAGGIO * Math.cos(t)) / KX]; }); };
const vicine = ({ q, r }: Cella): Cella[] => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ q: q + a, r: r + b }));

/** I giri di un giorno → gli esagoni di ogni zona. Vale solo un palmare che quel giorno, nel log, aveva una zona sola. */
export type FermataConsegna = { pda: number; lat: number; lon: number };
export function esagoniDelGiorno(fermate: readonly FermataConsegna[], zone: ReadonlyMap<number, ReadonlySet<string>>): (Cella & { zona: string; fermate: number })[] {
  const out = new Map<string, Cella & { zona: string; fermate: number }>();
  for (const f of fermate) {
    const z = zone.get(f.pda);
    if (z?.size !== 1) continue;
    const zona = [...z][0], c = cellaDi([f.lat, f.lon]), k = `${zona}|${c.q}|${c.r}`, x = out.get(k);
    if (x) x.fermate++; else out.set(k, { ...c, zona, fermate: 1 });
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
