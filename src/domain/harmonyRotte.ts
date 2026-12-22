/**
 * Le rotte di Harmony contate come le conta la fattura (titolare 16/12/2026, docs/portale/PROMPT_dati_collegati_rotte.md: «il dato
 * più veritiero possibile il giorno dopo», una sola verità per giorno e DS). Harmony chiama le rotte come la fattura: stesso tipo
 * di servizio e stessa durata del blocco («Standard Parcel» + 7h48 = «Standard Parcel - Block of 7 Hours 48 Minutes»). Quindi si
 * ricostruisce la voce di fattura e si usano le stesse funzioni delle fatture: `classifica` per la classe, `rotteNd` per il cargo
 * bike (2 blocchi = 1 rotta), same day = A + max(B, C) per giorno. Nessuna regola nuova. Puro: niente rete né database.
 */
import { classifica, type Classe } from "@/domain/fatture/classifica";
import { dsAmazon, rotteNd } from "@/domain/fatture/fatturato";

/** La voce di fattura di una rotta di Harmony. Senza durata resta il solo tipo (la classe si riconosce lo stesso, tranne i same day). */
export function voceHarmony(tipoServizio: string, durataMin: number | null): string {
  const tipo = tipoServizio.trim();
  if (!durataMin) return tipo;
  const h = Math.floor(durataMin / 60), m = durataMin % 60;
  return `${tipo} - Block of ${h} Hours${m ? ` ${m} Minutes` : ""}`;
}
export const classeHarmony = (tipoServizio: string, durataMin: number | null): Classe => classifica(voceHarmony(tipoServizio, durataMin));

/** Gruppo di rotte di Harmony uguali (stesso giorno, station, tipo e durata): così il conto si può fare nel database. */
export type GruppoHarmony = { data: string; stazione: string; tipoServizio: string; durataMin: number | null; rotte: number };
export type CategoriaRotta = "next" | "same" | "mfn";
/** Le classi che stanno in «SWA/Micro» (categoria `mfn`): i ritiri e la micro cargo. Stesso elenco di `CLASSI_SWA_MICRO` del giro. */
const SWA_MICRO = new Set(["ND_SWA", "ND_CARGOBIKE", "ND_MICRO"]);
export type RottePagate = { next: number; same: number; mfn: number; /** righe che in fattura non sono rotte (Training Day…) */ altre: number; /** same day senza durata: la classe non è certa */ incerte: number };

/**
 * Rotte pagate per giorno e DS (chiave "AAAA-MM-GG|DS", le station esterne nella loro DS), nelle tre categorie del confronto con il
 * forecast: next day a blocco pieno (classi ND_* tranne quelle di «SWA/Micro»), SWA/Micro (`mfn`: i ritiri ND_SWA più la micro
 * cargo, cioè cargo bike, 2 blocchi = 1 rotta, e Micro Oversize: titolare 22/12/2026), same day (A + il maggiore tra
 * B e C: B e C li fa lo stesso furgone). Stesse regole di `contaRotte` delle fatture.
 */
export function rottePagateHarmony(gruppi: GruppoHarmony[]): Map<string, RottePagate> {
  const out = new Map<string, RottePagate>();
  const sd = new Map<string, { a: number; b: number; c: number }>();
  for (const g of gruppi) {
    const k = `${g.data}|${dsAmazon(g.stazione)}`;
    const r = out.get(k) ?? out.set(k, { next: 0, same: 0, mfn: 0, altre: 0, incerte: 0 }).get(k)!;
    const classe = classeHarmony(g.tipoServizio, g.durataMin);
    if (SWA_MICRO.has(classe)) r.mfn += rotteNd(classe, g.rotte);
    else if (classe.startsWith("ND_")) r.next += g.rotte;
    else if (classe.startsWith("SD_")) {
      const s = sd.get(k) ?? sd.set(k, { a: 0, b: 0, c: 0 }).get(k)!;
      if (classe === "SD_B") s.b += g.rotte; else if (classe === "SD_C") s.c += g.rotte; else s.a += g.rotte;
      if (classe === "SD_ALTRO") r.incerte += g.rotte;
    } else r.altre += g.rotte;
  }
  for (const [k, s] of sd) out.get(k)!.same = s.a + Math.max(s.b, s.c);
  return out;
}

// ── Raccordo con la fattura: quando arriva la fattura di una settimana, Amazon ha pagato le rotte che Harmony mostrava? ──────────

/** Rotte in fattura per giorno e DS ("AAAA-MM-GG|DS"), nelle stesse tre categorie e con la stessa regola di `rottePagateHarmony`. */
export function rotteFatturaPerGiorno(righe: { ds: string; data: string; classe: string; quantita: number }[]): Map<string, Record<CategoriaRotta, number>> {
  const out = new Map<string, Record<CategoriaRotta, number>>();
  const sd = new Map<string, { a: number; b: number; c: number }>();
  for (const r of righe) {
    const k = `${r.data}|${dsAmazon(r.ds)}`;
    const x = out.get(k) ?? out.set(k, { next: 0, same: 0, mfn: 0 }).get(k)!;
    if (SWA_MICRO.has(r.classe)) x.mfn += rotteNd(r.classe, r.quantita);
    else if (r.classe.startsWith("ND_")) x.next += r.quantita;
    else if (r.classe.startsWith("SD_")) {
      const s = sd.get(k) ?? sd.set(k, { a: 0, b: 0, c: 0 }).get(k)!;
      if (r.classe === "SD_B") s.b += r.quantita; else if (r.classe === "SD_C") s.c += r.quantita; else s.a += r.quantita;
    }
  }
  for (const [k, s] of sd) out.get(k)!.same = s.a + Math.max(s.b, s.c);
  return out;
}

export type RaccordoRotte = {
  settimana: string; ds: string;
  /** giorni della settimana che hanno sia Harmony sia la fattura: il confronto si fa solo su quelli */
  giorni: string[];
  harmony: Record<CategoriaRotta, number>; fattura: Record<CategoriaRotta, number>;
  /** fattura − Harmony, tutte le rotte: negativo = Amazon ha pagato meno rotte di quelle che Harmony mostrava */
  differenza: number;
};

const domenica = (giorno: string) => { const d = new Date(`${giorno}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - d.getUTCDay()); return d.toISOString().slice(0, 10); };

/**
 * Per settimana Amazon e DS: rotte secondo Harmony contro rotte in fattura, solo nei giorni che hanno tutti e due (mele con mele).
 * Una DS con la fattura ma senza Harmony (o il contrario) in quella settimana non compare: non è una differenza, è un dato che manca.
 */
export function raccordoHarmonyFattura(harmony: Map<string, Pick<RottePagate, CategoriaRotta>>, fattura: Map<string, Record<CategoriaRotta, number>>): RaccordoRotte[] {
  const per = new Map<string, RaccordoRotte>();
  for (const [k, h] of harmony) {
    const f = fattura.get(k);
    if (!f) continue;
    const [giorno, ds] = k.split("|"), sett = domenica(giorno), chiave = `${sett}|${ds}`;
    const r = per.get(chiave) ?? per.set(chiave, { settimana: sett, ds, giorni: [], harmony: { next: 0, same: 0, mfn: 0 }, fattura: { next: 0, same: 0, mfn: 0 }, differenza: 0 }).get(chiave)!;
    r.giorni.push(giorno);
    for (const c of ["next", "same", "mfn"] as const) { r.harmony[c] += h[c]; r.fattura[c] += f[c]; }
  }
  for (const r of per.values()) { r.giorni.sort(); r.differenza = (r.fattura.next + r.fattura.same + r.fattura.mfn) - (r.harmony.next + r.harmony.same + r.harmony.mfn); }
  return [...per.values()].sort((a, b) => b.settimana.localeCompare(a.settimana) || a.ds.localeCompare(b.ds));
}
