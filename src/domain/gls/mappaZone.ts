/**
 * La mappa delle zone di GLS (titolare 30/12/2026: «mi aspettavo di vedere una mappa delle zone nel sito»). Nessun file di GLS dice
 * i confini: il sito li disegna da dove si fermano i furgoni mandati in quella zona. Il terreno è diviso in esagoni di circa 600
 * metri, e ognuno va alla zona che ci si ferma più spesso. Regole pure: niente database, niente targhe, niente persone.
 */
export type Cella = { q: number; r: number };
export type PuntoVia = [civico: number | null, lat: number, lon: number];
export type Punto = [lat: number, lon: number];

const RAGGIO = 350, KX = 111_320 * Math.cos((44.5 * Math.PI) / 180), KY = 110_950, W = Math.sqrt(3) * RAGGIO, LAT0 = 44, LON0 = 11;
const metri = (a: Punto, b: Punto) => Math.hypot((a[0] - b[0]) * KY, (a[1] - b[1]) * KX);

export function cellaDi([lat, lon]: Punto): Cella {
  const x = (lon - LON0) * KX, y = (lat - LAT0) * KY, r = ((2 / 3) * y) / RAGGIO, q = x / W - r / 2, s = -q - r;
  let Q = Math.round(q), R = Math.round(r); const S = Math.round(s), dq = Math.abs(Q - q), dr = Math.abs(R - r), ds = Math.abs(S - s);
  if (dq > dr && dq > ds) Q = -R - S; else if (dr > ds) R = -Q - S;
  return { q: Q + 0, r: R + 0 };
}
const vertici = ({ q, r }: Cella): Punto[] => { const x = W * (q + r / 2), y = 1.5 * RAGGIO * r; return [0, 1, 2, 3, 4, 5].map((i) => { const t = (Math.PI / 180) * (60 * i + 30); return [LAT0 + (y + RAGGIO * Math.sin(t)) / KY, LON0 + (x + RAGGIO * Math.cos(t)) / KX]; }); };
const vicine = ({ q, r }: Cella): Cella[] => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([a, b]) => ({ q: q + a, r: r + b }));

// ───────────────────────── dall'indirizzo scritto al punto ─────────────────────────

/** «Via De' Carracci» → «VIA DE CARRACCI»: maiuscole, accenti e apostrofi non contano. */
export const chiaveVia = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/['’]/g, " ").replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
export const chiavePaese = (s: string) => `@${chiaveVia(s)}`;
/** «Via Giuseppe Brini, 32/4, Bologna, Bo, Emilia-romagna…» → via, civico e paese. Null se non comincia con una via. */
export function leggiIndirizzo(dove: string | null | undefined): { via: string; civico: number | null; paese: string } | null {
  const p = (dove ?? "").replace(/…$/, "").split(",").map((x) => x.trim()), n = /^\d+/.exec(p[1] ?? ""), paese = p[n ? 2 : 1];
  if (!p[0] || !paese || /^bo$/i.test(paese)) return null;
  return { via: chiaveVia(p[0]), civico: n ? Number(n[0]) : null, paese: chiavePaese(paese) };
}
/** Il deposito e l'autostrada non sono in nessuna zona. */
export const fuoriZona = (via: string) => via === "VIA MARINO SERENARI" || via.startsWith("AUTOSTRADA") || via.startsWith("TANGENZIALE");

const LONTANO = 9_000, VIA_CORTA = 400, CIVICO_VICINO = 20;
/**
 * Dove sta un indirizzo. Lo stesso nome di via c'è in tanti paesi: vale quello vicino al paese scritto. Con il civico si prende il
 * numero più vicino; senza, il centro della via, ma solo se è corta. Quello che non si sa resta null: non si mette a caso.
 */
export function puntoDi(a: { via: string; civico: number | null; paese: string }, vie: ReadonlyMap<string, readonly PuntoVia[]>): Punto | null {
  const paese = vie.get(a.paese)?.[0];
  if (!paese) return null;
  const qui = (vie.get(a.via) ?? []).filter((p) => metri([p[1], p[2]], [paese[1], paese[2]]) < LONTANO);
  if (!qui.length) return null;
  if (a.civico !== null) {
    const n = qui.filter((p) => p[0] !== null).sort((x, y) => Math.abs(x[0]! - a.civico!) - Math.abs(y[0]! - a.civico!))[0];
    if (n && Math.abs(n[0]! - a.civico) <= CIVICO_VICINO) return [n[1], n[2]];
  }
  const m: Punto = [qui.reduce((s, p) => s + p[1], 0) / qui.length, qui.reduce((s, p) => s + p[2], 0) / qui.length];
  return qui.every((p) => metri([p[1], p[2]], m) < VIA_CORTA) ? m : null;
}

// ───────────────────────── dalle celle alle zone ─────────────────────────

export type RigaCella = Cella & { zona: string; /** giorni in cui un furgone di quella zona ci si è fermato */ giorni: number };
/** Sotto questi giorni visti una zona non si disegna: sarebbe il giro di un giorno, non una zona. */
export const MIN_GIORNI_MAPPA = 5;
const chiave = (c: Cella) => `${c.q},${c.r}`;
export type ZonaDisegnata = { codice: string; /** i contorni, uno per ogni pezzo o buco */ anelli: Punto[][]; /** dove scrivere il codice */ centro: Punto; esagoni: number; giorni: number };

/**
 * Ogni esagono va alla zona che ci va nella quota più alta dei suoi giorni (così una zona vista di più dal GPS non si prende il posto
 * delle altre). Serve esserci fermati almeno due giorni diversi. Poi si riempiono i buchi, si tolgono i pezzetti isolati e si allarga un po', perché tra una sosta e l'altra il terreno è di qualcuno.
 */
export function disegnaZone(righe: readonly RigaCella[], giorniZona: ReadonlyMap<string, number>): ZonaDisegnata[] {
  const meglio = new Map<string, { c: Cella; zona: string; quota: number }>();
  for (const x of [...righe].sort((a, b) => a.zona.localeCompare(b.zona))) {
    const g = giorniZona.get(x.zona) ?? 0;
    if (g < MIN_GIORNI_MAPPA || x.giorni < 2) continue;
    const k = chiave(x), quota = x.giorni / g, p = meglio.get(k);
    if (!p || quota > p.quota) meglio.set(k, { c: { q: x.q, r: x.r }, zona: x.zona, quota });
  }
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
  // tra una sosta e l'altra il terreno è della zona più vicina: due esagoni (poco più di un chilometro) in ogni direzione
  for (let giro = 0; giro < ALLARGA; giro++) {
    const nuovi = new Map<string, { c: Cella; n: Map<string, number> }>();
    for (const { c, zona } of mappa.values()) for (const v of vicine(c)) { const k = chiave(v); if (mappa.has(k)) continue; const x = nuovi.get(k) ?? { c: v, n: new Map<string, number>() }; x.n.set(zona, (x.n.get(zona) ?? 0) + 1); nuovi.set(k, x); }
    for (const [k, x] of nuovi) mappa.set(k, { c: x.c, zona: primo(x.n)[0] });
  }
  const per = new Map<string, Cella[]>();
  for (const { c, zona } of mappa.values()) per.set(zona, [...(per.get(zona) ?? []), c]);
  return [...per].sort(([a], [b]) => a.localeCompare(b)).map(([codice, celle]) => ({ codice, anelli: contorno(celle), centro: centroDi(celle), esagoni: celle.length, giorni: giorniZona.get(codice) ?? 0 }));
}
const ALLARGA = 2, PEZZETTO = 3;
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
/** Un pezzetto staccato (tre esagoni o meno) in mezzo a un'altra zona è un passaggio, non un confine: prende la zona che lo tocca di più. */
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
/** Il centro dell'esagono più «dentro» al pezzo più grande: il codice non finisce mai fuori dalla sua zona. */
function centroDi(celle: readonly Cella[]): Punto {
  const grande = pezzi(celle)[0];
  const cen = grande.map((c) => { const v = vertici(c); return [v.reduce((s, p) => s + p[0], 0) / 6, v.reduce((s, p) => s + p[1], 0) / 6] as Punto; });
  const m: Punto = [cen.reduce((s, p) => s + p[0], 0) / cen.length, cen.reduce((s, p) => s + p[1], 0) / cen.length];
  return cen.sort((a, b) => metri(a, m) - metri(b, m))[0];
}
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
