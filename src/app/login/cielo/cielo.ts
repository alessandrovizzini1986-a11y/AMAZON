/**
 * Il cielo vero della pagina di accesso (docs/ux-guida/PROMPT_meteo_login.md, «Cielo»): posizione del sole e della luna,
 * fase della luna, periodo del giorno (alba, giorno, tramonto, notte) ed eclissi. Calcolato sul posto, senza rete:
 * formule di SunCalc (V. Agafonkin, da «Astronomical Algorithms» di J. Meeus), precise a qualche minuto.
 * Vale tutto l'anno, anche nel periodo della neve delle feste.
 */
const rad = Math.PI / 180, giornoMs = 864e5, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397;
const giorni = (d: Date) => d.valueOf() / giornoMs - 0.5 + J1970 - J2000;
const ascensioneRetta = (l: number, b: number) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
const declinazione = (l: number, b: number) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const azimut = (H: number, phi: number, dec: number) => Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
const altezza = (H: number, phi: number, dec: number) => Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
const tempoSiderale = (d: number, lw: number) => rad * (280.16 + 360.9856235 * d) - lw;
const anomaliaSole = (d: number) => rad * (357.5291 + 0.98560028 * d);
function longitudineEclittica(M: number) {
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  return M + C + rad * 102.9372 + Math.PI;
}
function coordSole(d: number) { const L = longitudineEclittica(anomaliaSole(d)); return { dec: declinazione(L, 0), ra: ascensioneRetta(L, 0) }; }
function coordLuna(d: number) {
  const L = rad * (218.316 + 13.176396 * d), M = rad * (134.963 + 13.064993 * d), F = rad * (93.272 + 13.22935 * d);
  const l = L + rad * 6.289 * Math.sin(M), b = rad * 5.128 * Math.sin(F), dist = 385001 - 20905 * Math.cos(M);
  return { ra: ascensioneRetta(l, b), dec: declinazione(l, b), dist };
}

export type Posizione = { altezza: number; azimut: number }; // gradi; azimut da sud, positivo verso ovest
export function sole(d: Date, lat: number, lon: number): Posizione {
  const lw = rad * -lon, phi = rad * lat, n = giorni(d), c = coordSole(n), H = tempoSiderale(n, lw) - c.ra;
  return { altezza: altezza(H, phi, c.dec) / rad, azimut: azimut(H, phi, c.dec) / rad };
}
export function luna(d: Date, lat: number, lon: number): Posizione {
  const lw = rad * -lon, phi = rad * lat, n = giorni(d), c = coordLuna(n), H = tempoSiderale(n, lw) - c.ra;
  let h = altezza(H, phi, c.dec);
  h += rad * 0.017 / Math.tan(h + rad * 10.26 / (h + rad * 5.10)); // rifrazione
  return { altezza: h / rad, azimut: azimut(H, phi, c.dec) / rad };
}
/** Fase della luna: `fase` 0 = nuova, 0,25 = primo quarto, 0,5 = piena, 0,75 = ultimo quarto; `luce` = parte illuminata. */
export function faseLuna(d: Date): { fase: number; luce: number } {
  const n = giorni(d), s = coordSole(n), m = coordLuna(n), sdist = 149598000;
  const phi = Math.acos(Math.sin(s.dec) * Math.sin(m.dec) + Math.cos(s.dec) * Math.cos(m.dec) * Math.cos(s.ra - m.ra));
  const inc = Math.atan2(sdist * Math.sin(phi), m.dist - sdist * Math.cos(phi));
  const ang = Math.atan2(Math.cos(s.dec) * Math.sin(s.ra - m.ra), Math.sin(s.dec) * Math.cos(m.dec) - Math.cos(s.dec) * Math.sin(m.dec) * Math.cos(s.ra - m.ra));
  return { fase: 0.5 + (0.5 * inc * (ang < 0 ? -1 : 1)) / Math.PI, luce: (1 + Math.cos(inc)) / 2 };
}
export const NOME_FASE = (f: number) => (f < 0.03 || f > 0.97 ? "luna nuova" : f < 0.22 ? "luna crescente" : f < 0.28 ? "primo quarto" : f < 0.47 ? "gibbosa crescente" : f < 0.53 ? "luna piena" : f < 0.72 ? "gibbosa calante" : f < 0.78 ? "ultimo quarto" : "luna calante");

export type Periodo = "notte" | "alba" | "giorno" | "tramonto";
/** Periodo del giorno dall'altezza del sole: notte sotto −6° (fine del crepuscolo civile), alba e tramonto tra −6° e +6°. */
export function periodo(d: Date, lat: number, lon: number): Periodo {
  const h = sole(d, lat, lon).altezza;
  if (h < -6) return "notte";
  if (h >= 6) return "giorno";
  // mattina o sera: il sole sale o scende?
  return sole(new Date(d.valueOf() + 10 * 60_000), lat, lon).altezza > h ? "alba" : "tramonto";
}

/**
 * Eclissi visibili (almeno in parte) dall'Italia, con la finestra in ora universale in cui si vedono. Elenco dalla NASA
 * (Espenak) e dalle guide italiane, letto il 10/12/2026: orari arrotondati, da ricontrollare vicino alla data.
 */
export type Eclissi = { tipo: "sole" | "luna"; da: string; a: string; massimo: string; copertura: number; nome: string };
export const ECLISSI: Eclissi[] = [
  { tipo: "sole", da: "2026-08-12T17:30Z", a: "2026-08-12T19:30Z", massimo: "2026-08-12T18:30Z", copertura: 0.85, nome: "eclissi parziale di sole" },
  { tipo: "luna", da: "2026-08-28T02:30Z", a: "2026-08-28T06:00Z", massimo: "2026-08-28T04:13Z", copertura: 0.93, nome: "eclissi parziale di luna" },
  { tipo: "luna", da: "2027-02-20T21:15Z", a: "2027-02-21T01:10Z", massimo: "2027-02-20T23:13Z", copertura: 0.3, nome: "eclissi di luna di penombra" },
  { tipo: "sole", da: "2027-08-02T08:45Z", a: "2027-08-02T11:30Z", massimo: "2027-08-02T10:07Z", copertura: 0.9, nome: "eclissi parziale di sole" },
  { tipo: "sole", da: "2028-01-26T14:45Z", a: "2028-01-26T16:45Z", massimo: "2028-01-26T15:40Z", copertura: 0.5, nome: "eclissi parziale di sole" },
  { tipo: "luna", da: "2028-12-31T15:00Z", a: "2028-12-31T18:45Z", massimo: "2028-12-31T16:52Z", copertura: 1, nome: "eclissi totale di luna" },
  { tipo: "sole", da: "2029-06-12T03:30Z", a: "2029-06-12T05:00Z", massimo: "2029-06-12T04:05Z", copertura: 0.2, nome: "eclissi parziale di sole" },
  { tipo: "luna", da: "2029-06-26T01:30Z", a: "2029-06-26T05:15Z", massimo: "2029-06-26T03:22Z", copertura: 1, nome: "eclissi totale di luna" },
  { tipo: "luna", da: "2029-12-20T20:30Z", a: "2029-12-21T01:00Z", massimo: "2029-12-20T22:42Z", copertura: 1, nome: "eclissi totale di luna" },
  { tipo: "sole", da: "2030-06-01T05:15Z", a: "2030-06-01T07:45Z", massimo: "2030-06-01T06:28Z", copertura: 0.6, nome: "eclissi parziale di sole" },
];
/** L'eclissi in corso adesso, con quanto è coperto (0 all'inizio e alla fine, `copertura` al massimo). */
export function eclissiAdesso(d: Date, elenco = ECLISSI): (Eclissi & { ora: number }) | null {
  const t = d.valueOf();
  for (const x of elenco) {
    const da = Date.parse(x.da), a = Date.parse(x.a), max = Date.parse(x.massimo);
    if (t < da || t > a) continue;
    const k = t <= max ? (t - da) / (max - da) : (a - t) / (a - max);
    return { ...x, ora: Math.max(0, Math.min(1, k)) * x.copertura };
  }
  return null;
}
/** L'eclissi di oggi (anche se non è ancora iniziata o è finita), per dirlo prima. */
export const eclissiDiOggi = (d: Date, elenco = ECLISSI) => elenco.find((x) => x.da.slice(0, 10) === d.toISOString().slice(0, 10) || x.a.slice(0, 10) === d.toISOString().slice(0, 10)) ?? null;

/**
 * Prove: ?cielo=alba|giorno|tramonto|notte (la prima ora di oggi in quel periodo), ?ora=HH:MM, ?luna=nuova|crescente|
 * primo|piena|ultimo|calante, ?eclissi=sole|luna (eclissi al massimo, adesso).
 */
export function oraDiProva(q: URLSearchParams, oggi: Date, lat: number, lon: number): Date | null {
  const o = /^(\d{1,2}):(\d{2})$/.exec(q.get("ora") ?? "");
  if (o) { const d = new Date(oggi); d.setHours(Number(o[1]), Number(o[2]), 0, 0); return d; }
  const c = q.get("cielo");
  if (c === "alba" || c === "giorno" || c === "tramonto" || c === "notte") {
    const d = new Date(oggi); d.setHours(0, 0, 0, 0);
    // il centro del periodo: giorno a mezzogiorno, notte alle 23, alba e tramonto a metà della loro mezz'ora circa
    const trovati: Date[] = [];
    for (let m = 0; m < 24 * 60; m += 5) { const x = new Date(d.valueOf() + m * 60_000); if (periodo(x, lat, lon) === c) trovati.push(x); }
    if (c === "notte") return trovati.find((x) => x.getHours() >= 22) ?? trovati[0] ?? null;
    return trovati[Math.floor(trovati.length / 2)] ?? null;
  }
  return null;
}
export const FASI_PROVA: Record<string, number> = { nuova: 0, crescente: 0.15, primo: 0.25, piena: 0.5, ultimo: 0.75, calante: 0.85 };
