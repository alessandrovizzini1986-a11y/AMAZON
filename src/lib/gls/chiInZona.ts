import "server-only";
import { tieniSeCompleto } from "@/lib/tieniSeCompleto";
import { versioneDati } from "@/lib/versioneDati";
import { giornoPiu, nomeScritto } from "@/domain/gls/autistiKpi";
import { DAL_PRIMA_ZONA, abilita, inElenchi, type AbilitaElenchi, type ZonaDaCoprire } from "@/domain/gls/chiInZona";
import { DAL_LOG_ZONE } from "@/domain/gls/zonaPersona";
import { personeGlsNote } from "./autisti";
import { rotteAutisti } from "./autistiKpi";
import { conZona, datiZone, usciteLog } from "./zone";

/**
 * Letture di «Chi mando in quale zona?» (regole in src/domain/gls/chiInZona.ts). Stesse rotte, zone e titolari di «Zone di GLS».
 * Contano le ultime 52 settimane, mai prima che il log scrivesse la zona.
 */
/** Uscito nelle ultime tre settimane = c'è ancora. Una zona «di tutti i giorni» è uscita almeno la metà degli ultimi 14 giorni. */
const ATTIVO = 21, ABITUALE = 14;
export type PersonaPiano = { chi: string; nome: string; /** di solito fa giri di volume o di ritiri, senza una zona */ altriGiri: boolean };
export type ZonaPiano = ZonaDaCoprire & { nome: string | null; /** esce quasi tutti i giorni */ abituale: boolean };
export type DatiChiInZona = { dal: string; al: string; abilita: AbilitaElenchi; zone: ZonaPiano[]; persone: PersonaPiano[]; /** i nomi di chi serve nominare anche se non è più uscito */ nomi: Record<string, string> };

export async function datiChiInZona(oggi: string): Promise<DatiChiInZona | null> {
  const d = await datiZone(8);
  if (!d || d.al < DAL_PRIMA_ZONA) return null;
  const al = d.al, anno = giornoPiu(al, -363), dal = anno > DAL_PRIMA_ZONA ? anno : DAL_PRIMA_ZONA, v = await versioneDati();
  const base = await tieniSeCompleto(["chi-in-zona-gls", "1", al, v], async () => {
    const [uscite, rotte, note] = await Promise.all([usciteLog(dal, al), rotteAutisti(dal, al), personeGlsNote()]);
    // chi da somministrato è diventato dipendente ha due chiavi: vale quella dell'ultima uscita, con tutta la sua storia
    const nomi = new Map(note.map((p) => [p.chiave, nomeScritto(p.nome)])), ultima = new Map<string, string>();
    for (const u of uscite) if (u.chi && nomi.has(u.chi)) ultima.set(nomi.get(u.chi)!, u.chi);
    const stessa = Object.fromEntries([...new Set(uscite.flatMap((u) => (u.chi ? [u.chi] : [])))].map((k) => [k, ultima.get(nomi.get(k) ?? "") ?? k]));
    const g = conZona(rotte, uscite).flatMap((x) => (x.chi ? [{ data: x.data, zona: x.zona, chi: stessa[x.chi], gruppo: x.gruppo, affidate: x.affidate, non: x.affidate - x.consegnate }] : []));
    return { stessa, abilita: inElenchi(abilita(g, dal > DAL_LOG_ZONE ? dal : DAL_LOG_ZONE)), nomi: Object.fromEntries(nomi), finiti: note.filter((p) => p.chiave.startsWith("SIC:") && p.al).map((p) => [p.chiave, p.al!] as [string, string]) };
  }, () => true, ["gls"]);
  const di = (k: string) => base.stessa[k] ?? k, nome = (k: string) => base.nomi[k] ?? d.nomi[k] ?? "Nome non trovato", finiti = new Map(base.finiti);
  const recenti = giornoPiu(al, 1 - ATTIVO), corti = giornoPiu(al, 1 - ABITUALE), giorni = new Set(d.base.uscite.filter((u) => u.data >= corti).map((u) => u.data)).size;
  const conta = new Map<string, { tutte: number; senza: number; ultima: string }>();
  for (const u of d.base.uscite) if (u.chi) { const k = di(u.chi), c = conta.get(k) ?? { tutte: 0, senza: 0, ultima: "" }; c.tutte++; if (!u.zone.length) c.senza++; if (u.data > c.ultima) c.ultima = u.data; conta.set(k, c); }
  const persone = [...conta].filter(([k, c]) => c.ultima >= recenti && (finiti.get(k) ?? "9999") >= oggi).map(([chi, c]) => ({ chi, nome: nome(chi), altriGiri: c.senza * 2 > c.tutte })).sort((a, b) => a.nome.localeCompare(b.nome, "it"));
  const zone = d.zone.map((z): ZonaPiano => ({
    codice: z.codice, nome: z.nome, pacchi: z.volumi.rotte ? z.volumi.affidate / z.volumi.rotte : 0, gruppo: z.gruppo, titolare: z.titolare ? di(z.titolare.chi) : null, deciso: z.titolare?.fonte === "deciso",
    abituale: new Set(d.base.uscite.filter((u) => u.data >= corti && u.zone.includes(z.codice)).map((u) => u.data)).size * 2 >= giorni,
  }));
  return { dal, al, abilita: base.abilita, zone, persone, nomi: Object.fromEntries([...new Set([...persone.map((p) => p.chi), ...zone.flatMap((z) => (z.titolare ? [z.titolare] : []))])].map((k) => [k, nome(k)])) };
}
