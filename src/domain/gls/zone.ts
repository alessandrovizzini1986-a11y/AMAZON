/**
 * Le zone di GLS a Castel Maggiore (titolare 30/12/2026: «chi ci va spesso, chi è il titolare, chi è jolly, che mezzo, come va la
 * resa»). La zona è quella scritta nel log giornaliero; chi guidava, pure. Nessun file dice chi è il titolare: è una proposta del
 * sito, che una persona può correggere (e vince lei). Regole pure: niente database, niente nomi.
 */

/** Un codice di zona è una lettera e un numero («B6»). «VOLUME», «RITIRI», «AFFIANCAMENTO» nel log non sono zone. Due zone nella stessa cella («C1\B6») valgono tutte e due. */
export function codiciZona(testo: string | null | undefined): string[] {
  return [...new Set((testo ?? "").toUpperCase().split(/[\\/+,;]/).map((x) => x.replace(/[^A-Z0-9]/g, "")).filter((x) => /^[A-Z]\d$/.test(x)))].sort();
}
/** Una lettura del log: chi è uscito, quel giorno, e in quali zone. `chi` null = nel log manca il nome o non si riconosce. */
export type UscitaZona = { data: string; pda: number; chi: string | null; zone: readonly string[] };

export type Soglie = { /** % delle giornate della zona */ titolare: number; sostituto: number; /** % massima delle sue giornate nella stessa zona */ jolly: number };
export const SOGLIE: Soglie = { titolare: 50, sostituto: 15, jolly: 40 };
export const MIN_GIORNATE_RUOLO = 10, MIN_ZONE_JOLLY = 4;
/** Nella correzione a mano: «questa zona non ha un titolare». */
export const NESSUNO = "-";

export type Presenza = { chi: string; giorni: number; /** sulle giornate in cui la zona è uscita */ quota: number; ultima: string };
export type Titolare = { chi: string; fonte: "calcolato" | "deciso" };
export type ZonaChi = { codice: string; /** giorni in cui la zona è uscita */ giorni: number; /** chi ci è andato, da chi ci va di più */ presenze: Presenza[]; titolare: Titolare | null; sostituto: string | null; /** una persona ha scritto che non ce n'è uno */ decisoNessuno: boolean };

const quanti = (m: Map<string, Set<string>>, k: string, d: string) => { const s = m.get(k); if (s) s.add(d); else m.set(k, new Set([d])); };
const ultimo = (s: ReadonlySet<string>) => [...s].reduce((a, b) => (a > b ? a : b));

/** Chi va in ogni zona. Un giorno conta una volta sola, anche con due palmari; se nella zona escono in due, conta per tutti e due. */
export function chiNelleZone(uscite: readonly UscitaZona[], soglie: Soglie, decisi: ReadonlyMap<string, string>): ZonaChi[] {
  const giorni = new Map<string, Set<string>>(), persone = new Map<string, Map<string, Set<string>>>();
  for (const u of uscite) for (const z of u.zone) { quanti(giorni, z, u.data); if (!persone.has(z)) persone.set(z, new Map()); if (u.chi) quanti(persone.get(z)!, u.chi, u.data); }
  return [...giorni].map(([codice, g]) => {
    const presenze = [...persone.get(codice)!].map(([chi, d]) => ({ chi, giorni: d.size, quota: d.size / g.size, ultima: ultimo(d) })).sort((a, b) => b.giorni - a.giorni || b.ultima.localeCompare(a.ultima) || a.chi.localeCompare(b.chi));
    const deciso = decisi.get(codice) ?? null, primo = presenze[0];
    const titolare: Titolare | null = deciso ? (deciso === NESSUNO ? null : { chi: deciso, fonte: "deciso" }) : primo && primo.giorni >= MIN_GIORNATE_RUOLO && primo.quota * 100 >= soglie.titolare - 1e-9 ? { chi: primo.chi, fonte: "calcolato" } : null;
    const altro = titolare ? presenze.find((p) => p.chi !== titolare.chi) : null;
    return { codice, giorni: g.size, presenze, titolare, sostituto: altro && altro.quota * 100 >= soglie.sostituto - 1e-9 ? altro.chi : null, decisoNessuno: deciso === NESSUNO };
  }).sort((a, b) => a.codice.localeCompare(b.codice));
}

export type Ruolo = "titolare" | "jolly" | "nuovo" | "poche" | "senzaZona";
export const NOME_RUOLO_GLS: Record<Ruolo, string> = { titolare: "Titolare", jolly: "Jolly", nuovo: "Poche giornate", poche: "Va in poche zone", senzaZona: "Solo giri senza zona" };
export type PersonaZone = { chi: string; giornate: number; /** le zone in cui è andato, dalla più frequente */ zone: { codice: string; giorni: number }[]; ruolo: Ruolo; fonte: "calcolato" | "deciso"; titolareDi: string[] };

/** Il ruolo di ogni autista. Chi è titolare di una zona non è un jolly, a meno che non lo abbia scritto una persona. */
export function ruoliPersone(uscite: readonly UscitaZona[], zone: readonly ZonaChi[], soglie: Soglie, decisi: ReadonlyMap<string, boolean>): PersonaZone[] {
  const tutte = new Map<string, Set<string>>(), per = new Map<string, Map<string, Set<string>>>();
  for (const u of uscite) if (u.chi) { quanti(tutte, u.chi, u.data); if (!per.has(u.chi)) per.set(u.chi, new Map()); for (const z of u.zone) quanti(per.get(u.chi)!, z, u.data); }
  return [...tutte].map(([chi, d]) => {
    const z = [...per.get(chi)!].map(([codice, g]) => ({ codice, giorni: g.size })).sort((a, b) => b.giorni - a.giorni || a.codice.localeCompare(b.codice)), titolareDi = zone.filter((x) => x.titolare?.chi === chi).map((x) => x.codice), mano = decisi.get(chi);
    const jolly = z.length >= MIN_ZONE_JOLLY && (z[0].giorni / d.size) * 100 <= soglie.jolly + 1e-9;
    const calcolato: Ruolo = titolareDi.length ? "titolare" : d.size < MIN_GIORNATE_RUOLO ? "nuovo" : jolly ? "jolly" : z.length ? "poche" : "senzaZona";
    const ruolo: Ruolo = mano === true ? "jolly" : mano === false && calcolato === "jolly" ? "poche" : calcolato;
    return { chi, giornate: d.size, zone: z, ruolo, fonte: mano === undefined ? "calcolato" as const : "deciso" as const, titolareDi };
  }).sort((a, b) => b.giornate - a.giornate || a.chi.localeCompare(b.chi));
}

/** «B6 Funo»; senza nome solo il codice. */
export const zonaScritta = (codice: string, nome: string | null) => (nome ? `${codice} ${nome}` : codice);
export const indirizzoZona = (codice: string) => `/gls/zone/${codice}`;
export const zonaDaIndirizzo = (x: string): string | null => { const c = codiciZona(x); return c.length === 1 && c[0] === x.toUpperCase() ? c[0] : null; };
export const NOME_ZONA_MAX = 40;
/** Il nome scritto a mano: spazi tolti, vuoto = torna quello calcolato. */
export const nomeZonaPulito = (x: string): string | null => x.replace(/\s+/g, " ").trim().slice(0, NOME_ZONA_MAX) || null;
